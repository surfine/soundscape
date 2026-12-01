import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { BrickGame } from "./brick.tsx";
import { detectLang, type Lang, t } from "./i18n.ts";
import {
  createWheelGesture,
  playClickSfx,
  WHEEL_TAP_DEG,
  WHEEL_TAP_MS,
  WHEEL_TIERS,
  wheelAngleDelta,
  wheelCardinal,
} from "./wheel.ts";

interface QueueTrack {
  id: string;
  title: string;
  current?: boolean;
}

interface MediaSnapshot {
  available?: boolean;
  source?: string;
  playing?: boolean;
  isPlaying?: boolean;
  title?: string;
  currentTitle?: string;
  artist?: string;
  album?: string;
  currentIndex?: number;
  position?: number;
  duration?: number;
  volume?: number;
  muted?: boolean;
  shuffle?: boolean;
  repeat?: string;
  color?: string;
  queue?: QueueTrack[];
}

interface IpodAdSong {
  id: string;
  name: string;
  artistName: string;
  albumName: string;
  previewUrl: string;
  durationInMillis: number;
}

interface IpodAdPlaylist {
  id: string;
  name: string;
  songIds: string[];
}

interface IpodAdCatalog {
  storefront: string;
  language: string;
  playlists: IpodAdPlaylist[];
  songs: IpodAdSong[];
}

interface BridgeClient {
  standalone: boolean;
  welcome: { language?: string; appearance?: { id?: string; theme?: string; oneBit?: boolean } };
  call: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  on: (event: string, fn: (data: unknown) => void) => () => void;
  ready: () => boolean;
}

declare global {
  interface Window {
    AIS6Bridge?: {
      connect: (opts: { appId: string; window: string; version: string }) => Promise<BridgeClient>;
    };
  }
}

type ScreenId =
  | "root"
  | "music"
  | "queue"
  | "ads-menu"
  | "ads-playlists"
  | "ads-playlist-songs"
  | "ads-songs"
  | "ads-artists"
  | "ads-artist-songs"
  | "extras"
  | "brick"
  | "settings"
  | "about"
  | "now-playing";

interface NavFrame {
  screen: ScreenId;
  selected: number;
  title: string;
  param?: string;
}

interface MenuItem {
  label: string;
  detail?: string;
  hasChevron?: boolean;
  action: () => void;
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

export function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [theme, setTheme] = useState<string>("classic");
  const [media, setMedia] = useState<MediaSnapshot>({ available: false, queue: [] });
  const [catalog, setCatalog] = useState<IpodAdCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string>("");
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [trackError, setTrackError] = useState<string>("");

  const [navStack, setNavStack] = useState<NavFrame[]>([{ screen: "root", selected: 0, title: "iPod" }]);
  const [clickerOn, setClickerOn] = useState<boolean>(true);
  const [backlightOn, setBacklightOn] = useState<boolean>(true);
  const [brickLaunch, setBrickLaunch] = useState<number>(0);
  const [ipodScale, setIpodScale] = useState<number>(0.565);

  const bridgeRef = useRef<BridgeClient | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const paddleDeltaRef = useRef<number>(0);

