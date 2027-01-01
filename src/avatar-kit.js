// The avatar's drawing style and gym kit: flat colour blocks with one flat shadow
// tone, ink outlines, and clothes cut from shells that sit just off the body.
//
// Cuts and trims are worked out per pixel from the T-posed ("bind") position in
// metres, so edges stay crisp however close the camera gets.

const INK = "#0b0d12";

const KIT = {
  female: { top: "#ff3cac", trim: "#ffe3f3", bottom: "#4b3aa8", panel: "#ff3cac", shoe: "#3cf0ff", sock: "#ffffff" },
  male: { top: "#22c7e8", trim: "#f4f6fb", bottom: "#2f3f63", panel: "#b7ff3c", shoe: "#b7ff3c", sock: "#ffffff" },
};

// Each garment: `push` = how far it sits off the skin; `cut` returns the distance
// inside its edge (negative = no cloth there); `paint` picks the colour block.
// p = bind position, ax = |x|, n = bind normal, side = how outward-facing (0..1).
const GARMENTS = {
  female: [
    {
      // Racerback crop top with a scoop neck and a wide hem band.
      push: "0.007",
      cut: `float arm = mix(0.150, 0.098, smoothstep(1.24, 1.37, p.y));
        float scoop = length(vec2(ax * 1.05, (p.y - 1.455) * (p.z > -0.06 ? 0.62 : 1.0))) - 0.062;
        return min(min(min(p.y - 1.165, 1.50 - p.y), arm - ax), scoop);`,
      paint: `c = mix(top, trim, block(0.013 - min(arm_(p, ax), scoop_(p, ax))));
        c = mix(c, trim, block(1.195 - p.y));`,
      helpers: `float arm_(vec3 p, float ax) { return mix(0.150, 0.098, smoothstep(1.24, 1.37, p.y)) - ax; }
        float scoop_(vec3 p, float ax) { return length(vec2(ax * 1.05, (p.y - 1.455) * (p.z > -0.06 ? 0.62 : 1.0))) - 0.062; }`,
    },
    {
      // High-waisted leggings with a side panel and a waistband.
      push: "0.005",
      cut: "return min(p.y - 0.135, min(1.045 + 0.1 * ax - p.y, 0.3 - ax));",
      paint: `c = mix(bottom, panel, block(side - 0.80) * block(0.985 - p.y));
        c = mix(c, bottom * 1.9, block(p.y - 0.995));
        c = mix(c, panel, block(0.155 - p.y));`,
    },
  ],
  male: [
    {
      // Loose shorts with a contrast panel and hem.
      push: "0.010 + 0.030 * smoothstep(0.90, 0.60, position.y)",
      cut: "return min(p.y - 0.600, min(1.05 - p.y, 0.3 - ax));",
      paint: `c = mix(bottom, panel, block(side - 0.78));
        c = mix(c, panel, block(0.618 - p.y));`,
    },
    {
      // Crew-neck T-shirt: ribbed collar, sleeve trims and a chest band.
      push: "0.011 + 0.018 * smoothstep(1.28, 0.98, position.y)",
      cut: `float neck = length(vec2(ax, (p.y - 1.560) * (p.z > -0.03 ? 0.72 : 1.2))) - 0.084;
        return min(min(min(p.y - 0.975, 1.57 - p.y), 0.345 - ax), neck);`,
      paint: `if (p.y > 1.18 && ax < 0.25) shadow = 1.0; // keep the chest one clean block
        float neck = length(vec2(ax, (p.y - 1.560) * (p.z > -0.03 ? 0.72 : 1.2))) - 0.084;
        c = mix(top, trim, block(0.030 - abs(p.y - 1.300)) * block(0.215 - ax));
        c = mix(c, panel, block(0.007 - abs(p.y - 1.300)) * block(0.215 - ax));
        c = mix(c, trim, block(max(0.014 - neck, ax - 0.327)));`,
    },
  ],
};
const WRISTBAND = {
  push: "0.008",
  cut: "return min(ax - (wristX - 0.075), (wristX - 0.022) - ax);",
  paint: "c = mix(top, trim, block(0.007 - abs(ax - (wristX - 0.048))));",
};

