// Hair for the avatar. Everything is built in the head's T-pose ("bind") space and
// parented to the head; the tail is simulated in world space.
//
// - a cap shrink-wrapped to the scalp gives the hairline
// - locks are tapered ribbons combed over the skull, swinging more towards the tip
// - the ponytail is one smooth tube through a chain of simulated points

const SIDES = 12;

// Skull, measured from the head joint (both bodies match closely).
const SKULL = { y: 0.103, z: 0.027, rx: 0.079, ry: 0.092, rz: 0.099 };

const PAINT = `
  vec3 light = hairColor * 1.75 + 0.025;
  c = hairColor;`;

export function createHair(THREE, kit, uniforms) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const shared = { hairColor: uniforms.hair, sway: uniforms.sway, head: { value: V() } };
  const helpers = "uniform vec3 hairColor, head;";
  const decl = "attribute float swing; uniform vec3 sway;";
  const vertex = "transformed += sway * swing;";

  // Flat shine: a wavy halo round the crown, as in cartoon hair.
  const halo = `float turn = atan(p.x - head.x, p.z - head.z - 0.027);
    float band = p.y - head.y - 0.162 - 0.005 * sin(turn * 7.0);
    c = mix(c, light, block(0.0075 - abs(band)) * block(cos(turn + 0.5) - 0.35));`;

  const lockLook = kit.toon({ uniforms: shared, helpers: helpers + "varying float vAlong, vAcross;", vertex: vertex + "vAlong = along; vAcross = across;",
    decl: decl + "attribute float along, across; varying float vAlong, vAcross;", shade: 0.66, twoSided: true,
    paint: `${PAINT} ${halo}
      c = mix(c, hairColor * 0.72, block(0.05 - abs(vAcross - 0.3 * sin(vAlong * 4.0))) * block(vAlong - 0.45) * block(0.86 - vAlong));` });
  const lockInk = kit.toon({ uniforms: shared, helpers, vertex, decl, outline: 0.007 });
  const meshLook = kit.toon({ uniforms: shared, helpers, vertex, decl, shade: 0.66, twoSided: true, paint: PAINT + halo });
  const tailLook = kit.toon({ uniforms: shared, helpers: helpers + "varying float vAlong, vAcross;", decl: "attribute float along, across; varying float vAlong, vAcross;",
    vertex: "vAlong = along; vAcross = across;", shade: 0.66,
    paint: `${PAINT} float strand = vAcross + 0.25 * sin(vAlong * 5.0);
      c = mix(c, light, block(0.10 - abs(strand + 0.35)) * block(vAlong - 0.10) * block(0.62 - vAlong));
      c = mix(c, hairColor * 0.66, block(0.05 - abs(strand - 0.25)) * block(vAlong - 0.25) * block(0.9 - vAlong));` });
  const tailInk = kit.toon({ outline: 0.009 });
  const curlLook = kit.toon({ uniforms: shared, helpers, shade: 0.66,
    paint: `${PAINT} c = mix(c, light, block(lit - 0.90));` });
  const curlPlain = kit.toon({ uniforms: shared, helpers, shade: 0.66, paint: PAINT });
  const curlInk = kit.toon({ outline: 0.0001 });

  /** Sweep an ellipse along points. `frame(i)` gives [side, out, width, thickness]. */
  function sweep(geometry, points, frame) {
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    points.forEach((point, i) => {
      const [side, out, width, thick] = frame(i);
      for (let k = 0; k <= SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const at = i * (SIDES + 1) + k;
        position.setXYZ(at, point.x + side.x * c * width + out.x * s * thick, point.y + side.y * c * width + out.y * s * thick, point.z + side.z * c * width + out.z * s * thick);
        const [u, w] = [c / Math.max(width, 1e-4), s / Math.max(thick, 1e-4)];
        const length = Math.hypot(u, w) || 1;
        normal.setXYZ(at, (side.x * u + out.x * w) / length, (side.y * u + out.y * w) / length, (side.z * u + out.z * w) / length);
      }
    });
    position.needsUpdate = normal.needsUpdate = true;
  }

  function tubeGeometry(rings) {
    const g = new THREE.BufferGeometry();
    const count = rings * (SIDES + 1);
    for (const [name, size] of [["position", 3], ["normal", 3], ["swing", 1], ["along", 1], ["across", 1]]) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
    }
    const index = [];
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k <= SIDES; k++) {
        const at = i * (SIDES + 1) + k;
        g.attributes.along.setX(at, i / (rings - 1));
        g.attributes.across.setX(at, Math.cos((k / SIDES) * Math.PI * 2));
        if (i < rings - 1 && k < SIDES) index.push(at, at + SIDES + 1, at + 1, at + 1, at + SIDES + 1, at + SIDES + 2);
      }
    }
    g.setIndex(index);
    return g;
  }

  /**
   * One lock: from the parting, over the skull at angle `turn` (0 = front,
   * +-PI = back), then hanging to `end` metres relative to the head joint.
   */
  function lock(head, { turn, end, width, flick = 0, part = 0.012, spread = 0 }) {
    const rings = 18;
    const sideways = Math.sign(turn) || 1;
    const onSkull = (down) => V(
      head.x + Math.sin(turn) * Math.sin(down) * (SKULL.rx + 0.014) + sideways * part * Math.cos(down),
      head.y + SKULL.y + Math.cos(down) * (SKULL.ry + 0.012),
      head.z + SKULL.z + Math.cos(turn) * Math.sin(down) * (SKULL.rz + 0.010),
    );
    const path = [0.05, 0.5, 0.95, 1.35, 1.62].map(onSkull);
    const last = path.at(-1);
    const bottom = head.y + end;
    for (const t of [0.35, 0.7, 1]) {
      const curl = flick * t * t;
      path.push(V(
        last.x + Math.sin(turn) * (spread * t + curl),
        last.y + (bottom - last.y) * t,
        last.z + Math.cos(turn) * (spread * t * 0.6 + curl),
      ));
    }
    const points = new THREE.CatmullRomCurve3(path).getPoints(rings - 1);
    const g = tubeGeometry(rings);
    const outward = V(Math.sin(turn), 0, Math.cos(turn));
    sweep(g, points, (i) => {
      const t = i / (rings - 1);
      const along = points[Math.min(i + 1, rings - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
      const centre = V(head.x, Math.max(points[i].y, head.y + SKULL.y), head.z + SKULL.z);
      const out = points[i].clone().sub(centre).lerp(outward.clone().multiplyScalar(0.05), t * 0.5);
      out.addScaledVector(along, -out.dot(along)).normalize();
      // Narrow at the parting, full in the middle, soft point at the tip.
      const swell = Math.min(1, 0.35 + t * 2.2) * Math.min(1, Math.sqrt(Math.max(1 - t, 0) * 7) + 0.10);
      return [along.clone().cross(out).normalize(), out, width * swell, 0.013 * swell];
    });
    for (let i = 0; i < rings; i++) {
      const weight = Math.min(Math.max((head.y + 0.1 - points[i].y) / 0.3, 0), 1);
      for (let k = 0; k <= SIDES; k++) g.attributes.swing.setX(i * (SIDES + 1) + k, weight);
    }
    return g;
  }

  function addLocks(group, head, locks) {
    for (const options of locks) {
      const g = lock(head, options);
      for (const material of [lockLook, lockInk]) {
        const mesh = new THREE.Mesh(g, material);
        mesh.frustumCulled = false;
        group.add(mesh);
      }
    }
  }

  /** Hair painted on the scalp itself: a shell of the head cut along a hairline. */
  function makeCap(body, head) {
    const cut = `float scalp(vec3 p) {
        vec3 q = p - head; float ax = abs(q.x);
        float front = mix(0.082, 0.150, smoothstep(0.045, 0.098, q.z));
        front += 0.006 * cos(ax * 60.0) * step(0.09, q.z);
        float edge = mix(0.004, front, smoothstep(0.005, 0.024, q.z));
        float ear = step(0.0735, ax) * step(q.y, 0.118);
        return q.y - edge - ear;
      }`;
    const push = `float lift = smoothstep(0.02, 0.15, position.y - head.y);
      transformed += normalize(normal) * (0.006 + 0.010 * lift);`;
    const looks = [
      kit.toon({ uniforms: shared, helpers: helpers + cut, decl: "uniform vec3 head;", vertex: push, shade: 0.66, twoSided: true,
        paint: `float d = scalp(p); if (d < 0.0) discard; ${PAINT} ${halo}
          float comb = sin(atan(p.x, p.y - head.y - 0.06) * 26.0);
          c = mix(c, hairColor * 0.72, block(comb - 0.97) * block(0.150 - (p.y - head.y) + 0.03));
          c *= block(d - 0.0035 * line);` }),
      kit.toon({ uniforms: shared, helpers: helpers + cut, decl: "uniform vec3 head;", vertex: push, outline: 0.010, paint: "if (scalp(p) < 0.0) discard;" }),
    ];
    return looks.map((material) => {
      const mesh = new THREE.SkinnedMesh(body.geometry, material);
      mesh.bind(body.skeleton, body.bindMatrix);
      mesh.frustumCulled = false;
      body.parent.add(mesh);
      return mesh;
    });
  }

  const ball = new THREE.SphereGeometry(1, 18, 14);
  let tail = null;
  let curls = [];
  let group = null;
  let cap = [];

  function clear() {
    for (const o of [group, tail?.mesh, tail?.ink, tail?.band, ...cap]) o?.removeFromParent();
    group?.traverse((o) => o.geometry && o.geometry !== ball && o.geometry.dispose());
    tail?.geometry.dispose();
    tail = group = null;
    curls = [];
    cap = [];
  }

  /** `who` is a body from avatar.js; `short` is the CC0 parted hairstyle. */
  function build(style, who, scene, short) {
    clear();
    const head = who.headBind;
    shared.head.value.copy(head);
    group = who.inBindSpace("Head");

    if (style === "short") {
      const g = short.geometry.clone();
      g.translate(head.x - short.head.x, head.y - short.head.y, head.z - short.head.z);
      const swing = new Float32Array(g.attributes.position.count).fill(0.05);
      g.setAttribute("swing", new THREE.BufferAttribute(swing, 1));
      for (const material of [meshLook, lockInk]) group.add(new THREE.Mesh(g, material));
    } else {
      cap = makeCap(who.body, head);
    }

    const pair = (options) => [options, { ...options, turn: -options.turn }];
    if (style === "bob") {
      addLocks(group, head, [0.86, 1.2, 1.55, 1.95, 2.35, 2.75, 3.14].flatMap((turn, i) =>
        pair({ turn, end: -0.045 + i * 0.003, width: 0.034, flick: -0.030, spread: 0.046 })));
    }
    if (style === "long") {
      // Two front locks lie over the chest; the rest fall down the back.
      addLocks(group, head, [
        ...pair({ turn: 0.92, end: -0.20, width: 0.030, flick: 0.012, spread: 0.055 }),
        ...[1.35, 1.7, 2.05, 2.4, 2.8, 3.14].flatMap((turn, i) =>
          pair({ turn, end: -0.17 - i * 0.008, width: 0.036, flick: 0.014, spread: 0.035 })),
      ]);
    }
    if (style === "curls") {
      for (let i = 0; i < 96; i++) {
        const h = 1 - (i / 96) * 1.42;
        const r = Math.sqrt(Math.max(1 - h * h, 0));
        const a = i * 2.39996;
        const [x, z] = [r * Math.sin(a), r * Math.cos(a)];
        if (z > 0.30 && h < 0.66 - 0.25 * Math.abs(x)) continue; // keep the face clear
        const size = 0.029 + 0.011 * Math.abs(Math.sin(i * 1.7));
        const home = V(head.x + x * (SKULL.rx + 0.034), head.y + SKULL.y + h * (SKULL.ry + 0.026), head.z + SKULL.z + z * (SKULL.rz + 0.022));
        const mesh = new THREE.Mesh(ball, h > 0.1 && x < 0.35 && i % 4 === 0 ? curlLook : curlPlain);
        const ink = new THREE.Mesh(ball, curlInk);
        ink.scale.setScalar(1 + 0.0065 / size);
        mesh.add(ink);
        mesh.scale.setScalar(size);
        mesh.position.copy(home);
        group.add(mesh);
        curls.push({ mesh, home, size, offset: V(), speed: V(), stiffness: 90 + (i % 7) * 20 });
      }
    }
    if (style === "ponytail") {
      const geometry = tubeGeometry(30);
      tail = {
        geometry,
        mesh: new THREE.Mesh(geometry, tailLook),
        ink: new THREE.Mesh(geometry, tailInk),
        band: new THREE.Group(),
        links: Array.from({ length: 9 }, () => ({ pos: V(), prev: V(), fresh: true })),
      };
      const torus = new THREE.TorusGeometry(0.024, 0.0125, 12, 22);
      const trim = kit.toon({ uniforms: { trim: { value: new THREE.Color(kit.accent(who.kind)) } }, helpers: "uniform vec3 trim;", paint: "c = trim;" });
      tail.band.add(new THREE.Mesh(torus, trim), new THREE.Mesh(torus, tailInk));
      for (const o of [tail.mesh, tail.ink, tail.band]) {
        o.frustumCulled = false;
        scene.add(o);
      }
    }
  }

  const fixed = V(0, 0, 1);

  function moveTail(dt) {
    const root = V(shared.head.value.x + 0.058, shared.head.value.y + 0.168, shared.head.value.z - 0.030);
    const start = root.clone().applyMatrix4(group.matrixWorld);
    const out = V(0.80, 0.42, -0.42).normalize().transformDirection(group.matrixWorld);
    const length = 0.046;
    let previous = start;
    tail.links.forEach((link, i) => {
      if (link.fresh) {
        link.pos.copy(start).addScaledVector(out, length * (i + 1));
        link.prev.copy(link.pos);
        link.fresh = false;
      }
      const drift = link.pos.clone().sub(link.prev).multiplyScalar(0.92);
      link.prev.copy(link.pos);
      link.pos.add(drift).y -= 7 * dt * dt;
      // The first links are held out by the hair tie, then gravity takes over.
      if (i < 3) link.pos.addScaledVector(out, [0.05, 0.016, 0.006][i]);
      link.pos.sub(previous).setLength(length).add(previous);
      previous = link.pos;
    });
    const points = new THREE.CatmullRomCurve3([start, ...tail.links.map((l) => l.pos)]).getPoints(29);
    sweep(tail.geometry, points, (i) => {
      const t = i / 29;
      const along = points[Math.min(i + 1, 29)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
      const across = along.clone().cross(fixed).normalize();
      const radius = 0.020 + 0.034 * Math.sin(Math.PI * Math.min(t * 1.25 + 0.05, 1)) ** 0.8;
      const width = t > 0.55 ? radius * 0 + 0.052 * Math.sqrt(Math.max(1 - (t - 0.55) / 0.45, 0)) + 0.001 : radius;
      return [across, across.clone().cross(along), width, width * 0.8];
    });
    tail.band.position.copy(points[2]);
    tail.band.quaternion.setFromUnitVectors(fixed, points[3].clone().sub(points[1]).normalize());
  }

  let trail = null;
  const trailSpeed = V();

  function move(dt) {
    if (!group) return;
    group.updateWorldMatrix(true, false);
    // A damped spring trailing a point below the head gives the hair its swing.
    const head = shared.head.value;
    const anchor = V(head.x, head.y - 0.15, head.z - 0.08).applyMatrix4(group.matrixWorld);
    trail ??= anchor.clone();
    trailSpeed.addScaledVector(anchor.clone().sub(trail), 110 * dt).multiplyScalar(Math.exp(-7 * dt));
    trail.addScaledVector(trailSpeed, dt);
    const inverse = group.getWorldQuaternion(new THREE.Quaternion()).invert();
    const sway = trail.clone().sub(anchor).clampLength(0, 0.14).applyQuaternion(inverse);
    uniforms.sway.value.copy(sway);

    for (const c of curls) {
      c.speed.addScaledVector(sway.clone().multiplyScalar(0.6).sub(c.offset), c.stiffness * dt).multiplyScalar(Math.exp(-6 * dt));
      c.offset.addScaledVector(c.speed, dt).clampLength(0, 0.05);
      c.mesh.position.copy(c.home).add(c.offset);
    }
    if (tail) moveTail(dt);
  }

  return { build, move };
}
