// First-person arms and hands. Built from simple shapes with jointed fingers, so the
// grip, the support hand and each reload style can be posed without animation clips.
// Everything is in weapon space: barrel along -Z, grip near the origin (see guns.ts).
import { CapsuleGeometry, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from "three";

export type ReloadStyle = "mag" | "bolt" | "shells" | "lever";

// Feel constants.
const HAND_SIZE = 1.18;
const ELBOW_R = new Vector3(0.17, -0.4, 0.62);
const ELBOW_L = new Vector3(-0.36, -0.38, 0.36);
const GRIP_CURL = 1;
const SUPPORT_CURL = 0.72;
const OPEN_CURL = 0.35;
const FINGERS = [0.074, 0.084, 0.078, 0.062];
const JOINTS = [0.45, 0.31, 0.24];
const BEND = [0.75, 1.15, 0.85];

interface Pose {
  pos: Vector3;
  quat: Quaternion;
  curl: number;
}
type Track = readonly (readonly [number, Pose])[];

const m4 = new Matrix4();
/** A hand pose: wrist position, the way the fingers point, the way the palm faces, and how closed the fingers are. */
function pose(p: [number, number, number], fingers: [number, number, number], palm: [number, number, number], curl: number): Pose {
  const f = new Vector3(...fingers).normalize();
  const n = new Vector3(...palm);
  n.addScaledVector(f, -n.dot(f)).normalize();
  const x = new Vector3().crossVectors(n, f);
  m4.makeBasis(x, n.clone().negate(), f.clone().negate());
  return { pos: new Vector3(...p), quat: new Quaternion().setFromRotationMatrix(m4), curl };
}

const ease = (k: number) => k * k * (3 - 2 * k);
const out: Pose = { pos: new Vector3(), quat: new Quaternion(), curl: 0 };
function sample(track: Track, t: number): Pose {
  let a = track[0];
  let b = track[track.length - 1];
  if (!a || !b) return out;
  for (let i = 0; i < track.length - 1; i++) {
    const p = track[i];
    const q = track[i + 1];
    if (p && q && t >= p[0] && t <= q[0]) {
      a = p;
      b = q;
      break;
    }
  }
  const k = b[0] > a[0] ? ease(Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])))) : 0;
  out.pos.lerpVectors(a[1].pos, b[1].pos, k);
  out.quat.slerpQuaternions(a[1].quat, b[1].quat, k);
  out.curl = a[1].curl + (b[1].curl - a[1].curl) * k;
  return out;
}

let fingerGeo: CapsuleGeometry | undefined;
let palmGeo: SphereGeometry | undefined;
let armGeo: CylinderGeometry | undefined;
let knuckleGeo: SphereGeometry | undefined;

