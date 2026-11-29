export const DANCE_POSES = [
  "bounce",
  "clap",
  "pointUp",
  "pointCam",
  "spin",
  "jump",
  "shimmy",
  "disco",
  "kick",
  "vogue",
  "robot",
  "cheer",
] as const;

export type DancePoseName = (typeof DANCE_POSES)[number];

export const DANCE_PHRASES: readonly (readonly DancePoseName[])[] = [
  ["bounce", "clap", "disco", "pointUp", "shimmy", "kick", "spin", "jump"],
  ["robot", "vogue", "bounce", "pointCam", "kick", "clap", "shimmy", "cheer"],
  ["disco", "bounce", "robot", "pointUp", "spin", "vogue", "kick", "jump"],
  ["shimmy", "clap", "bounce", "disco", "robot", "pointCam", "spin", "cheer"],
  ["kick", "robot", "vogue", "clap", "pointUp", "shimmy", "bounce", "jump"],
];

export const DU = {
  W: 96,
  H: 96,
  GY: 88,
  CX: 48,
  thigh: 6,
  shin: 6,
  upper: 8,
  fore: 7,
  arm: 3,
  leg: 4,
} as const;

export type EyeKind = "dot" | "happy" | "wink" | "flat";
export type HandKind = "mitt" | "point" | "cam" | "flat";

export interface PoseSpec {
  dx: number;
  dy: number;
  tilt: number;
  bw: number;
  bh: number;
  arms: [[number, number], [number, number]];
  legs: [[number, number], [number, number]];
  face: "front" | "side";
  fdir: number;
  eyes: EyeKind;
  hands: [HandKind, HandKind];
  air: boolean;
  mouthO: number;
  hipX: number;
  sideTail?: boolean;
}

export interface DancePoseResult {
  name: DancePoseName;
  p: number;
  s: number;
  beat: number;
}

