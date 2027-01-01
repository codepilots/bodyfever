#!/usr/bin/env python3
"""Shrink Quaternius' CC0 base characters for the web: keep the body and hair
meshes and the skeleton, drop textures, eyes, brows and lashes.

Get "Universal Base Characters [Standard]" (CC0 1.0) from
https://quaternius.itch.io/universal-base-characters, unzip it, then run:
    python3 scripts/prepare-avatars.py "<unzipped>/Exports/Godot - UE"
"""

import json
import pathlib
import struct
import sys

SIZES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
COUNTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
KEEP = ("POSITION", "NORMAL", "JOINTS_0", "WEIGHTS_0")


def convert(source, dest):
    data = source.read_bytes()
    json_len = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20 : 20 + json_len])
    binary = data[28 + json_len :]
    out, views, accessors, done = bytearray(), [], [], {}

    def copy(index):
        if index in done:
            return done[index]
        acc = gltf["accessors"][index]
        view = gltf["bufferViews"][acc["bufferView"]]
        size = SIZES[acc["componentType"]] * COUNTS[acc["type"]]
        start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = view.get("byteStride", size)
        raw = b"".join(binary[start + i * stride : start + i * stride + size] for i in range(acc["count"]))
        out.extend(b"\0" * (-len(out) % 4))
        views.append({"buffer": 0, "byteOffset": len(out), "byteLength": len(raw)})
        out.extend(raw)
        new = {k: v for k, v in acc.items() if k not in ("bufferView", "byteOffset", "sparse")}
        new["bufferView"] = len(views) - 1
        accessors.append(new)
        done[index] = len(accessors) - 1
        return done[index]

    meshes, renumber = [], {}
    for i, mesh in enumerate(gltf["meshes"]):
        name = mesh["name"]
        if not ("Body" in name or name.startswith("Hair")):
            continue
        prims = [
            {"attributes": {k: copy(p["attributes"][k]) for k in KEEP}, "indices": copy(p["indices"])}
            for p in mesh["primitives"]
        ]
        renumber[i] = len(meshes)
        meshes.append({"name": name, "primitives": prims})
    for node in gltf["nodes"]:
        if "mesh" in node:
            if node["mesh"] in renumber:
                node["mesh"] = renumber[node["mesh"]]
            else:
                del node["mesh"]
                node.pop("skin", None)
    for skin in gltf["skins"]:
        skin["inverseBindMatrices"] = copy(skin["inverseBindMatrices"])

    out.extend(b"\0" * (-len(out) % 4))
    slim = {k: gltf[k] for k in ("asset", "scene", "scenes", "nodes", "skins")}
    slim.update(meshes=meshes, accessors=accessors, bufferViews=views, buffers=[{"byteLength": len(out)}])
    text = json.dumps(slim, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    total = 28 + len(text) + len(out)
    dest.write_bytes(
        struct.pack("<III", 0x46546C67, 2, total)
        + struct.pack("<II", len(text), 0x4E4F534A) + text
        + struct.pack("<II", len(out), 0x004E4942) + out
    )
    print(dest, total, "bytes", [m["name"] for m in meshes])


if __name__ == "__main__":
    folder = pathlib.Path(sys.argv[1])
    dest = pathlib.Path(__file__).resolve().parent.parent / "assets" / "models"
    dest.mkdir(parents=True, exist_ok=True)
    for name in ("Female", "Male"):
        convert(folder / f"{name}.glb", dest / f"{name.lower()}.glb")