interface Hand {
  root: Group;
  curl: (c: number) => void;
}
/** A hand with its wrist at the origin, fingers along -Z and palm facing -Y. `side` is 1 for the left hand. */
function makeHand(side: 1 | -1, glove: MeshStandardMaterial, pad: MeshStandardMaterial): Hand {
  fingerGeo ??= new CapsuleGeometry(0.5, 1, 5, 12).rotateX(Math.PI / 2);
  palmGeo ??= new SphereGeometry(1, 20, 14);
  knuckleGeo ??= new SphereGeometry(1, 12, 8);
  const root = new Group();
  root.scale.setScalar(HAND_SIZE);
  const palm = new Mesh(palmGeo, glove);
  palm.scale.set(0.045, 0.019, 0.056);
  palm.position.set(0, 0, -0.05);
  root.add(palm);
  // Soft thumb mound instead of a rectangular armour plate.
  const back = new Mesh(palmGeo, glove);
  back.scale.set(0.025, 0.022, 0.034);
  back.position.set(side * 0.025, -0.003, -0.035);
  root.add(back);
  const heel = new Mesh(knuckleGeo, glove);
  heel.scale.set(0.03, 0.017, 0.027);
  heel.position.set(0, 0, -0.008);
  root.add(heel);

  const joints: Group[][] = [];
  const segment = (parent: Group, length: number, radius: number) => {
    const pivot = new Group();
    const mesh = new Mesh(fingerGeo, glove);
    // The source capsule is two units long; normalize its full length.
    // Slight overlap conceals the mechanical gaps at bent joints.
    mesh.scale.set(radius * 2, radius * 1.7, (length + 0.006) / 2);
    mesh.position.z = -length / 2;
    pivot.add(mesh);
    parent.add(pivot);
    return pivot;
  };
  FINGERS.forEach((length, i) => {
    const chain: Group[] = [];
    let parent = root;
    let z = -0.098;
    JOINTS.forEach((part, j) => {
      const pivot = segment(parent, length * part + 0.008, 0.0105 - j * 0.0008 - (i === 3 ? 0.001 : 0));
      pivot.position.set(j === 0 ? side * (0.0325 - i * 0.0215) : 0, 0, z);
      z = -length * part;
      chain.push(pivot);
      parent = pivot;
    });
    const tip = chain[2];
    if (tip) {
      const nail = new Mesh(palmGeo, pad);
      nail.scale.set(i === 3 ? 0.005 : 0.006, 0.0015, 0.007);
      nail.position.set(0, 0.008, -length * 0.12);
      tip.add(nail);
    }
    const knuckle = new Mesh(knuckleGeo, glove);
    knuckle.scale.set(0.010, 0.005, 0.012);
    knuckle.position.set(side * (0.0325 - i * 0.0215), 0.010, -0.090);
    root.add(knuckle);
    joints.push(chain);
  });
  const thumb = segment(root, 0.05, 0.0125);
  thumb.position.set(side * 0.04, -0.006, -0.03);
  thumb.rotation.y = -side * 0.85;
  const thumbTip = segment(thumb, 0.04, 0.0115);
  thumbTip.position.z = -0.045;
  const thumbNail = new Mesh(palmGeo, pad);
  thumbNail.scale.set(0.007, 0.0015, 0.009);
  thumbNail.position.set(0, 0.010, -0.025);
  thumbTip.add(thumbNail);

  return {
    root,
    curl: (c) => {
      for (const chain of joints) chain.forEach((p, j) => (p.rotation.x = -c * (BEND[j] ?? 1)));
      thumb.rotation.x = -c * 0.35;
      thumbTip.rotation.x = -c * 0.5;
      thumb.rotation.z = side * c * 0.35;
    },
  };
}

const S = (z: number) => pose([-0.085, -0.085, z + 0.02], [0.92, 0.3, -0.15], [0.05, 1, 0.1], SUPPORT_CURL);
const GRIP = pose([0.04, -0.115, 0.125], [-0.28, 0.22, -0.93], [-1, 0.05, 0.25], GRIP_CURL);
const MELEE = pose([0.045, -0.165, 0.215], [-0.3, 0.05, -0.95], [-1, 0, 0.2], 1.1);
const BELT = pose([-0.2, -0.56, 0.16], [0.8, 0.2, -0.5], [0.2, 0.9, 0.3], OPEN_CURL);

function tracks(style: ReloadStyle, hz: number): { left: Track; right: Track } {
  const hold = S(hz);
  const still: Track = [
    [0, GRIP],
    [1, GRIP],
  ];
  if (style === "bolt") {
    const b = (p: [number, number, number]) => pose(p, [-0.55, 0.1, -0.83], [-0.35, -0.9, 0], 0.75);
    return {
      left: [
        [0, hold],
        [1, hold],
      ],
      right: [
        [0, GRIP],
        [0.14, b([0.115, 0.06, 0.13])],
        [0.26, b([0.105, 0.115, 0.13])],
        [0.42, b([0.105, 0.115, 0.24])],
        [0.5, b([0.105, 0.115, 0.24])],
        [0.66, b([0.105, 0.115, 0.12])],
        [0.76, b([0.115, 0.06, 0.12])],
        [1, GRIP],
      ],
    };
  }
  if (style === "shells" || style === "lever") {
    const port = pose([-0.09, -0.15, -0.1], [0.9, 0.35, -0.2], [0.1, 1, 0.1], 0.8);
    const push = pose([-0.085, -0.12, -0.13], [0.9, 0.35, -0.2], [0.1, 1, 0.1], 0.95);
    const end = style === "lever" ? 0.58 : 0.84;
    const n = style === "lever" ? 2 : 3;
    const left: [number, Pose][] = [[0, hold]];
    for (let i = 0; i < n; i++) {
      const t0 = 0.06 + ((end - 0.06) * i) / n;
      const d = (end - 0.06) / n;
      left.push([t0 + d * 0.3, BELT], [t0 + d * 0.72, port], [t0 + d * 0.9, push]);
    }
    left.push([Math.min(0.97, end + 0.14), hold], [1, hold]);
    const lever = pose([0.04, -0.2, 0.07], [-0.28, -0.25, -0.93], [-1, 0.05, 0.25], 0.9);
    return {
      left,
      right:
        style === "lever"
          ? [
              [0, GRIP],
              [0.6, GRIP],
              [0.72, lever],
              [0.78, lever],
              [0.9, GRIP],
              [1, GRIP],
            ]
          : still,
    };
  }
  const mz = Math.max(-0.26, hz * 0.45);
  const mag = (dy: number, curl: number) => pose([-0.09, -0.25 + dy, mz + 0.03], [0.92, 0.25, -0.2], [0.1, 0.8, -0.5], curl);
  return {
    left: [
      [0, hold],
      [0.13, mag(0, 0.55)],
      [0.18, mag(0, 0.95)],
      [0.32, pose([-0.17, -0.5, 0.08], [0.85, 0.2, -0.4], [0.2, 0.7, -0.6], 0.95)],
      [0.46, BELT],
      [0.62, mag(-0.07, 0.95)],
      [0.69, mag(0.03, 0.95)],
      [0.76, mag(0, 0.6)],
      [0.92, hold],
      [1, hold],
    ],
    right: still,
  };
}

