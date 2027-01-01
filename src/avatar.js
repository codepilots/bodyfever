// Draws the player as a flat-coloured, outlined 3D figure with springy hair.
// Bodies and the short hair mesh: Quaternius "Universal Base Characters" (CC0).

import { createHair } from "./avatar-hair.js";
import { createKit } from "./avatar-kit.js";
import { THREE_URL, GLTF_LOADER_URL } from "./config.js";

export const HAIR_STYLES = ["ponytail", "bob", "curls", "short", "long"];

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

  const kit = createKit(THREE);
  const hair = createHair(THREE, kit, uniforms);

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

  const skinMaterial = new THREE.MeshBasicMaterial({ color: uniforms.skin.value });

  function buildBody(gltf, kind) {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    let body;
    let hairMesh;
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      if (/hair/i.test(o.name)) hairMesh = o;
      else body = o;
    });
    hairMesh.parent.remove(hairMesh);
    body.frustumCulled = false;

    const bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]));
    const rest = {};
    for (const [name, bone] of Object.entries(bones)) {
      rest[name] = { local: bone.quaternion.clone(), world: bone.getWorldQuaternion(Q()), pos: bone.getWorldPosition(V()) };
    }
    /** A group on a bone whose children are placed in T-pose coordinates. */
    const inBindSpace = (name) => {
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.copy(body.skeleton.boneInverses[body.skeleton.bones.indexOf(bones[name])]);
      bones[name].add(group);
      return group;
    };
    const headBind = rest.Head.pos.clone();
    kit.dress(body, kind, { skin: uniforms.skin, wristX: rest.hand_l.pos.x, chinY: headBind.y - 0.01 });
    for (const side of ["l", "r"]) {
      const [heel, toe] = kind === "male" ? [-0.1, 0.156] : [-0.122, 0.117];
      const shoe = kit.trainer(kind, heel, toe);
      shoe.position.x = rest[`foot_${side}`].pos.x;
      inBindSpace(`foot_${side}`).add(shoe);
    }
    // A skin-coloured filler inside the head, so the face has no see-through holes.
    const face = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skinMaterial);
    face.position.copy(headBind).add(V(0, 0.07, 0.012));
    face.scale.set(0.062, 0.085, 0.055);
    inBindSpace("Head").add(face);

    scene.add(root);
    root.visible = false;
    const feet = ["ball_l", "ball_r", "foot_l", "foot_r"];
    const floor = Math.min(...feet.map((n) => rest[n].pos.y));
    const hairGeometry = hairMesh.geometry.clone().applyMatrix4(hairMesh.bindMatrix);
    return { kind, root, body, bones, rest, feet, floor, headBind, inBindSpace, hairGeometry };
  }

  const bodies = { female: buildBody(female, "female"), male: buildBody(male, "male") };
  let current = null;
  let style = null;
  let targets = null;

  function setLook({ body, hair: nextStyle, hairColor, skinColor }) {
    uniforms.hair.value.set(hairColor);
    uniforms.skin.value.set(skinColor);
    skinMaterial.color.set(skinColor);
    const next = bodies[body];
    if (next === current && nextStyle === style) return;
    if (current) current.root.visible = false;
    current = next;
    current.root.visible = true;
    style = nextStyle;
    hair.build(style, current, scene, { geometry: bodies.male.hairGeometry, head: bodies.male.headBind });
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
    kit.line.value = Math.min(Math.max(view.distance / FULL_BODY_DISTANCE, 0.45), 1.3);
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
      hair.move(step);
      moveChair(step);
      frameShot(step);
      renderer.render(scene, camera);
    },
  };
}