  const reducedMotion = useMemo(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
    [],
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver !== "function") return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const next = Math.max(0.32, Math.min((rect.width - 8) / 415, (rect.height - 8) / 692));
      setIpodScale(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const currentNav = navStack[navStack.length - 1] ?? { screen: "root" as const, selected: 0, title: "iPod" };
  const storefront = lang === "zh" ? "cn" : "us";

  const sendMediaCommand = useCallback(async (action: string, params: Record<string, unknown> = {}) => {
    const bridge = bridgeRef.current;
    if (!bridge || bridge.standalone) return false;
    try {
      const res = (await bridge.call("media.command", { action, ...params })) as {
        ok?: boolean;
        snapshot?: MediaSnapshot;
      } | null;
      if (res?.snapshot) setMedia(res.snapshot);
      if (res && res.ok === false) {
        setTrackError("status_unavailable");
        return false;
      }
      setTrackError("");
      return true;
    } catch {
      setTrackError("status_unavailable");
      return false;
    }
  }, []);

  const loadAdCatalog = useCallback(
    async (sf: string) => {
      if (catalog && catalog.storefront === sf) return catalog;
      setCatalogLoading(true);
      setCatalogError("");
      try {
        const res = await fetch(`./ipod-ads/${sf}.json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as IpodAdCatalog;
        setCatalog(data);
        return data;
      } catch {
        setCatalogError("status_not_connected");
        return null;
      } finally {
        setCatalogLoading(false);
      }
    },
    [catalog],
  );

  useEffect(() => {
    let disposed = false;
    let unsubMedia: (() => void) | null = null;
    let unsubLang: (() => void) | null = null;
    let unsubApp: (() => void) | null = null;

    async function init() {
      if (!window.AIS6Bridge) return;
      try {
        const bridge = await window.AIS6Bridge.connect({
          appId: "pocketPlayer",
          window: "pocketPlayer",
          version: "1.3.0",
        });
        if (disposed) return;
        bridgeRef.current = bridge;
        const applyTheme = (app?: { id?: string; theme?: string } | null) => {
          const id = String(app?.id || app?.theme || "system-6");
          setTheme(id);
          document.documentElement.dataset.theme = id;
        };
        setLang(detectLang(bridge.welcome.language));
        applyTheme(bridge.welcome.appearance);
        unsubLang = bridge.on("language.changed", (d) => {
          const l = (d as { language?: string } | null)?.language;
          if (l) setLang(detectLang(l));
        });
        unsubApp = bridge.on("appearance.changed", (d) => {
          applyTheme(d as { id?: string; theme?: string } | null);
        });
        unsubMedia = bridge.on("media.changed", (d) => {
          if (d && typeof d === "object") setMedia(d as MediaSnapshot);
        });
        bridge.ready();
        if (!bridge.standalone) {
          const snap = (await bridge.call("media.snapshot")) as MediaSnapshot | null;
          if (!disposed && snap) setMedia(snap);
        }
      } catch {
        /* standalone fallback */
      }
    }
    void init();

    return () => {
      disposed = true;
      unsubMedia?.();
      unsubLang?.();
      unsubApp?.();
    };
  }, []);

  // Live playhead polling while Now Playing is visible and playing
  useEffect(() => {
    const isPlaying = Boolean(media.playing || media.isPlaying);
    if (currentNav.screen !== "now-playing" || !isPlaying) return;
    const bridge = bridgeRef.current;
    if (!bridge || bridge.standalone) return;
    const id = window.setInterval(() => {
      void bridge
        .call("media.snapshot")
        .then((snap) => {
          if (snap && typeof snap === "object") setMedia(snap as MediaSnapshot);
        })
        .catch(() => {});
    }, 500);
    return () => window.clearInterval(id);
  }, [currentNav.screen, media.playing, media.isPlaying]);

  const pushScreen = useCallback((screen: ScreenId, title: string, param?: string) => {
    setNavStack((prev) => [...prev, { screen, selected: 0, title, ...(param ? { param } : {}) }]);
  }, []);

  const popScreen = useCallback(() => {
    setNavStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  const items: MenuItem[] = useMemo(() => {
    const queue = media.queue || [];
    switch (currentNav.screen) {
      case "root": {
        const list: MenuItem[] = [
          { label: t("menu_music", lang), hasChevron: true, action: () => pushScreen("music", t("menu_music", lang)) },
          {
            label: t("menu_extras", lang),
            hasChevron: true,
            action: () => pushScreen("extras", t("menu_extras", lang)),
          },
          {
            label: t("menu_settings", lang),
            hasChevron: true,
            action: () => pushScreen("settings", t("menu_settings", lang)),
          },
        ];
        if (queue.length > 0 || media.playing || media.isPlaying) {
          list.push({
            label: t("menu_now_playing", lang),
            hasChevron: true,
            action: () => pushScreen("now-playing", t("menu_now_playing", lang)),
          });
        }
        list.push(
          {
            label: t("menu_stage", lang),
            hasChevron: true,
            action: () => void sendMediaCommand("open-stage"),
          },
          {
            label: t("menu_summon_dancer", lang),
            action: () => void sendMediaCommand("summon-dancer"),
          },
        );
        return list;
      }
      case "music":
        return [
          {
            label: t("menu_soundscape_queue", lang),
            detail: `${queue.length}`,
            hasChevron: true,
            action: () => pushScreen("queue", t("menu_soundscape_queue", lang)),
          },
          {
            label: t("menu_ipod_ads", lang),
            hasChevron: true,
            action: () => {
              void loadAdCatalog(storefront);
              pushScreen("ads-menu", t("menu_ipod_ads", lang));
            },
          },
        ];
      case "queue":
        if (!queue.length) return [{ label: t("menu_no_music", lang), action: () => {} }];
        return queue.map((q, idx) => ({
          label: q.title,
          detail: q.current ? "♪" : "",
          action: () => {
            void sendMediaCommand("play-index", { index: idx });
            pushScreen("now-playing", t("menu_now_playing", lang));
          },
        }));
      case "ads-menu":
        if (catalogLoading) return [{ label: t("status_loading", lang), action: () => {} }];
        if (catalogError) return [{ label: t(catalogError, lang), action: () => void loadAdCatalog(storefront) }];
        return [
          {
            label: t("menu_playlists", lang),
            hasChevron: true,
            action: () => pushScreen("ads-playlists", t("menu_playlists", lang)),
          },
          {
            label: t("menu_artists", lang),
            hasChevron: true,
            action: () => pushScreen("ads-artists", t("menu_artists", lang)),
          },
          {
            label: t("menu_songs", lang),
            hasChevron: true,
            action: () => pushScreen("ads-songs", t("menu_songs", lang)),
          },
        ];
      case "ads-playlists":
        return (catalog?.playlists || []).map((pl) => ({
          label: pl.name,
          hasChevron: true,
          action: () => pushScreen("ads-playlist-songs", pl.name, pl.id),
        }));
      case "ads-playlist-songs": {
        const pl = catalog?.playlists.find((p) => p.id === currentNav.param);
        const idSet = new Set(pl?.songIds || []);
        const tracks = (catalog?.songs || []).filter((s) => idSet.has(s.id));
        return tracks.map((s, idx) => ({
          label: s.name,
          detail: s.artistName,
          action: () => {
            void sendMediaCommand("play-ipod-ad-tracks", { tracks, startIndex: idx });
            pushScreen("now-playing", t("menu_now_playing", lang));
          },
        }));
      }
      case "ads-artists": {
        const artists = Array.from(new Set((catalog?.songs || []).map((s) => s.artistName).filter(Boolean))).sort();
        return artists.slice(0, 120).map((a) => ({
          label: a,
          hasChevron: true,
          action: () => pushScreen("ads-artist-songs", a, a),
        }));
      }
      case "ads-artist-songs": {
        const tracks = (catalog?.songs || []).filter((s) => s.artistName === currentNav.param);
        return tracks.map((s, idx) => ({
          label: s.name,
          action: () => {
            void sendMediaCommand("play-ipod-ad-tracks", { tracks, startIndex: idx });
            pushScreen("now-playing", t("menu_now_playing", lang));
          },
        }));
      }
      case "ads-songs": {
        const tracks = (catalog?.songs || []).slice(0, 120);
        return tracks.map((s, idx) => ({
          label: s.name,
          detail: s.artistName,
          action: () => {
            void sendMediaCommand("play-ipod-ad-tracks", { tracks, startIndex: idx });
            pushScreen("now-playing", t("menu_now_playing", lang));
          },
        }));
      }
      case "extras":
        return [
          { label: t("menu_brick", lang), hasChevron: true, action: () => pushScreen("brick", t("menu_brick", lang)) },
        ];
      case "settings":
        return [
          {
            label: t("settings_clicker", lang),
            detail: clickerOn ? t("value_on", lang) : t("value_off", lang),
            action: () => setClickerOn((v) => !v),
          },
          {
            label: t("settings_shuffle", lang),
            detail: media.shuffle ? t("value_on", lang) : t("value_off", lang),
            action: () => void sendMediaCommand("shuffle"),
          },
          {
            label: t("settings_repeat", lang),
            detail:
              media.repeat === "one"
                ? t("value_one", lang)
                : media.repeat === "all"
                  ? t("value_all", lang)
                  : t("value_off", lang),
            action: () => void sendMediaCommand("repeat"),
          },
          {
            label: t("settings_backlight", lang),
            detail: backlightOn ? t("backlight_always", lang) : t("value_off", lang),
            action: () => setBacklightOn((v) => !v),
          },
          {
            label: t("settings_about", lang),
            hasChevron: true,
            action: () => pushScreen("about", t("settings_about", lang)),
          },
        ];
      case "about":
        return [
          { label: t("about_version", lang), detail: "1.0.0", action: () => {} },
          { label: t("about_songs", lang), detail: String(catalog?.songs.length ?? queue.length), action: () => {} },
          { label: t("about_capacity", lang), detail: "20 GB", action: () => {} },
          { label: t("about_available", lang), detail: "19.8 GB", action: () => {} },
        ];
      default:
        return [];
    }
  }, [
    currentNav.screen,
    currentNav.param,
    media,
    lang,
    catalog,
    catalogLoading,
    catalogError,
    clickerOn,
    backlightOn,
    storefront,
    loadAdCatalog,
    pushScreen,
    sendMediaCommand,
  ]);

  const moveSelection = useCallback(
    (delta: number, withClick = false) => {
      if (currentNav.screen === "brick") {
        paddleDeltaRef.current += delta;
        return;
      }
      if (!items.length) return;
      if (withClick) playClickSfx(clickerOn);
      setNavStack((prev) => {
        const last = prev[prev.length - 1];
        if (!last) return prev;
        const nextIdx = Math.max(0, Math.min(items.length - 1, last.selected + delta));
        if (nextIdx === last.selected) return prev;
        return [...prev.slice(0, -1), { ...last, selected: nextIdx }];
      });
    },
    [currentNav.screen, items.length, clickerOn],
  );

  const activateCenter = useCallback(() => {
    if (currentNav.screen === "brick") {
      setBrickLaunch((n) => n + 1);
      return;
    }
    if (currentNav.screen === "now-playing") {
      void sendMediaCommand("toggle-play");
      return;
    }
    const item = items[currentNav.selected];
    if (item) {
      playClickSfx(clickerOn);
      item.action();
    }
  }, [currentNav.screen, currentNav.selected, items, clickerOn, sendMediaCommand]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        moveSelection(-1, false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveSelection(1, false);
      } else if (e.key === "Enter") {
        e.preventDefault();
        activateCenter();
      } else if (e.key === "Escape" || e.key === "Backspace") {
        e.preventDefault();
        popScreen();
      } else if (e.key === " ") {
        e.preventDefault();
        void sendMediaCommand("toggle-play");
      } else if (e.key === "ArrowLeft" && currentNav.screen !== "brick") {
        void sendMediaCommand("previous");
      } else if (e.key === "ArrowRight" && currentNav.screen !== "brick") {
        void sendMediaCommand("next");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moveSelection, activateCenter, popScreen, sendMediaCommand, currentNav.screen]);

  // Click Wheel pointer handling (one surface, 15° step + cardinal tap fallback)
  const gestureRef = useRef<ReturnType<typeof createWheelGesture> | null>(null);
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startAngle: number;
    startTime: number;
    turned: boolean;
    x: number;
    y: number;
  }>({ active: false, pointerId: -1, startAngle: 0, startTime: 0, turned: false, x: 0, y: 0 });

  const onWheelPointerDown = (e: PointerEvent) => {
    const el = wheelRef.current;
    if (!el || (e.target as HTMLElement | null)?.closest(".ipod-center-btn")) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - (rect.left + rect.width / 2);
    const y = e.clientY - (rect.top + rect.height / 2);
    const radius = Math.min(rect.width, rect.height) / 2;
    gestureRef.current = createWheelGesture({ radius, reduced: reducedMotion });
    gestureRef.current.sample(x, y, e.timeStamp);
    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startAngle: (Math.atan2(y, x) * 180) / Math.PI,
      startTime: e.timeStamp,
      turned: false,
      x,
      y,
    };
    el.setPointerCapture?.(e.pointerId);
  };

  const onWheelPointerMove = (e: PointerEvent) => {
    const ps = pointerStateRef.current;
    const el = wheelRef.current;
    if (!ps.active || e.pointerId !== ps.pointerId || !el || !gestureRef.current) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - (rect.left + rect.width / 2);
    const y = e.clientY - (rect.top + rect.height / 2);
    const angle = (Math.atan2(y, x) * 180) / Math.PI;
    if (Math.abs(wheelAngleDelta(ps.startAngle, angle)) >= WHEEL_TAP_DEG) {
      ps.turned = true;
    }
    const res = gestureRef.current.sample(x, y, e.timeStamp);
    if (res) {
      ps.turned = true;
      const mult = WHEEL_TIERS[res.tier] ?? 1;
      moveSelection(res.dir * res.steps * mult, true);
    }
  };

  const onWheelPointerUp = (e: PointerEvent) => {
    const ps = pointerStateRef.current;
    if (!ps.active || e.pointerId !== ps.pointerId) return;
    ps.active = false;
    gestureRef.current?.reset();
    if (!ps.turned && e.timeStamp - ps.startTime < WHEEL_TAP_MS) {
      const card = wheelCardinal(ps.x, ps.y);
      playClickSfx(clickerOn);
      if (card === 0) popScreen();
      else if (card === 1) void sendMediaCommand("next");
      else if (card === 2) void sendMediaCommand("toggle-play");
      else if (card === 3) void sendMediaCommand("previous");
    }
  };

  const playing = Boolean(media.playing || media.isPlaying);
  const trackTitle = media.title || media.currentTitle || t("menu_no_music", lang);
  const pos = Number(media.position) || 0;
  const dur = Number(media.duration) || 0;
  const pct = dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)) : 0;

  return (
    <main ref={stageRef} class="pocket-da" data-theme={theme}>
      <div class="ipod-scale-wrap" style={{ transform: `scale(${ipodScale})` }}>
        <section class="ipod-shell" aria-label={t("title", lang)}>
          <div class={`ipod-screen ${backlightOn ? "is-lit" : ""}`}>
            <header class="ipod-status-bar">
              <span class="ipod-status-play">{playing ? "▶" : "❚❚"}</span>
              <span class="ipod-status-title">{currentNav.title}</span>
              <span class="ipod-battery" aria-hidden="true">
                <span class="ipod-battery-cells">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <span class="ipod-battery-tip" />
              </span>
            </header>

            {currentNav.screen === "brick" ? (
              <BrickGame lang={lang} paddleDeltaRef={paddleDeltaRef} launchSignal={brickLaunch} onExit={popScreen} />
            ) : currentNav.screen === "now-playing" ? (
              <div class="ipod-now-playing">
                <div class="ipod-np-index">
                  {(media.queue?.length || 0) > 0 ? `${(media.currentIndex ?? 0) + 1} / ${media.queue?.length}` : ""}
                </div>
                <div class="ipod-np-title">{trackError ? t(trackError, lang) : trackTitle}</div>
                <div class="ipod-np-artist">{media.artist || ""}</div>
                <div class="ipod-np-album">{media.album || ""}</div>
                <div class="ipod-progress-wrap">
                  <div class="ipod-progress-bar">
                    <div class="ipod-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div class="ipod-progress-times">
                    <span>{formatSec(pos)}</span>
                    <span>{dur > 0 ? `-${formatSec(Math.max(0, dur - pos))}` : "0:00"}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div class="ipod-menu-list" role="listbox" aria-label={currentNav.title}>
                {items
                  .slice(Math.max(0, currentNav.selected - 5), Math.max(6, currentNav.selected + 1))
                  .map((item, idx) => {
                    const realIndex = Math.max(0, currentNav.selected - 5) + idx;
                    const isSelected = realIndex === currentNav.selected;
                    return (
                      <button
                        type="button"
                        key={`${currentNav.screen}-${realIndex}-${item.label}`}
                        role="option"
                        aria-selected={isSelected}
                        class={`ipod-menu-row ${isSelected ? "is-selected" : ""}`}
                        onClick={() => {
                          playClickSfx(clickerOn);
                          item.action();
                        }}
                      >
                        <span class="ipod-row-label">{item.label}</span>
                        <span class="ipod-row-right">
                          {item.detail ? <span class="ipod-row-detail">{item.detail}</span> : null}
                          {item.hasChevron ? <span class="ipod-row-chev">&gt;</span> : null}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          <div
            ref={wheelRef}
            class="ipod-wheel"
            onPointerDown={onWheelPointerDown}
            onPointerMove={onWheelPointerMove}
            onPointerUp={onWheelPointerUp}
            onPointerCancel={onWheelPointerUp}
          >
            <div class="wheel-dividers" aria-hidden="true" />
            <span class="wheel-mark wheel-top">menu</span>
            <span class="wheel-mark wheel-right">⏭</span>
            <span class="wheel-mark wheel-bottom">⏯</span>
            <span class="wheel-mark wheel-left">⏮</span>
            <div class="ipod-scroll-ring" aria-hidden="true">
              <button type="button" class="ipod-center-btn" aria-label="Select" onClick={activateCenter} />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