function clamp(v: number, lo = 0, hi = 1): number {
  return v < lo ? lo : Math.min(v, hi);
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Pure deterministic pose selector driven by external beat position (beatPos = t * bpm / 60).
 * No movie-timeline globals.
 */
export function dancePose(
  beatPos: number,
  opts: { pose?: DancePoseName; p?: number; seed?: number; jumpBeat?: boolean } = {},
): DancePoseResult {
  const b = Math.floor(beatPos);
  const p = clamp(beatPos - b);
  const s = b & 1 ? 1 : -1;
  if (opts.pose) {
    return { name: opts.pose, p: opts.p ?? p, s, beat: b };
  }
  if (opts.jumpBeat) {
    return { name: "jump", p, s, beat: b };
  }
  const bar = Math.floor(b / 4);
  const inBar = ((b % 4) + 4) % 4;
  const phraseIdx = Math.floor(hash(Math.floor(bar / 2) * 3.7 + (opts.seed ?? 0)) * DANCE_PHRASES.length);
  const phrase = DANCE_PHRASES[phraseIdx] ?? DANCE_PHRASES[0];
  const name = phrase?.[(bar & 1) * 4 + inBar] ?? "bounce";
  return { name, p, s, beat: b };
}

export function poseSpec(name: DancePoseName, p: number, s: number): PoseSpec {
  const PI = Math.PI;
  const R = Math.round;
  const sp: PoseSpec = {
    dx: 0,
    dy: 0,
    tilt: 0,
    bw: 22,
    bh: 17,
    arms: [
      [0.35, 0.2],
      [0.35, 0.2],
    ],
    legs: [
      [0.1, 0],
      [0.1, 0],
    ],
    face: "front",
    fdir: 1,
    eyes: "dot",
    hands: ["mitt", "mitt"],
    air: false,
    mouthO: 0,
    hipX: 4,
  };
  const L = s < 0 ? 0 : 1;
  const O = 1 - L;

  switch (name) {
    case "bounce": {
      const d = p < 0.5 ? 1 : 1 - (p - 0.5) * 1.2;
      sp.bw = 22 + R(3 * d);
      sp.bh = 17 - R(3 * d);
      sp.hipX = 5;
      sp.legs = [
        [0.25 + 0.95 * d, -0.35 - 1.7 * d],
        [0.25 + 0.95 * d, -0.35 - 1.7 * d],
      ];
      sp.arms = [
        [0.75 + 0.3 * d, -0.9 * d],
        [0.75 + 0.3 * d, -0.9 * d],
      ];
      sp.eyes = d > 0.8 ? "happy" : "dot";
      break;
    }
    case "clap": {
      const c = p < 0.3;
      sp.bw = 19;
      sp.bh = 20;
      sp.hipX = 3;
      sp.dy = -2;
      sp.arms = c
        ? [
            [PI + 0.3, 0.62],
            [PI + 0.3, 0.62],
          ]
        : [
            [PI - 0.05, 0.45],
            [PI - 0.05, 0.45],
          ];
      sp.legs = [
        [0, 0],
        [0, 0],
      ];
      sp.eyes = c ? "happy" : "dot";
      sp.mouthO = c ? 2 : 0;
      break;
    }
    case "pointUp": {
      sp.arms[L] = [2.55, 0];
      sp.hands[L] = "point";
      sp.arms[O] = [1.05, -2.25];
      sp.tilt = 0.2 * (L ? 1 : -1);
      sp.legs[L] = [0.05, 0];
      sp.legs[O] = [0.55, -1.05];
      sp.eyes = "happy";
      sp.dy = p < 0.12 ? 1 : 0;
      break;
    }
    case "pointCam": {
      sp.bw = 24;
      sp.bh = 19;
      sp.arms[L] = [1.75, 0.25];
      sp.hands[L] = "cam";
      sp.arms[O] = [1.05, -2.25];
      sp.tilt = 0.12 * (L ? 1 : -1);
      sp.eyes = "wink";
      sp.legs = [
        [0.5, 0],
        [0.5, 0],
      ];
      sp.hipX = 5;
      break;
    }
    case "spin": {
      const back = p >= 0.5;
      sp.face = "side";
      sp.fdir = (back ? -1 : 1) * s;
      sp.bw = 14;
      sp.bh = 19;
      sp.hipX = 2;
      sp.arms = [
        [2.75, 1.25],
        [2.75, 1.25],
      ];
      const tuck = sp.fdir > 0 ? 0 : 1;
      sp.legs[tuck] = [1.25, -2.6];
      sp.legs[1 - tuck] = [0, 0];
      sp.eyes = "happy";
      sp.dy = -1;
      break;
    }
    case "jump": {
      const h = Math.sin(PI * clamp(p * 1.15));
      sp.air = h > 0.05;
      sp.dy = -R(16 * h);
      sp.legs = [
        [0.5 + 0.3 * h, 0],
        [0.5 + 0.3 * h, 0],
      ];
      sp.arms = [
        [2.3 + 0.25 * h, 0],
        [2.3 + 0.25 * h, 0],
      ];
      sp.eyes = "happy";
      sp.mouthO = h > 0.3 ? 3 : 0;
      sp.bh = 17 + (h > 0.5 ? 2 : 0);
      sp.bw = 22 - (h > 0.5 ? 2 : 0);
      break;
    }
    case "shimmy": {
      const sh = Math.floor(p * 4) & 1 ? 1 : 0;
      const d = L ? 1 : -1;
      sp.tilt = (0.5 + 0.05 * sh) * d;
      sp.arms = [
        [PI / 2 + 0.1, 0],
        [PI / 2 + 0.1, 0],
      ];
      sp.legs[L] = [0.85, -1.1];
      sp.legs[O] = [0.75, 0];
      sp.hipX = 5;
      sp.eyes = "happy";
      sp.dx = d * 2;
      break;
    }
    case "disco": {
      sp.arms[L] = [0.85, 0];
      sp.hands[L] = "point";
      sp.arms[O] = [PI - 0.25, 1.35];
      sp.tilt = -0.22 * (L ? 1 : -1);
      sp.legs[L] = [0.6, 0];
      sp.legs[O] = [0.15, -0.75];
      sp.hipX = 5;
      sp.eyes = "happy";
      break;
    }
    case "kick": {
      const k = clamp(Math.sin(PI * clamp(p * 1.5 + 0.15)));
      sp.legs[L] = [0.3 + 1.35 * k, -0.15 * k];
      sp.legs[O] = [0.08, 0];
      sp.arms = [
        [PI / 2, 0.1],
        [PI / 2, 0.1],
      ];
      sp.tilt = -0.24 * k * (L ? 1 : -1);
      sp.eyes = k > 0.5 ? "happy" : "dot";
      break;
    }
    case "vogue": {
      sp.arms[L] = [PI - 0.2, 1.55];
      sp.arms[O] = [PI / 2 - 0.05, 0];
      sp.hands[O] = "flat";
      sp.legs[L] = [-0.3, 0];
      sp.legs[O] = [0.4, 0];
      sp.tilt = 0.16 * (L ? 1 : -1);
      sp.eyes = "wink";
      break;
    }
    case "robot": {
      const q = Math.floor(p * 4) & 1;
      sp.arms = [
        [PI / 2, q ? PI / 2 : -PI / 2],
        [PI / 2, q ? -PI / 2 : PI / 2],
      ];
      sp.legs = [
        [PI / 2 - 0.1, -PI / 2 + 0.1],
        [PI / 2 - 0.1, -PI / 2 + 0.1],
      ];
      sp.hipX = 5;
      sp.eyes = "flat";
      sp.dx = q ? 1 : -1;
      break;
    }
    case "cheer": {
      const d = p < 0.6 ? 1 : 1 - (p - 0.6) * 1.5;
      sp.legs = [
        [(PI / 2) * d + 0.3 * (1 - d), 0],
        [(PI / 2) * d + 0.3 * (1 - d), 0],
      ];
      sp.hipX = 3;
      sp.arms = [
        [2.45, 0],
        [2.45, 0],
      ];
      sp.hands = ["point", "point"];
      sp.eyes = "happy";
      sp.mouthO = 3;
      sp.sideTail = d > 0.5;
      break;
    }
  }
  return sp;
}
