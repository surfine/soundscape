import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import * as THREE from "three";
import { dancePose, poseSpec } from "../dancer/poses.ts";
import { resolveVibrantAdField } from "../dancer/renderer.ts";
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
  trackTitle: string;
  trackArtist: string;
  frameless?: boolean;
  onPollBeat: () => Promise<BeatTelemetry | null>;
  onOpenPocketPlayer: () => void;
  onSummonDancer: () => void;
  onToggleFrameless?: () => void;
}

const FILTER_LABELS: Record<StageFilter, { en: string; zh: string }> = {
  smooth: { en: "Classic", zh: "经典平滑" },
  "16bit": { en: "16-bit", zh: "16 位像素" },
  "8bit": { en: "8-bit Bayer", zh: "8 位抖动" },
};

interface ClioRig {
  root: THREE.Group;
  body: THREE.Group;
  torsoMesh: THREE.Mesh;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  eyeMat: THREE.MeshBasicMaterial;
  earLeft: THREE.Mesh;
  earRight: THREE.Mesh;
  tail: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  ipodGroup: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  dispose: () => void;
}

function createClioRig(): ClioRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const blackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x050505,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
  const whiteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x262626,
      roughness: 0.25,
      metalness: 0.05,
    }),
  );
  const darkDetailMat = track(new THREE.MeshBasicMaterial({ color: 0x161616 }));

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Iconic rounded bean/chibi torso
  const torsoGeo = track(new THREE.CapsuleGeometry(0.42, 0.2, 10, 20));
  const torsoMesh = new THREE.Mesh(torsoGeo, blackMat);
  torsoMesh.scale.set(1.18, 0.96, 0.78);
  torsoMesh.castShadow = true;
  body.add(torsoMesh);

  // Cut-out glowing eyes (match vibrant field color)
  const eyeGeo = track(new THREE.CapsuleGeometry(0.036, 0.06, 4, 8));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.14, 0.1, 0.32);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.14, 0.1, 0.32);
  body.add(leftEye, rightEye);

  // White earbuds on Clio's sides
  const earGeo = track(new THREE.SphereGeometry(0.045, 10, 10));
  const earLeft = new THREE.Mesh(earGeo, whiteMat);
  earLeft.position.set(-0.46, 0.1, 0.06);
  const earRight = new THREE.Mesh(earGeo, whiteMat);
  earRight.position.set(0.46, 0.1, 0.06);
  body.add(earLeft, earRight);

  // Little 3D tail
  const tailGeo = track(new THREE.ConeGeometry(0.09, 0.32, 10));
  const tail = new THREE.Mesh(tailGeo, blackMat);
  tail.position.set(-0.18, -0.34, -0.28);
  tail.rotation.set(-0.9, 0, 0.5);
  tail.castShadow = true;
  body.add(tail);

  // Articulated arms
  const upperArmGeo = track(new THREE.CapsuleGeometry(0.072, 0.24, 6, 10));
  const foreArmGeo = track(new THREE.CapsuleGeometry(0.065, 0.22, 6, 10));
  const handGeo = track(new THREE.SphereGeometry(0.085, 10, 10));

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.44, 0.04, 0);
    const upper = new THREE.Mesh(upperArmGeo, blackMat);
    upper.position.set(0, -0.15, 0);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    const fore = new THREE.Mesh(foreArmGeo, blackMat);
    fore.position.set(0, -0.14, 0);
    fore.castShadow = true;
    const hand = new THREE.Mesh(handGeo, blackMat);
    hand.position.set(0, -0.28, 0);
    hand.castShadow = true;
    elbow.add(fore, hand);
    shoulder.add(elbow);
    body.add(shoulder);
    return { shoulder, elbow, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Pure white 1st-gen iPod held in Clio's right hand
  const ipodGroup = new THREE.Group();
  const ipodBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.26, 0.045)), whiteMat);
  ipodBody.castShadow = true;
  const ipodScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.115, 0.085)), darkDetailMat);
  ipodScreen.position.set(0, 0.055, 0.024);
  const ipodWheel = new THREE.Mesh(track(new THREE.RingGeometry(0.025, 0.055, 18)), darkDetailMat);
  ipodWheel.position.set(0, -0.055, 0.024);
  ipodGroup.add(ipodBody, ipodScreen, ipodWheel);
  ipodGroup.position.set(0, -0.3, 0.05);
  rightArm.elbow.add(ipodGroup);

  // Articulated legs
  const thighGeo = track(new THREE.CapsuleGeometry(0.082, 0.22, 6, 10));
  const shinGeo = track(new THREE.CapsuleGeometry(0.072, 0.22, 6, 10));
  const shoeGeo = track(new THREE.BoxGeometry(0.18, 0.1, 0.28));

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.2, -0.36, 0);
    const thigh = new THREE.Mesh(thighGeo, blackMat);
    thigh.position.set(0, -0.14, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.28, 0);
    const shin = new THREE.Mesh(shinGeo, blackMat);
    shin.position.set(0, -0.14, 0);
    shin.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, blackMat);
    shoe.position.set(side * 0.03, -0.3, 0.06);
    shoe.castShadow = true;
    knee.add(shin, shoe);
    hip.add(knee);
    body.add(hip);
    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    body,
    torsoMesh,
    leftEye,
    rightEye,
    eyeMat,
    earLeft,
    earRight,
    tail,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    ipodGroup,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function Stage3D({
  lang,
  playing,
  fieldColor,
  monochrome,
  trackTitle,
  trackArtist,
  frameless = false,
  onPollBeat,
  onOpenPocketPlayer,
  onSummonDancer,
  onToggleFrameless,
}: Stage3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState<StageFilter>("smooth");
  const [paused, setPaused] = useState<boolean>(false);

  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
    [],
  );

  const telemetryRef = useRef<BeatTelemetry>({
    playing,
    energy: 0.34,
    bass: 0.3,
    beat: false,
    bpm: 118,
    color: fieldColor,
  });
  telemetryRef.current.playing = playing;
  telemetryRef.current.color = fieldColor;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = Math.max(220, host.clientWidth || 520);
    const height = Math.max(180, host.clientHeight || 320);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: filter === "smooth", alpha: false });
    } catch {
      return;
    }

    const pixelScale = filter === "8bit" ? 0.24 : filter === "16bit" ? 0.38 : Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(pixelScale);
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = `ss-stage-webgl is-${filter}`;
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const initialField = monochrome ? "#e7e5dd" : resolveVibrantAdField(fieldColor, 0);
    scene.background = new THREE.Color(initialField);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.42, 4.1);
    camera.lookAt(0, -0.1, 0);

    // 3D Stage Lighting + Shadow Map
    const hemi = new THREE.HemisphereLight(0xffffff, 0x202020, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(2.4, 4.4, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.75);
    rimLight.position.set(-2.6, 2.2, -2.8);
    scene.add(rimLight);

    // 3D Shadow-receiving floor plane
    const floorGeo = new THREE.PlaneGeometry(16, 16);
    const floorMat = new THREE.ShadowMaterial({ opacity: monochrome ? 0.24 : 0.36 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -1.02, 0);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const rig = createClioRig();
    rig.root.position.set(0, -0.04, 0);
    scene.add(rig.root);

    const cordMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x333333,
      roughness: 0.3,
    });
    let cordMesh: THREE.Mesh | null = null;

    const earWorld = new THREE.Vector3();
    const ipodWorld = new THREE.Vector3();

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
      const motionActive = tel.playing && !paused && !reducedMotion;
      if (motionActive) {
        const bpm = tel.bpm > 40 ? tel.bpm : 118;
        if (tel.beat) beatPos = Math.floor(beatPos) + 1;
        else beatPos += (dt * bpm * (0.85 + tel.energy * 0.65)) / 60;
      }

      const activeColor = monochrome ? "#e7e5dd" : resolveVibrantAdField(tel.color, beatPos);
      scene.background = new THREE.Color(activeColor);
      rig.eyeMat.color.set(activeColor);

      const pose = tel.playing
        ? dancePose(reducedMotion ? Math.floor(beatPos) : beatPos, {
            jumpBeat: !reducedMotion && tel.energy > 0.72,
          })
        : { name: "bounce" as const, p: 0.5, s: 1, beat: 0 };

      const pq = reducedMotion ? 0 : Math.min(0.999, Math.floor(pose.p * 8) / 8);
      const sp = poseSpec(pose.name, pq, pose.s);

      // Drive 3D Low-Poly Clio joints from poseSpec
      rig.body.position.set(sp.dx * 0.03, -sp.dy * 0.04, 0);
      rig.body.rotation.z = -sp.tilt;
      rig.body.rotation.y = sp.face === "side" ? sp.fdir * 1.15 : Math.sin(beatPos * 0.35) * 0.28;

      const bwScale = sp.bw / 22;
      const bhScale = sp.bh / 17;
      rig.torsoMesh.scale.set(1.18 * bwScale, 0.96 * bhScale, 0.78);

      rig.leftShoulder.rotation.z = -sp.arms[0][0];
      rig.leftShoulder.rotation.x = Math.sin(beatPos * 0.7) * 0.25;
      rig.leftElbow.rotation.z = -sp.arms[0][1];

      rig.rightShoulder.rotation.z = sp.arms[1][0];
      rig.rightShoulder.rotation.x = -Math.cos(beatPos * 0.7) * 0.25;
      rig.rightElbow.rotation.z = sp.arms[1][1];
      rig.ipodGroup.rotation.z = 0.2 * Math.sin(beatPos * 0.5);

      rig.leftHip.rotation.z = -sp.legs[0][0] * 0.75;
      rig.leftHip.rotation.x = Math.sin(beatPos * 0.9) * 0.18;
      rig.leftKnee.rotation.z = -sp.legs[0][1] * 0.75;

      rig.rightHip.rotation.z = sp.legs[1][0] * 0.75;
      rig.rightHip.rotation.x = -Math.sin(beatPos * 0.9) * 0.18;
      rig.rightKnee.rotation.z = sp.legs[1][1] * 0.75;

      // Phrase-based 3D camera cuts & beat zoom
      const barCut = Math.floor(beatPos / 8) % 3;
      const baseAngle = barCut === 1 ? -0.95 : barCut === 2 ? 0.95 : 0;
      const camOrbit = motionActive ? baseAngle + Math.sin(beatPos * 0.4) * 0.55 : 0;
      const camZoom = motionActive ? 3.85 - tel.bass * 0.5 - (tel.beat ? 0.18 : 0) : 3.95;
      camera.position.set(
        Math.sin(camOrbit) * camZoom,
        0.34 + (motionActive ? Math.sin(beatPos * 0.8) * 0.14 : 0),
        Math.cos(camOrbit) * camZoom,
      );
      camera.lookAt(0, -0.08, 0);

      rig.root.updateMatrixWorld(true);
      rig.earRight.getWorldPosition(earWorld);
      rig.ipodGroup.getWorldPosition(ipodWorld);

      if (cordMesh) {
        scene.remove(cordMesh);
        cordMesh.geometry.dispose();
      }
      const swing = motionActive ? Math.sin(beatPos * Math.PI) * 0.2 : 0.05;
      const midPoint = new THREE.Vector3(
        (earWorld.x + ipodWorld.x) * 0.5 + 0.25 + swing,
        Math.min(earWorld.y, ipodWorld.y) - 0.22,
        (earWorld.z + ipodWorld.z) * 0.5 + 0.22,
      );
      const cordCurve = new THREE.CatmullRomCurve3([earWorld, midPoint, ipodWorld]);
      cordMesh = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 18, 0.015, 6, false), cordMat);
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
            const w = Math.max(220, host.clientWidth || 520);
            const h = Math.max(180, host.clientHeight || 320);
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
      cordMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      rig.dispose();
      renderer?.dispose();
    };
  }, [filter, paused, reducedMotion, playing, monochrome, fieldColor, onPollBeat]);

  return (
    <div class={`ss-stage-view ${frameless ? "is-frameless" : ""}`}>
      {!frameless ? (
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
          <div class="ss-stage-actions">
            <button type="button" class="ss-btn" onClick={onOpenPocketPlayer}>
              {lang === "zh" ? "随身听" : "Pocket Player"}
            </button>
            <button type="button" class="ss-btn" onClick={onSummonDancer}>
              {lang === "zh" ? "归位桌宠" : "Summon Dancer"}
            </button>
            {onToggleFrameless ? (
              <button type="button" class="ss-btn" onClick={onToggleFrameless}>
                {lang === "zh" ? "悬浮舞台" : "Float Stage"}
              </button>
            ) : null}
            <button type="button" class="ss-btn" onClick={() => setPaused((v) => !v)}>
              {paused ? (lang === "zh" ? "恢复" : "Resume") : lang === "zh" ? "暂停" : "Pause"}
            </button>
          </div>
        </div>
      ) : null}
      <div class={`ss-stage-viewport is-${filter} ${monochrome ? "is-monochrome" : ""}`}>
        <div ref={hostRef} class="ss-stage-canvas-host" />
        <div class="ss-stage-ad-badge" aria-hidden="true">
          <span class="ss-stage-ad-title">{trackTitle || "Soundscape"}</span>
          {trackArtist ? <span class="ss-stage-ad-artist">{trackArtist}</span> : null}
        </div>
      </div>
    </div>
  );
}