export function createKit(THREE) {
  const line = { value: 1 }; // outline width, scaled with the camera's distance
  const color = (hex) => ({ value: new THREE.Color(hex) });

  /**
   * A flat material. `vertex` edits `transformed`; `paint` is GLSL that sets
   * `vec3 c` and may discard. `outline` (metres) makes the ink version instead.
   */
  function toon({ paint = "", helpers = "", vertex = "", decl = "", uniforms = {}, outline = 0, shade = 0.78, twoSided = false }) {
    const material = new THREE.MeshBasicMaterial({
      side: outline ? THREE.BackSide : twoSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, { line });
      shader.vertexShader = `uniform float line; varying vec3 vBind, vBindN, vView; ${decl}\n${shader.vertexShader}`
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vBind = position; vBindN = normal;
          ${vertex}
          ${outline ? `transformed += normalize(normal) * ${outline.toFixed(4)} * line;` : ""}`)
        .replace("#include <fog_vertex>", `#include <fog_vertex>
          #ifdef USE_SKINNING
            vView = transformedNormal;
          #else
            vView = normalMatrix * normal;
          #endif
          ${outline ? "gl_Position.z += 0.008 / gl_Position.w; // stay behind creases" : ""}`);
      shader.fragmentShader = `uniform float line; varying vec3 vBind, vBindN, vView;
        float block(float d) { float w = fwidth(d) * 0.75; return smoothstep(-w, w, d); }
        ${helpers}\n${shader.fragmentShader}`
        .replace("vec4 diffuseColor = vec4( diffuse, opacity );", `
          vec3 p = vBind; float ax = abs(p.x); vec3 n = normalize(vBindN); float side = n.x * sign(p.x);
          vec3 v = normalize(vView) * (gl_FrontFacing ? 1.0 : -1.0);
          float lit = dot(v, normalize(vec3(-0.50, 0.45, 0.74)));
          float shadow = ${shade.toFixed(2)};
          vec3 c = vec3(1.0);
          ${paint}
          ${outline ? `c = vec3(0.0035, 0.0040, 0.0060);` : `c *= mix(shadow, 1.0, block(lit + 0.02));
          if (!gl_FrontFacing) c *= 0.45;`}
          vec4 diffuseColor = vec4(c, 1.0);`);
    };
    const key = [paint, helpers, vertex, outline, shade].join("|");
    material.customProgramCacheKey = () => key;
    return material;
  }

  /** A copy of the skinned body drawn with another material. */
  function shell(body, material) {
    const mesh = new THREE.SkinnedMesh(body.geometry, material);
    mesh.bind(body.skeleton, body.bindMatrix);
    mesh.frustumCulled = false;
    body.parent.add(mesh);
    return mesh;
  }

  function dress(body, kind, { skin, wristX, chinY }) {
    const kit = KIT[kind];
    const uniforms = {
      skin,
      top: color(kit.top), trim: color(kit.trim), bottom: color(kit.bottom), panel: color(kit.panel), sock: color(kit.sock),
      wristX: { value: wristX }, chinY: { value: chinY },
    };
    const names = "uniform vec3 skin, top, trim, bottom, panel, sock; uniform float wristX, chinY;";
    const sockTop = kind === "male" ? 0.205 : 0.15;
    // Skin and socks. Feet are replaced by trainers; faces stay one clean block.
    const bare = `if (p.y < 0.05) discard;`;
    body.material = toon({
      uniforms, helpers: names, shade: 0.84,
      paint: `${bare} c = mix(skin, sock, block(${sockTop} - p.y));
        c = mix(c, panel, block(0.006 - abs(p.y - ${(sockTop - 0.02).toFixed(3)})));
        if (p.y > chinY) shadow = 1.0;`,
    });
    shell(body, toon({ uniforms, helpers: names, outline: 0.013, paint: bare }));

    for (const g of [...GARMENTS[kind], WRISTBAND]) {
      const helpers = `${names}\n${g.helpers ?? ""}\nfloat cut(vec3 p, float ax) { ${g.cut} }`;
      const vertex = `transformed += normalize(normal) * (${g.push});`;
      shell(body, toon({
        uniforms, vertex, helpers, twoSided: true,
        // An ink line along every cut edge gives hems, necklines and sleeves.
        paint: `float d = cut(p, ax); if (d < 0.0) discard;
          ${g.paint}
          c *= block(d - 0.0045 * line);`,
      }));
      shell(body, toon({ uniforms, vertex, helpers, outline: 0.011, paint: "if (cut(p, ax) < 0.0) discard;" }));
    }
  }

  /** A trainer in bind space, around a foot at x = 0 with its heel at z = heel. */
  function trainer(kind, heel, toe) {
    const kit = KIT[kind];
    const length = toe - heel + 0.03;
    const middle = (toe + heel) / 2 + 0.004;
    const shape = (top, bottom, grow) => {
      const g = new THREE.SphereGeometry(1, 28, 20);
      const at = g.attributes.position;
      const round = (v, k) => Math.sign(v) * Math.abs(v) ** k;
      for (let i = 0; i < at.count; i++) {
        const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
        const t = (z + 1) / 2; // 0 heel .. 1 toe
        const width = (0.042 + 0.014 * Math.sin(Math.PI * Math.min(t * 0.85, 1))) * grow;
        at.setXYZ(i, round(x, 0.75) * width, bottom + (top(t) - bottom) * (round(y, 0.7) + 1) / 2, middle + z * (length / 2) * grow);
      }
      g.computeVertexNormals();
      return g;
    };
    const slope = (t) => 0.118 - 0.058 * Math.min(Math.max((t - 0.3) / 0.45, 0), 1);
    const parts = [
      [shape(slope, 0.012, 1), {
        uniforms: { shoe: color(kit.shoe), trim: color(kit.trim), mid: { value: middle }, len: { value: length } },
        helpers: "uniform vec3 shoe, trim; uniform float mid, len;",
        // Toe cap, side flash and two laces.
        paint: `float t = (p.z - mid) / len + 0.5;
          c = mix(shoe, trim, block(t - 0.86));
          c = mix(c, trim, block(0.012 - abs(p.y - 0.055 + (t - 0.45) * 0.10)) * block(side - 0.35) * block(0.10 - abs(t - 0.45)));
          c = mix(c, trim, block(0.016 - abs(mod(t, 0.085) - 0.042)) * block(0.021 - ax) * block(t - 0.47) * block(0.72 - t) * block(n.y - 0.2));`,
      }],
      [shape(() => 0.030, -0.004, 1.09), {
        uniforms: { trim: color("#ffffff") }, helpers: "uniform vec3 trim;", paint: "c = trim;",
      }],
    ];
    const group = new THREE.Group();
    for (const [geometry, look] of parts) {
      group.add(new THREE.Mesh(geometry, toon(look)), new THREE.Mesh(geometry, toon({ outline: 0.010 })));
    }
    group.traverse((o) => (o.frustumCulled = false));
    return group;
  }

  return { toon, dress, trainer, line, INK, accent: (kind) => KIT[kind].trim };
}
