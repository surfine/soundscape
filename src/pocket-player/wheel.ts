export const WHEEL_STEP_DEG = 15;
export const WHEEL_HYSTERESIS_DEG = 8;
export const WHEEL_MOVE_RATIO = 0.1;
export const WHEEL_DEAD_RATIO = 0.38;
export const WHEEL_TIERS = Object.freeze([1, 2, 3, 5, 8, 13, 21, 34]);
export const WHEEL_SEEK_TIERS = Object.freeze([5, 5, 5, 10, 10, 10, 20]);
export const WHEEL_TIER_MS = 500;
export const WHEEL_MIN_SPEED = 180;
export const WHEEL_CAP_SPEED = 400;
export const WHEEL_GAP_MS = 250;
export const WHEEL_SMOOTHING = 0.15;
export const WHEEL_TAP_DEG = 8;
export const WHEEL_TAP_MS = 400;
export const WHEEL_CLICK_HZ = 2100;

export type WheelCardinal = 0 | 1 | 2 | 3; // 0 top (MENU), 1 right (NEXT), 2 bottom (PLAY/PAUSE), 3 left (PREV)

export interface WheelStepResult {
  steps: number;
  dir: 1 | -1;
  tier: number;
  speed: number;
  remainder: number;
}

export interface WheelGestureOptions {
  stepDegrees?: number;
  hysteresisDeg?: number;
  moveRatio?: number;
  deadRatio?: number;
  tiers?: readonly number[];
  tierMs?: number;
  minSpeed?: number;
  capSpeed?: number;
  gapMs?: number;
  smoothing?: number;
  radius?: number;
  reduced?: boolean;
}

/** Shortest signed arc between two angles, in (-180, 180]. */
export function wheelAngleDelta(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/** Which cardinal position a point on the ring lands on: 0 top, 1 right, 2 bottom, 3 left. */
export function wheelCardinal(x: number, y: number): WheelCardinal {
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  if (deg >= 45 && deg < 135) return 2;
  if (deg >= 135 && deg < 225) return 3;
  if (deg >= 225 && deg < 315) return 0;
  return 1;
}

export function createWheelGesture(options: WheelGestureOptions = {}) {
  const stepDegrees = options.stepDegrees || WHEEL_STEP_DEG;
  const hysteresisDeg = options.hysteresisDeg ?? WHEEL_HYSTERESIS_DEG;
  const moveRatio = options.moveRatio ?? WHEEL_MOVE_RATIO;
  const deadRatio = options.deadRatio ?? WHEEL_DEAD_RATIO;
  const tiers = options.tiers || WHEEL_TIERS;
  const tierMs = options.tierMs ?? WHEEL_TIER_MS;
  const minSpeed = options.minSpeed ?? WHEEL_MIN_SPEED;
  const capSpeed = options.capSpeed ?? WHEEL_CAP_SPEED;
  const gapMs = options.gapMs ?? WHEEL_GAP_MS;
  const smoothing = options.smoothing ?? WHEEL_SMOOTHING;
  const radius = options.radius || 100;
  const reduced = options.reduced === true;

  let dir: 0 | 1 | -1 = 0;
  let revert = 0;
  let acc = 0;
  let speed = 0;
  let tierStartedAt: number | null = null;
  let lastAngle: number | null = null;
  let lastX = 0;
  let lastY = 0;
  let lastTime = 0;

  function reset(): void {
    dir = 0;
    revert = 0;
    acc = 0;
    speed = 0;
    tierStartedAt = null;
    lastAngle = null;
    lastTime = 0;
  }

  function sample(x: number, y: number, time: number): WheelStepResult | null {
    if (Math.hypot(x, y) < radius * deadRatio) return null;
    if (lastAngle !== null && Math.hypot(x - lastX, y - lastY) < radius * moveRatio) return null;
    const angle = (Math.atan2(y, x) * 180) / Math.PI;
    let result: WheelStepResult | null = null;

    if (lastAngle !== null) {
      const delta = wheelAngleDelta(lastAngle, angle);
      if (delta !== 0) {
        const sign: 1 | -1 = delta > 0 ? 1 : -1;
        if (dir !== 0 && sign !== dir) {
          revert += Math.abs(delta);
          if (revert < hysteresisDeg) {
            lastAngle = angle;
            lastX = x;
            lastY = y;
            return null;
          }
          dir = sign;
          revert = 0;
          acc = 0;
          speed = 0;
          tierStartedAt = null;
        } else {
          dir = sign;
          revert = 0;
        }
        acc += Math.abs(delta);
        const dt = time - lastTime;
        const instant = dt > 0 ? Math.min((Math.abs(delta) / dt) * 1000, capSpeed) : capSpeed;
        if (speed === 0 || instant < minSpeed || dt > gapMs) {
          speed = instant;
          tierStartedAt = null;
        } else {
          speed += smoothing * (instant - speed);
        }
        let tier = 0;
        if (!reduced && speed >= minSpeed) {
          if (tierStartedAt === null) tierStartedAt = time;
          tier = Math.min(tiers.length - 1, Math.floor((time - tierStartedAt) / tierMs));
        }
        const steps = Math.floor(acc / stepDegrees);
        acc -= steps * stepDegrees;
        if (steps > 0) {
          result = { steps, dir, tier, speed: Math.round(speed), remainder: acc };
        }
      }
    }

    lastAngle = angle;
    lastX = x;
    lastY = y;
    lastTime = time;
    return result;
  }

  return { sample, reset };
}

let clickCtx: AudioContext | null = null;

/** 14ms of 2.1 kHz square wave — the iPod clicker tick. */
export function playClickSfx(enabled: boolean): void {
  if (!enabled || typeof AudioContext !== "function") return;
  try {
    if (!clickCtx) clickCtx = new AudioContext();
    if (clickCtx.state === "suspended") void clickCtx.resume().catch(() => {});
    const now = clickCtx.currentTime;
    const osc = clickCtx.createOscillator();
    const gain = clickCtx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(WHEEL_CLICK_HZ, now);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
    osc.connect(gain);
    gain.connect(clickCtx.destination);
    osc.start(now);
    osc.stop(now + 0.015);
  } catch {
    /* audio blocked */
  }
}
