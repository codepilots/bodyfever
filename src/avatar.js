// Draws the player as a flat-coloured, outlined 3D figure with springy hair.
// Bodies and two hair meshes: Quaternius "Universal Base Characters" (CC0).

import { THREE_URL, GLTF_LOADER_URL } from "./config.js";

export const HAIR_STYLES = ["ponytail", "bob", "curls", "short", "long"];

const OUTLINE = "#0b0d12";
const KIT = {
  female: { top: "#ff3cac", bottom: "#3a2d7c", shoes: "#3cf0ff" },
  male: { top: "#3cf0ff", bottom: "#2b3a55", shoes: "#b7ff3c" },
};
// Clothing cut-offs on the T-posed body, as fractions of its height.
const CUTS = {
  female: "bool shoe = y < 0.055; bool bottom = y > 0.09 && y < 0.595 && x < 0.2; bool top = y > 0.69 && y < 0.825 && x < 0.105;",
  male: "bool shoe = y < 0.055; bool bottom = y > 0.31 && y < 0.6 && x < 0.2; bool top = (y >= 0.6 && y < 0.835 && x < 0.13) || (y > 0.74 && x >= 0.13 && x < 0.27);",
};
const REST_DOWN = { upperarm_l: [0.25, -1, 0], lowerarm_l: [0.12, -1, 0.08], upperarm_r: [-0.25, -1, 0], lowerarm_r: [-0.12, -1, 0.08] };
const LIMBS = [
  ["upperarm", "lowerarm"], ["lowerarm", "hand"], ["hand", "middle_01"],
  ["thigh", "calf"], ["calf", "foot"], ["foot", "ball"],
].flatMap(([bone, child]) => ["l", "r"].map((s) => [`${bone}_${s}`, `${child}_${s}`]));

const FULL_BODY_DISTANCE = 4.6;
const HALF_FOV = Math.tan((15 * Math.PI) / 180); // half of the camera's 30 degrees