const UP = new Vector3(0, 0, 1);
const dir = new Vector3();
const wrist = new Vector3();

export interface HandsState {
  /** How the weapon is reloaded. */
  style: ReloadStyle;
  /** Reload progress from 0 to 1, or -1 when not reloading. */
  reload: number;
  melee: boolean;
  /** Length of the weapon model, when known. */
  length?: number;
  /** Sleeve colour. */
  sleeve: number;
}

/** Arms and hands to mount in the first-person weapon group; call `userData.update(state)` every frame. */
export function createHands(): Group {
  armGeo ??= new CylinderGeometry(0.024, 0.052, 1, 20, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const group = new Group();
  const sleeve = new MeshStandardMaterial({ color: 0x39444d, roughness: 0.92, metalness: 0 });
  // Warm, matte skin and subtle nails: no metallic robot/glove highlights.
  const glove = new MeshStandardMaterial({ color: 0xb98463, roughness: 0.72, metalness: 0 });
  const pad = new MeshStandardMaterial({ color: 0xc99c83, roughness: 0.58, metalness: 0 });
  for (const m of [sleeve, glove, pad]) m.userData["shared"] = true;

  const arm = (side: 1 | -1) => {
    const hand = makeHand(side, glove, pad);
    const fore = new Mesh(armGeo, sleeve);
    const cuff = new Mesh(armGeo, glove);
    group.add(hand.root, fore, cuff);
    return { hand, fore, cuff };
  };
  const left = arm(1);
  const right = arm(-1);

  const place = (a: ReturnType<typeof arm>, p: Pose, elbow: Vector3) => {
    a.hand.root.position.copy(p.pos);
    a.hand.root.quaternion.copy(p.quat);
    a.hand.curl(p.curl);
    // The forearm runs from the elbow to just inside the glove.
    wrist.set(0, 0, 0.012).applyQuaternion(p.quat).add(p.pos);
    dir.subVectors(wrist, elbow);
    const length = dir.length();
    dir.normalize();
    a.fore.position.copy(elbow);
    a.fore.quaternion.setFromUnitVectors(UP, dir);
    a.fore.scale.set(1, 1, length);
    a.cuff.position.copy(wrist).addScaledVector(dir, -0.05);
    a.cuff.quaternion.copy(a.fore.quaternion);
    a.cuff.scale.set(0.62, 0.62, 0.05);
  };

  let key = "";
  let cached: { left: Track; right: Track } | undefined;
  let hold: Pose = S(-0.3);
  let lastSleeve = -1;
  group.userData["update"] = (s: HandsState) => {
    if (s.sleeve !== lastSleeve) {
      lastSleeve = s.sleeve;
      sleeve.color.set(s.sleeve).multiplyScalar(0.85);
    }
    left.hand.root.visible = left.fore.visible = left.cuff.visible = !s.melee;
    if (s.melee) {
      place(right, MELEE, ELBOW_R);
      return;
    }
    const hz = Math.max(-0.52, Math.min(-0.2, 0.3 - (s.length ?? 0.8) * 0.66));
    const k = `${s.style}:${hz.toFixed(3)}`;
    if (k !== key) {
      key = k;
      cached = tracks(s.style, hz);
      hold = S(hz);
    }
    if (s.reload < 0 || !cached) {
      place(left, hold, ELBOW_L);
      place(right, GRIP, ELBOW_R);
      return;
    }
    place(left, sample(cached.left, s.reload), ELBOW_L);
    place(right, sample(cached.right, s.reload), ELBOW_R);
  };
  return group;
}
