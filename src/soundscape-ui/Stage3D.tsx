import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import * as THREE from "three";
import { drawSilhouetteStage } from "../dancer/renderer.ts";
import type { Lang } from "../pocket-player/i18n.ts";

export type StageFilter = "smooth" | "16bit" | "8bit";

export interface BeatTelemetry {
  playing: boolean;
  energy: number;
  bass: number;
  beat: boolean;
  bpm: number;
  color: string;
}

interface Stage3DProps {
  lang: Lang;
  playing: boolean;
  fieldColor: string;
  monochrome: boolean;
  onPollBeat: () => Promise<BeatTelemetry | null>;
}

const FILTER_LABELS: Record<StageFilter, { en: string; zh: string }> = {
  smooth: { en: "Classic", zh: "经典平滑" },
  "16bit": { en: "16-bit", zh: "16 位像素" },
  "8bit": { en: "8-bit Bayer", zh: "8 位抖动" },
};

export function Stage3D({ lang, playing, fieldColor, monochrome, onPollBeat }: Stage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState<StageFilter>("smooth");
  const [paused, setPaused] = useState<boolean>(false);

  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
    [],
  );

  const telemetryRef = useRef<BeatTelemetry>({
    playing,
    energy: 0.3,
    bass: 0.25,
    beat: false,
    bpm: 118,
    color: fieldColor,
  });
  telemetryRef.current.playing = playing;
  telemetryRef.current.color = fieldColor;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = Math.max(240, host.clientWidth || 480);
    const height = Math.max(180, host.clientHeight || 280);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: filter === "smooth", alpha: false });
    } catch {
      return;
    }

    const pixelScale = filter === "8bit" ? 0.3 : filter === "16bit" ? 0.5 : Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(pixelScale);
    renderer.setSize(width, height, false);
    renderer.domElement.className = `ss-stage-webgl is-${filter}`;
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(monochrome ? "#e7e5dd" : fieldColor || "rgb(172 170 162)");
    scene.background = bgColor;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    camera.position.set(0, 0.35, 4.4);
    camera.lookAt(0, 0.1, 0);

    // 2D HiDPI Silhouette Clio texture projected onto a 3D stage plane
    const texCanvas = document.createElement("canvas");
    texCanvas.width = 256;
    texCanvas.height = 256;
    const texCtx = texCanvas.getContext("2d");
    const clioTex = new THREE.CanvasTexture(texCanvas);
    clioTex.magFilter = filter === "smooth" ? THREE.LinearFilter : THREE.NearestFilter;
    clioTex.minFilter = filter === "smooth" ? THREE.LinearFilter : THREE.NearestFilter;

    const planeGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const planeMat = new THREE.MeshBasicMaterial({ map: clioTex, transparent: true });
    const clioMesh = new THREE.Mesh(planeGeo, planeMat);
    clioMesh.position.set(0, 0.05, 0);
    scene.add(clioMesh);

    // 3D Stage Floor Ring pulsing with bass
    const ringGeo = new THREE.RingGeometry(0.95, 1.04, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: monochrome ? 0x000000 : 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(0, -1.02, 0);
    scene.add(ringMesh);

    // 3D White Earbud Cord sweeping behind Clio
    const cordMat = new THREE.MeshBasicMaterial({ color: monochrome ? 0x000000 : 0xffffff });
    let cordMesh: THREE.Mesh | null = null;

    let raf = 0;
    let active = true;
    let polling = false;
    let beatPos = 0;
    let lastT = performance.now();

    const renderFrame = (now: number) => {
      if (!active || !renderer) return;
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;

      const tel = telemetryRef.current;
      const currentColor = new THREE.Color(monochrome ? "#e7e5dd" : tel.color || "rgb(172 170 162)");
      scene.background = currentColor;

      const motionActive = tel.playing && !paused && !reducedMotion;
      if (motionActive) {
        const bpm = tel.bpm > 40 ? tel.bpm : 118;
        if (tel.beat) beatPos = Math.floor(beatPos) + 1;
        else beatPos += (dt * bpm * (0.8 + tel.energy * 0.6)) / 60;
      }

      if (texCtx) {
        drawSilhouetteStage(texCtx, 256, 256, {
          playing: tel.playing,
          beatPos,
          energy: tel.energy,
          fieldColor: tel.color || "rgb(172 170 162)",
          reducedMotion: paused || reducedMotion,
          monochrome,
        });
        clioTex.needsUpdate = true;
      }

      // Beat-reactive 3D camera orbit & ring pulse
      const sway = motionActive ? Math.sin(beatPos * 0.45) * 0.85 : 0;
      const zoom = motionActive ? 4.4 - tel.energy * 0.55 : 4.4;
      camera.position.set(sway, 0.35 + (motionActive ? Math.sin(beatPos * 0.9) * 0.08 : 0), zoom);
      camera.lookAt(0, 0.05, 0);
      clioMesh.lookAt(camera.position.x, clioMesh.position.y, camera.position.z);

      const pulse = 1 + (motionActive ? tel.bass * 0.45 : 0);
      ringMesh.scale.set(pulse, pulse, 1);

      if (cordMesh) {
        scene.remove(cordMesh);
        cordMesh.geometry.dispose();
      }
      const swing = motionActive ? Math.sin(beatPos * Math.PI) * 0.32 : 0;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.24, -0.1, 0.05),
        new THREE.Vector3(0.75 + swing, -0.55, 0.35),
        new THREE.Vector3(0.45 - swing * 0.5, -1.0, 0.6),
      ]);
      cordMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.022, 6, false), cordMat);
      scene.add(cordMesh);

      renderer.render(scene, camera);

      if (motionActive && !polling) {
        polling = true;
        void onPollBeat()
          .then((b) => {
            if (b) telemetryRef.current = b;
          })
          .finally(() => {
            polling = false;
          });
      }

      if (motionActive) {
        raf = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame(performance.now());

    const ro =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            if (!renderer || !host) return;
            const w = Math.max(240, host.clientWidth || 480);
            const h = Math.max(180, host.clientHeight || 280);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h, false);
            if (!playing || paused || reducedMotion) renderer.render(scene, camera);
          })
        : null;
    ro?.observe(host);

    return () => {
      active = false;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      if (cordMesh) cordMesh.geometry.dispose();
      planeGeo.dispose();
      planeMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      cordMat.dispose();
      clioTex.dispose();
      renderer?.dispose();
    };
  }, [filter, paused, reducedMotion, playing, monochrome, fieldColor, onPollBeat]);

  return (
    <div class="ss-stage-view">
      <div class="ss-stage-toolbar">
        <div class="ss-stage-filters">
          {(["smooth", "16bit", "8bit"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              class={`ss-btn ${filter === mode ? "is-active" : ""}`}
              onClick={() => setFilter(mode)}
            >
              {lang === "zh" ? FILTER_LABELS[mode].zh : FILTER_LABELS[mode].en}
            </button>
          ))}
        </div>
        <button type="button" class="ss-btn" onClick={() => setPaused((v) => !v)}>
          {paused ? (lang === "zh" ? "恢复舞台" : "Resume") : lang === "zh" ? "暂停舞台" : "Pause"}
        </button>
      </div>
      <div ref={hostRef} class="ss-stage-canvas-host" />
    </div>
  );
}