export async function createAvatar(canvas) {
  const THREE = await import(THREE_URL);
  const { GLTFLoader } = await import(GLTF_LOADER_URL);
  const loader = new GLTFLoader();
  const [female, male] = await Promise.all(
    ["female", "male"].map((n) => loader.loadAsync(`assets/models/${n}.glb`)),
  );

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.98, FULL_BODY_DISTANCE);

  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Q = () => new THREE.Quaternion();
  const uniforms = {
    hair: { value: new THREE.Color("#3b2418") },
    skin: { value: new THREE.Color("#c68a63") },
    sway: { value: V() },
  };

  function flat(color, { outline = 0, vertex = "", decl = "", uniform = {}, fragment } = {}) {
    const material = new THREE.MeshBasicMaterial({ color, side: outline ? THREE.BackSide : THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniform);
      const push = outline ? `transformed += normalize(normal) * ${outline.toFixed(4)};` : "";
      shader.vertexShader = `${decl}\n${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n${vertex}\n${push}`,
      );
      if (outline) {
        // Nudge the line back in depth (about 4 cm) so it can't poke through
        // creases in the face; it still shows around edges and crossing limbs.
        shader.vertexShader = shader.vertexShader.replace(
          "#include <fog_vertex>",
          "#include <fog_vertex>\ngl_Position.z += 0.008 / gl_Position.w;",
        );
      }
      if (fragment) {
        shader.fragmentShader = `${fragment.decl}\n${shader.fragmentShader}`.replace(
          "vec4 diffuseColor = vec4( diffuse, opacity );",
          fragment.body,
        );
      }
    };
    material.customProgramCacheKey = () => `${outline}|${vertex}|${fragment?.body}`;
    return material;
  }

  // A flat stool that appears under a player who stays sitting down.
  const chair = new THREE.Group();
  const wood = new THREE.MeshBasicMaterial({ color: "#8a6bd1" });
  const plank = (w, h, d, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
    mesh.position.set(x, y, z);
    chair.add(mesh);
  };
  plank(0.52, 0.06, 0.34, 0, 0, 0); // seat; its height is set each frame
  const legs = new THREE.Group();
  for (const x of [-0.22, 0.22]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), wood);
    leg.position.set(x, -0.5, -0.08);
    legs.add(leg);
  }
  chair.add(legs);
  chair.visible = false;
  scene.add(chair);
  let seatedFor = 0;

  function buildBody(gltf, kind) {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    let body;
    let hair;
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      if (/hair/i.test(o.name)) hair = o;
      else body = o;
    });
    const height = new THREE.Box3().setFromBufferAttribute(body.geometry.attributes.position).max.y;
    const kit = KIT[kind];
    body.material = flat("#ffffff", {
      decl: "varying vec3 vBind;",
      vertex: "vBind = position;",
      uniform: {
        skin: uniforms.skin,
        topColor: { value: new THREE.Color(kit.top) },
        bottomColor: { value: new THREE.Color(kit.bottom) },
        shoeColor: { value: new THREE.Color(kit.shoes) },
        height: { value: height },
      },
      fragment: {
        decl: "varying vec3 vBind; uniform vec3 skin, topColor, bottomColor, shoeColor; uniform float height;",
        body: `float y = vBind.y / height; float x = abs(vBind.x) / height; ${CUTS[kind]}
          vec4 diffuseColor = vec4(shoe ? shoeColor : top ? topColor : bottom ? bottomColor : skin, 1.0);`,
      },
    });
    body.frustumCulled = false;
    const line = new THREE.SkinnedMesh(body.geometry, flat(OUTLINE, { outline: 0.014 }));
    line.bind(body.skeleton, body.bindMatrix);
    line.frustumCulled = false;
    body.parent.add(line);

    const bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]));
    const rest = {};
    for (const [name, bone] of Object.entries(bones)) {
      rest[name] = { local: bone.quaternion.clone(), world: bone.getWorldQuaternion(Q()), pos: bone.getWorldPosition(V()) };
    }
    const headIndex = body.skeleton.bones.indexOf(bones.Head);
    const toHead = body.skeleton.boneInverses[headIndex];

    // Move a hair mesh into head-bone space so it can ride on any head.
    hair.parent.remove(hair);
    const hairGeometry = hair.geometry.clone().applyMatrix4(hair.bindMatrix);
    const bindPositions = hairGeometry.attributes.position.array.slice();
    const swing = new Float32Array(hairGeometry.attributes.position.count);
    for (let i = 0; i < swing.length; i++) {
      const below = (rest.Head.pos.y + 0.1 - bindPositions[i * 3 + 1]) / 0.3;
      swing[i] = Math.min(Math.max(below, 0.04), 1);
    }
    hairGeometry.setAttribute("swing", new THREE.BufferAttribute(swing, 1));

    scene.add(root);
    root.visible = false;
    const feet = ["ball_l", "ball_r", "foot_l", "foot_r"];
    const floor = Math.min(...feet.map((n) => rest[n].pos.y));
    return { kind, root, bones, rest, toHead, feet, floor, hairGeometry, headBind: rest.Head.pos.clone() };
  }

  const bodies = { female: buildBody(female, "female"), male: buildBody(male, "male") };
  let current = null;
  let style = null;
  let hairGroup = null;
  let face = null;
  let chain = []; // ponytail links, in world space
  let curls = [];
  let targets = null;

  const hairMaterial = flat("#ffffff", {
    decl: "attribute float swing; uniform vec3 sway;",
    vertex: "transformed += sway * swing;",
    uniform: { sway: uniforms.sway, hairColor: uniforms.hair },
    fragment: { decl: "uniform vec3 hairColor;", body: "vec4 diffuseColor = vec4(hairColor, 1.0);" },
  });
  const solidHair = new THREE.MeshBasicMaterial({ color: uniforms.hair.value });
  const inkMaterial = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide });
  const ball = new THREE.SphereGeometry(1, 14, 10);

  function blob(radius) {
    const mesh = new THREE.Mesh(ball, solidHair);
    mesh.add(new THREE.Mesh(ball, inkMaterial));
    mesh.children[0].scale.setScalar(1 + 0.008 / radius);
    mesh.scale.setScalar(radius);
    return mesh;
  }

  /** A mesh from one body's hair, fitted to the current head. */
  function hairMesh(source, { clampBelow, drop } = {}) {
    const geometry = source.hairGeometry.clone();
    const p = geometry.attributes.position;
    if (clampBelow !== undefined) {
      for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i), source.headBind.y + clampBelow));
    }
    if (drop !== undefined) {
      // Pull everything below the head joint further down and out over the shoulders.
      for (let i = 0; i < p.count; i++) {
        const below = source.headBind.y + 0.05 - p.getY(i);
        if (below > 0) p.setXYZ(i, p.getX(i) * (1 + below * 2.5), p.getY(i) - below * drop, p.getZ(i) + below * 0.25);
      }
    }
    geometry.applyMatrix4(source.toHead);
    const mesh = new THREE.Mesh(geometry, hairMaterial);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Head-bone-space point for an offset (metres) from the head joint in the T-pose. */
  const onHead = (x, y, z) => current.headBind.clone().add(V(x, y, z)).applyMatrix4(current.toHead);

  // A skin-coloured filler inside the head, so the face has no see-through holes.
  const skinMaterial = new THREE.MeshBasicMaterial({ color: uniforms.skin.value });

  function buildHair() {
    face?.removeFromParent();
    face = new THREE.Mesh(ball, skinMaterial);
    face.position.copy(onHead(0, 0.07, 0.012));
    face.scale.set(0.062, 0.085, 0.055);
    current.bones.Head.add(face);
    hairGroup?.removeFromParent();
    for (const c of chain) c.mesh.removeFromParent();
    chain = [];
    curls = [];
    hairGroup = new THREE.Group();
    current.bones.Head.add(hairGroup);

    if (style === "long") hairGroup.add(hairMesh(bodies.female, { drop: 0.9 }));
    else if (style === "bob") hairGroup.add(hairMesh(bodies.female, { clampBelow: -0.02 }));
    else hairGroup.add(hairMesh(bodies.male));

    if (style === "ponytail") {
      for (let i = 0; i < 8; i++) {
        const mesh = blob(0.052 - i * 0.004);
        scene.add(mesh);
        chain.push({ mesh, pos: V(), prev: V(), fresh: true });
      }
    }
    if (style === "curls") {
      // Evenly spread over the top, sides and back of the skull.
      for (let i = 0; i < 70; i++) {
        const h = 1 - (i / 70) * 1.5;
        const r = Math.sqrt(1 - h * h);
        const a = i * 2.39996;
        const dir = V(r * Math.sin(a), h, r * Math.cos(a));
        if (dir.z > 0.45 && dir.y < 0.65) continue; // keep the face clear
        const home = onHead(dir.x * 0.105, 0.085 + dir.y * 0.115, dir.z * 0.11);
        const mesh = blob(0.038);
        mesh.position.copy(home);
        hairGroup.add(mesh);
        curls.push({ mesh, home, offset: V(), speed: V(), stiffness: 90 + (i % 7) * 20 });
      }
    }
  }

  function setLook({ body, hair, hairColor, skinColor }) {
    uniforms.hair.value.set(hairColor);
    uniforms.skin.value.set(skinColor);
    solidHair.color.set(hairColor);
    skinMaterial.color.set(skinColor);
    const next = bodies[body];
    if (next === current && hair === style) return;
    if (current) current.root.visible = false;
    current = next;
    current.root.visible = true;
    style = hair;
    buildHair();
  }

  function basis(across, up) {
    const x = across.clone().normalize();
    const y = up.clone().addScaledVector(x, -up.dot(x)).normalize();
    return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  }

  function orient(name, world, alpha) {
    const bone = current.bones[name];
    const parent = bone.parent.getWorldQuaternion(Q());
    bone.quaternion.slerp(parent.invert().multiply(world), alpha);
  }

  function turn(name, restAcross, restUp, target, alpha) {
    const across = V(...target.across);
    const up = V(...target.up);
    const delta = basis(across, up).multiply(basis(restAcross, restUp).invert());
    orient(name, delta.multiply(current.rest[name].world), alpha);
  }

  function aim(name, childName, direction, alpha) {
    const bone = current.bones[name];
    const parent = bone.parent.getWorldQuaternion(Q());
    const base = parent.clone().multiply(current.rest[name].local);
    const now = current.bones[childName].position.clone().normalize().applyQuaternion(base);
    const align = Q().setFromUnitVectors(now, V(...direction).normalize());
    bone.quaternion.slerp(parent.invert().multiply(align.multiply(base)), alpha);
  }

  function applyPose(alpha) {
    const { bones, rest } = current;
    const across = rest.thigh_l.pos.clone().sub(rest.thigh_r.pos);
    const up = V(0, 1, 0);
    const upright = { across: [1, 0, 0], up: [0, 1, 0] };
    turn("pelvis", across, up, targets?.hips ?? upright, alpha);
    turn("spine_03", V(1, 0, 0), up, targets?.chest ?? upright, alpha);
    turn("Head", V(1, 0, 0), up, targets?.head ?? upright, alpha);
    for (const [name, child] of LIMBS) {
      const direction = targets?.bones[name] ?? REST_DOWN[name];
      if (direction) aim(name, child, direction, alpha);
      else bones[name].quaternion.slerp(rest[name].local, alpha);
    }
  }

  function place(alpha) {
    const { root, bones, feet, floor } = current;
    // Keep the lowest foot on the floor, so squats lower the hips.
    const lowest = Math.min(...feet.map((n) => bones[n].getWorldPosition(V()).y));
    root.position.y += floor - lowest;
    const viewWidth = 2 * HALF_FOV * FULL_BODY_DISTANCE * camera.aspect;
    const x = Math.max(-0.35, Math.min(0.35, targets?.hipX ?? 0)) * viewWidth;
    root.position.x += (x - root.position.x) * alpha;
  }

  function moveChair(dt) {
    // Only after a moment, so a squat doesn't summon a stool.
    seatedFor = targets?.seated ? seatedFor + dt : 0;
    chair.visible = seatedFor > 1.5;
    if (!chair.visible) return;
    const hips = current.bones.pelvis.getWorldPosition(V());
    const height = Math.max(hips.y - 0.13, 0.1);
    chair.position.set(hips.x, height, hips.z - 0.08);
    legs.scale.y = height;
  }

  // Frame the parts of the body the webcam can see: head and shoulders fill the
  // screen up close, a whole body is shown whole.
  const view = { x: 0, y: 0.98, distance: FULL_BODY_DISTANCE };

  function frameShot(dt) {
    const box = new THREE.Box3();
    for (const name of targets?.inView ?? []) {
      const point = current.bones[name].getWorldPosition(V());
      box.expandByPoint(point);
      if (name === "Head") box.expandByPoint(point.clone().add(V(0, 0.27, 0)));
      if (name.startsWith("hand")) box.expandByScalar(0).expandByPoint(point.clone().add(V(0, 0.15, 0)));
    }
    let want = { x: 0, y: 0.98, distance: FULL_BODY_DISTANCE };
    if (!box.isEmpty()) {
      const halfHeight = Math.max((box.max.y - box.min.y) / 2 + 0.12, 0.34);
      const x = (box.min.x + box.max.x) / 2;
      const halfWidth = (box.max.x - box.min.x) / 2 + 0.16;
      // Extra margin keeps the figure clear of the directions and score box.
      const distance = (Math.max(halfHeight, halfWidth / camera.aspect) * 1.2) / HALF_FOV;
      const y = (box.min.y + box.max.y) / 2 - halfHeight * 0.08;
      want = { x, y, distance: Math.min(distance, 8) };
    }
    const ease = 1 - Math.exp(-3 * dt);
    for (const key of Object.keys(view)) view[key] += (want[key] - view[key]) * ease;
    camera.position.set(view.x, view.y, view.distance);
    camera.lookAt(view.x, view.y, 0);
  }

  let tail = null;
  let tailSpeed = V();

  function moveHair(dt) {
    const head = current.bones.Head;
    head.updateWorldMatrix(true, true);
    const turned = head.getWorldQuaternion(Q());
    const inverse = turned.clone().invert();

    // A damped spring trailing a point below the head gives the hair its swing.
    const anchor = onHead(0, -0.15, -0.08).applyMatrix4(head.matrixWorld);
    tail ??= anchor.clone();
    tailSpeed.addScaledVector(anchor.clone().sub(tail), 110 * dt).multiplyScalar(Math.exp(-7 * dt));
    tail.addScaledVector(tailSpeed, dt);
    const sway = tail.clone().sub(anchor).clampLength(0, 0.14);
    uniforms.sway.value.copy(sway).applyQuaternion(inverse);

    for (const c of curls) {
      const pull = sway.clone().multiplyScalar(0.6).applyQuaternion(inverse);
      c.speed.addScaledVector(pull.sub(c.offset), c.stiffness * dt).multiplyScalar(Math.exp(-6 * dt));
      c.offset.addScaledVector(c.speed, dt).clampLength(0, 0.05);
      c.mesh.position.copy(c.home).add(c.offset);
    }

    if (chain.length) {
      let previous = onHead(0.085, 0.13, -0.05).applyMatrix4(head.matrixWorld);
      const out = V(1, 0.1, -0.3).applyQuaternion(turned.clone().multiply(current.rest.Head.world.clone().invert()));
      chain.forEach((link, i) => {
        const length = 0.05;
        if (link.fresh) {
          link.pos.copy(previous).y -= length;
          link.prev.copy(link.pos);
          link.fresh = false;
        }
        const velocity = link.pos.clone().sub(link.prev).multiplyScalar(0.9);
        link.prev.copy(link.pos);
        link.pos.add(velocity).y -= 6 * dt * dt;
        if (i < 3) link.pos.addScaledVector(out, 0.014); // stick out before falling
        link.pos.sub(previous).setLength(length).add(previous);
        link.mesh.position.copy(link.pos);
        previous = link.pos;
      });
    }
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  return {
    setLook,
    /** @param next from avatarTargets(), or null to relax. */
    setPose(next) {
      targets = next;
    },
    // Use the actual animated joints after camera framing and smoothing.
    anchors() {
      if (!current) return null;
      const points = {};
      for (const name of ["Head","pelvis","hand_l","hand_r","foot_l","foot_r","upperarm_l","upperarm_r"]) {
        const v = current.bones[name].getWorldPosition(V()).project(camera);
        points[name] = {x:(1+v.x)/2, y:(1-v.y)/2};
      }
      return points;
    },
    render(dt) {
      if (!current) return;
      const step = Math.min(dt, 1 / 30);
      resize();
      const alpha = 1 - Math.exp(-14 * step);
      applyPose(alpha);
      current.root.updateMatrixWorld(true);
      place(alpha);
      current.root.updateMatrixWorld(true);
      moveHair(step);
      moveChair(step);
      frameShot(step);
      renderer.render(scene, camera);
    },
  };
}
