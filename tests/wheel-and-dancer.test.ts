import { describe, expect, it } from "vitest";
import { DANCE_POSES, dancePose, poseSpec } from "../src/dancer/poses.ts";
import { createWheelGesture, wheelCardinal } from "../src/pocket-player/wheel.ts";

describe("Pocket Player click wheel", () => {
  it("maps screen coordinates to cardinal marks (0 top, 1 right, 2 bottom, 3 left)", () => {
    expect(wheelCardinal(0, -80)).toBe(0);
    expect(wheelCardinal(80, 0)).toBe(1);
    expect(wheelCardinal(0, 80)).toBe(2);
    expect(wheelCardinal(-80, 0)).toBe(3);
  });

  it("advances one step per 15 degrees and ignores dead zone", () => {
    const g = createWheelGesture({ radius: 100 });
    expect(g.sample(0, 10, 0)).toBeNull();
    expect(g.sample(0, -80, 0)).toBeNull();
    // +16 deg clockwise from top (-90 deg -> -74 deg)
    const rad = (-74 * Math.PI) / 180;
    const step = g.sample(Math.cos(rad) * 80, Math.sin(rad) * 80, 120);
    expect(step?.steps).toBe(1);
    expect(step?.dir).toBe(1);
  });

  it("locks acceleration tier to 0 when reduced motion is enabled", () => {
    const g = createWheelGesture({ radius: 100, reduced: true });
    let lastTier = 0;
    for (let i = 0; i <= 20; i += 1) {
      const deg = -90 + i * 20;
      const rad = (deg * Math.PI) / 180;
      const res = g.sample(Math.cos(rad) * 80, Math.sin(rad) * 80, i * 40);
      if (res) lastTier = res.tier;
    }
    expect(lastTier).toBe(0);
  });
});

describe("Dancer 2D poses", () => {
  it("produces deterministic poses from external beat position", () => {
    const a = dancePose(4.25);
    const b = dancePose(4.25);
    expect(a).toEqual(b);
    expect(DANCE_POSES).toContain(a.name);
  });

  it("computes valid pose specs for all 12 dance poses", () => {
    for (const name of DANCE_POSES) {
      const sp = poseSpec(name, 0.25, 1);
      expect(sp.bw).toBeGreaterThan(0);
      expect(sp.bh).toBeGreaterThan(0);
    }
  });
});
