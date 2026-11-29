import { type DancePoseName, DU, dancePose, type PoseSpec, poseSpec } from "./poses.ts";

const R = Math.round;

function rot(x: number, y: number, cx: number, cy: number, a: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
}

function limb(ctx: CanvasRenderingContext2D, x0In: number, y0In: number, x1In: number, y1In: number, w: number): void {
  let x0 = R(x0In);
  let y0 = R(y0In);
  const x1 = R(x1In);
  const y1 = R(y1In);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  const o = w >> 1;
  const nip = w >= 4;
  let err = dx - dy;
  for (let n = 0; n < 200; n += 1) {
    if (nip) {
      ctx.fillRect(x0 - o, y0 - o + 1, w, w - 2);
      ctx.fillRect(x0 - o + 1, y0 - o, w - 2, w);
    } else {
      ctx.fillRect(x0 - o, y0 - o, w, w);
    }
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
}

function poly(ctx: CanvasRenderingContext2D, pts: [number, number][], color: string): void {
  if (!pts.length) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  const first = pts[0];
  if (!first) return;
  ctx.moveTo(R(first[0]), R(first[1]));
  for (let i = 1; i < pts.length; i += 1) {
    const pt = pts[i];
    if (pt) ctx.lineTo(R(pt[0]), R(pt[1]));
  }
  ctx.closePath();
  ctx.fill();
}

function danceGeom(sp: PoseSpec) {
  const { GY, CX } = DU;
  const bw = sp.bw;
  const bh = sp.bh;
  const a = sp.tilt;
  const leg = (cx: number, cy: number) =>
    ([0, 1] as const).map((i) => {
      const sd = i ? 1 : -1;
      const l = sp.legs[i];
      const [hx, hy] = rot(cx + sd * sp.hipX, cy + bh / 2 - 1, cx, cy, a);
      const kx = hx + sd * DU.thigh * Math.sin(l[0]);
      const ky = hy + DU.thigh * Math.cos(l[0]);
      return {
        hx,
        hy,
        kx,
        ky,
        fx: kx + sd * DU.shin * Math.sin(l[0] + l[1]),
        fy: ky + DU.shin * Math.cos(l[0] + l[1]),
      };
    });

  const cx = CX + sp.dx;
  let cy = 0;
  let legs = leg(cx, cy);
  const low = Math.max(legs[0]?.fy ?? 0, legs[1]?.fy ?? 0, cy + bh / 2 + 1);
  cy += GY - 3 - low + sp.dy;
  legs = leg(cx, cy);

  const sh: [[number, number], [number, number]] = [
    rot(cx - bw / 2 + 1.5, cy - 1, cx, cy, a),
    rot(cx + bw / 2 - 1.5, cy - 1, cx, cy, a),
  ];
  const arms = sp.arms.map((ar, i) => {
    const sd = i ? 1 : -1;
    const [sx, sy] = sh[i] ?? [cx, cy];
    const a1 = ar[0] + sd * a;
    const ex = sx + sd * DU.upper * Math.sin(a1);
    const ey = sy + DU.upper * Math.cos(a1);
    const a2 = a1 + ar[1];
    return {
      sx,
      sy,
      ex,
      ey,
      hx: ex + sd * DU.fore * Math.sin(a2),
      hy: ey + DU.fore * Math.cos(a2),
      a2,
      sd,
    };
  });
  return { cx, cy, x0: cx - bw / 2, y0: cy - bh / 2, legs, arms };
}

const puppetCache = new Map<string, HTMLCanvasElement>();

function renderPuppet(sp: PoseSpec, ink: string, silhouette: boolean): HTMLCanvasElement {
  const key = JSON.stringify([sp, ink, silhouette]);
  const hit = puppetCache.get(key);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = DU.W;
  c.height = DU.H;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  const g = danceGeom(sp);
  const { cx, cy, x0, y0 } = g;
  const bw = sp.bw;
  const bh = sp.bh;
  const a = sp.tilt;
  const side = sp.face === "side";
  const d = sp.fdir;

  ctx.fillStyle = ink;
  g.legs.forEach((l, i) => {
    const sd = i ? 1 : -1;
    limb(ctx, l.hx, l.hy, l.kx, l.ky, DU.leg);
    limb(ctx, l.kx, l.ky, l.fx, l.fy, DU.leg);
    const toe = side ? d : sd;
    const bx = R(l.fx) - (toe < 0 ? 5 : 1);
    const by = R(l.fy) - 1;
    ctx.fillRect(bx, by, 7, 3);
    ctx.fillRect(bx + (toe < 0 ? 0 : 1), by - 1, 6, 1);
  });

  const r = Math.min(5, bw / 2 - 0.5);
  const pts: [number, number][] = [];
  const arc = (ax: number, ay: number, a0: number) => {
    for (let j = 0; j <= 4; j += 1) {
      const an = a0 + (j / 4) * (Math.PI / 2);
      pts.push([ax + Math.cos(an) * r, ay + Math.sin(an) * r]);
    }
  };
  arc(x0 + bw - r, y0 + r, -Math.PI / 2);
  arc(x0 + bw - r, y0 + bh - r, 0);
  if (side) {
    const tx = d > 0 ? x0 + 3 : x0 + bw - 3;
    const td = d > 0 ? -1 : 1;
    pts.push([tx + td * -5, y0 + bh]);
    pts.push([tx + td * 4, y0 + bh + 6]);
    pts.push([tx + td * -1, y0 + bh]);
  } else if (!sp.sideTail) {
    pts.push([x0 + 12, y0 + bh]);
    pts.push([x0 + 6, y0 + bh + 3]);
    pts.push([x0 - 4, y0 + bh + 7]);
    pts.push([x0 + 2, y0 + bh + 1]);
  }
  arc(x0 + r, y0 + bh - r, Math.PI / 2);
  if (sp.sideTail) {
    pts.push([x0 - 9, y0 + bh - 1]);
    pts.push([x0 - 4, y0 + bh - 6]);
    pts.push([x0 - 1, y0 + bh - 10]);
  }
  arc(x0 + r, y0 + r, Math.PI);
  poly(
    ctx,
    pts.map(([px, py]) => rot(px, py, cx, cy, a)),
    ink,
  );

  // Face cut-out (destination-out in silhouette mode so the neon field shows through)
  ctx.globalCompositeOperation = silhouette ? "destination-out" : "source-over";
  ctx.fillStyle = "#ffffff";
  const eyes: [number, number, number][] = side
    ? [[d * (bw / 2 - 4), -2.5, 2]]
    : [
        [-4.5, -2.5, 2],
        [4.5, -2.5, 2],
      ];
  eyes.forEach(([ex, ey, ew], i) => {
    const [X, Y] = rot(cx + ex, cy + ey, cx, cy, a);
    const x = R(X - ew / 2);
    const y = R(Y - 1);
    const kind = sp.eyes === "wink" && i === eyes.length - 1 ? "wink" : sp.eyes;
    if (kind === "happy") {
      ctx.fillRect(x - 1, y + 1, 1, 2);
      ctx.fillRect(x, y, ew, 1);
      ctx.fillRect(x + ew, y + 1, 1, 2);
    } else if (kind === "wink") {
      ctx.fillRect(x - 1, y + 1, ew + 2, 1);
    } else if (kind === "flat") {
      ctx.fillRect(x - 1, y + 1, ew + 2, 1);
      ctx.fillRect(x, y + 2, ew, 1);
    } else {
      ctx.fillRect(x, y, ew, 3);
    }
  });
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = ink;

  g.arms.forEach((A, i) => {
    const hand = sp.hands[i];
    const sd = A.sd;
    limb(ctx, A.sx, A.sy, A.ex, A.ey, DU.arm);
    limb(ctx, A.ex, A.ey, A.hx, A.hy, DU.arm);
    const hx = R(A.hx);
    const hy = R(A.hy);
    if (hand === "cam") {
      ctx.fillRect(hx - 3, hy - 4, 7, 9);
      ctx.fillRect(hx - 4, hy - 3, 9, 7);
      ctx.fillRect(hx + (sd > 0 ? 4 : -6), hy - 6, 3, 5);
      return;
    }
    if (hand === "flat") {
      const fx = hx + sd * 3 * Math.sin(A.a2);
      const fy = hy + 3 * Math.cos(A.a2);
      limb(ctx, hx, hy, fx, fy, 4);
      return;
    }
    ctx.fillRect(hx - 2, hy - 1, 5, 4);
    ctx.fillRect(hx - 1, hy - 2, 3, 6);
    ctx.fillRect(hx - sd * 3 - (sd > 0 ? 1 : 0), hy - 2, 2, 2);
    if (hand === "point") {
      const fx = hx + sd * 4 * Math.sin(A.a2);
      const fy = hy + 4 * Math.cos(A.a2);
      limb(ctx, hx, hy, fx, fy, 2);
    }
  });

  if (puppetCache.size > 1500) puppetCache.clear();
  puppetCache.set(key, c);
  return c;
}

export interface DancerStageState {
  playing: boolean;
  beatPos: number;
  energy: number;
  fieldColor: string;
  reducedMotion: boolean;
  monochrome?: boolean;
  pose?: DancePoseName;
}

export function drawSilhouetteStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  st: DancerStageState,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = st.monochrome ? "#e7e5dd" : st.fieldColor || "rgb(172 170 162)";
  ctx.fillRect(0, 0, width, height);

  const scale = Math.max(1, Math.floor(Math.min(width, height) / 96));
  const pose = st.playing
    ? dancePose(st.reducedMotion ? Math.floor(st.beatPos) : st.beatPos, {
        ...(st.pose ? { pose: st.pose } : {}),
        jumpBeat: !st.reducedMotion && st.energy > 0.72,
      })
    : { name: "bounce" as const, p: 0.5, s: 1, beat: 0 };

  const pq = st.reducedMotion ? 0 : Math.min(0.999, Math.floor(pose.p * 8) / 8);
  const sp = poseSpec(pose.name, pq, pose.s);
  if (!st.reducedMotion && st.playing && !sp.air) {
    if (pq < 0.125) {
      sp.bw += 2;
      sp.bh -= 2;
    } else if (pq < 0.375) {
      sp.bw -= 1;
      sp.bh += 1;
    }
  }

  const puppet = renderPuppet(sp, "#000000", true);
  const dw = DU.W * scale;
  const dh = DU.H * scale;
  const centerX = width >= 420 ? Math.round(width * 0.28) : Math.round(width * 0.5);
  const x = Math.round(centerX - dw * 0.5);
  const y = Math.round(height - dh * 0.96);

  // Ground line
  const gw = 34 * scale;
  ctx.fillStyle = "#000000";
  ctx.fillRect(Math.round(centerX - gw / 2), Math.round(y + DU.GY * scale), gw, Math.max(2, scale));

  // White headphone/earbud cord accent (the only white element in silhouette mode)
  if (st.playing && !st.monochrome) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(2, Math.floor(scale * 0.9));
    ctx.beginPath();
    ctx.moveTo(Math.round(centerX + 8 * scale), Math.round(y + 42 * scale));
    ctx.quadraticCurveTo(
      Math.round(centerX + 28 * scale),
      Math.round(y + 62 * scale + Math.sin(st.beatPos * Math.PI) * 4 * scale),
      Math.round(centerX + 16 * scale),
      Math.round(y + DU.GY * scale),
    );
    ctx.stroke();
  }

  ctx.drawImage(puppet, x, y, dw, dh);
}
