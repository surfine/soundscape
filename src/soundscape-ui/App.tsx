import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { detectLang, type Lang } from "../pocket-player/i18n.ts";
import { Icon } from "./icons.tsx";
import { type BeatTelemetry, Stage3D } from "./Stage3D.tsx";

interface QueueTrack {
  id: string;
  title: string;
  current?: boolean;
}

interface SavedMoment {
  id: string;
  name: string;
  sentence: string;
  source: string;
  createdAt: string;
  count: number;
  /** The moment's source is gone (a local file after reload, a download without its ref). */
  unavailable?: boolean;
}

interface SoundscapeStyle {
  preset: string;
  x: number;
  y: number;
  intensity: number;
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
  artwork?: string;
  currentIndex?: number;
  position?: number;
  duration?: number;
  volume?: number;
  muted?: boolean;
  shuffle?: boolean;
  repeat?: string;
  color?: string;
  style?: SoundscapeStyle;
  /** The desk player's last message to the writer. */
  status?: string;
  gamdlBusy?: boolean;
  styleLabel?: string;
  systemConnected?: boolean;
  canSaveMoment?: boolean;
  /** The player has something to play (a queue, or Music connected). */
  hasQueue?: boolean;
  selectedSavedId?: string;
  requestedTab?: string;
  requestedTabSeq?: number;
  queue?: QueueTrack[];
  saved?: SavedMoment[];
}

interface AppearancePayload {
  id?: string;
  theme?: string;
  oneBit?: boolean;
}

interface BridgeClient {
  standalone: boolean;
  welcome: { language?: string; appearance?: AppearancePayload };
  call: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  on: (event: string, fn: (data: unknown) => void) => () => void;
  ready: () => boolean;
  enableSnapshots?: (opts: { producer?: "canvas" | "dom"; target?: Element | null }) => void;
}

// The desk player's own presets (window.ts STYLE_PRESETS): an id it does not
// know would move nothing.
const PRESETS = [
  { id: "standard", en: "Standard", zh: "标准" },
  { id: "coldMist", en: "Cold Mist", zh: "冷雾" },
  { id: "warmWood", en: "Warm Wood", zh: "暖木" },
  { id: "nightSail", en: "Night Sail", zh: "夜航" },
  { id: "sunlight", en: "Sunlight", zh: "日光" },
  { id: "pulse", en: "Pulse", zh: "脉冲" },
] as const;

const COPY: Record<string, { en: string; zh: string }> = {
  ready: { en: "Ready to listen.", zh: "准备就绪。" },
  no_source: { en: "No source", zh: "未连接音源" },
  source_system: { en: "Music on This Mac", zh: "Mac 上的「音乐」" },
  source_local: { en: "Local Audio", zh: "本地音频" },
  source_gamdl: { en: "Apple Music", zh: "Apple Music" },
  source_ipod_ads: { en: "iPod Ad Playlist", zh: "iPod 广告歌单" },
  up_next: { en: "Up Next", zh: "接下来" },
  stage: { en: "Stage", zh: "舞台" },
  style: { en: "Style", zh: "风格" },
  saved: { en: "Saved", zh: "已存此刻" },
  connect_mac: { en: "Use Music on This Mac", zh: "连接 Mac 上的「音乐」" },
  open_music: { en: "Open Music", zh: "打开「音乐」" },
  choose_local: { en: "Choose Music", zh: "选择本地音乐" },
  ipod_ads: { en: "iPod Ad Playlist", zh: "iPod 广告歌单" },
  gamdl_placeholder: { en: "https://music.apple.com/...", zh: "https://music.apple.com/..." },
  gamdl_fetch: { en: "Fetch", zh: "获取" },
  clear_queue: { en: "Clear Queue", zh: "清空队列" },
  save_moment: { en: "Save This Moment", zh: "保存此刻" },
  reset: { en: "Reset", zh: "重置" },
  restore: { en: "Restore", zh: "恢复" },
  delete: { en: "Delete", zh: "删除" },
  empty_queue: { en: "Choose a source above to start listening.", zh: "从上方选择音源开始聆听。" },
  empty_saved: { en: "Your saved listening moments will appear here.", zh: "保存过的聆听时刻会出现在这里。" },
  // Icon-only keys name themselves: desk Balloon Help does not reach into a frame.
  shuffle: { en: "Shuffle", zh: "随机播放" },
  previous_track: { en: "Previous Track", zh: "上一首" },
  play: { en: "Play", zh: "播放" },
  pause: { en: "Pause", zh: "暂停" },
  next_track: { en: "Next Track", zh: "下一首" },
  repeat_off: { en: "Repeat off", zh: "不重复" },
  repeat_all: { en: "Repeat all", zh: "全部重复" },
  repeat_one: { en: "Repeat one", zh: "单曲重复" },
  mute: { en: "Mute", zh: "静音" },
  unmute: { en: "Unmute", zh: "取消静音" },
  position: { en: "Position", zh: "播放位置" },
  volume: { en: "Volume", zh: "音量" },
  remove: { en: "Remove", zh: "移除" },
  field: { en: "Sensory Color Field", zh: "感官色场" },
  tension: { en: "Tension", zh: "张力" },
  calm: { en: "Calm", zh: "平静" },
  cold: { en: "Cold", zh: "冷" },
  warm: { en: "Warm", zh: "暖" },
  enter_scene: { en: "Enter Scene", zh: "入景" },
  // A grey key says why it is grey.
  empty_queue_reason: { en: "Choose music to begin.", zh: "选择音乐就能开始。" },
  save_disabled: { en: "Play a track first, then save this moment.", zh: "先播放一首歌，再保存此刻。" },
  rename: { en: "Rename", zh: "改名" },
  rename_done: { en: "Done", zh: "完成" },
  moment_name: { en: "Moment name", zh: "时刻名称" },
  unavailable: { en: "Its music is not here any more.", zh: "这一刻的音乐已经不在这里了。" },
  recover_system: { en: "Find It in Music", zh: "在「音乐」里找回" },
  recover_local: { en: "Choose the Files Again", zh: "重新选择文件" },
  recover_gamdl: { en: "Fetch the Link Again", zh: "重新获取链接" },
  recover_ipod_ads: { en: "Load the iPod Ad Playlist", zh: "重新载入 iPod 广告歌单" },
};

function recoverKey(source: string): string {
  if (source === "system") return "recover_system";
  if (source === "gamdl") return "recover_gamdl";
  if (source === "ipod-ads") return "recover_ipod_ads";
  return "recover_local";
}

function label(key: string, lang: Lang): string {
  const row = COPY[key];
  if (!row) return key;
  return lang === "zh" ? row.zh : row.en;
}

// Enter Scene: how far the field's colour reaches, one surface per quarter of
// the control (the desk player's reachAt): the deck from 25, the drawer from
// 50, the window from 75.
function reachAt(intensity: number, from: number): string {
  return Math.min(1, Math.max(0, (intensity - from) / 25)).toFixed(3);
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

export function SoundscapeApp() {
  const isFrameless =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("frameless") === "1";
  const [lang, setLang] = useState<Lang>("en");
  const [theme, setTheme] = useState<string>("system-6");
  const [oneBit, setOneBit] = useState<boolean>(true);
  const [media, setMedia] = useState<MediaSnapshot>({ available: false, queue: [], saved: [] });
  const [tab, setTab] = useState<"queue" | "stage" | "style" | "saved">("queue");
  const [gamdlUrl, setGamdlUrl] = useState<string>("");
  const [busyText, setBusyText] = useState<string>("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const bridgeRef = useRefState<BridgeClient | null>(null);

  const sendCommand = useCallback(
    async (action: string, params: Record<string, unknown> = {}) => {
      const bridge = bridgeRef.current;
      if (!bridge || bridge.standalone) return false;
      try {
        const res = (await bridge.call("media.command", { action, ...params })) as {
          ok?: boolean;
          snapshot?: MediaSnapshot;
        } | null;
        if (res?.snapshot) setMedia(res.snapshot);
        return res?.ok !== false;
      } catch {
        return false;
      }
    },
    [bridgeRef],
  );

  const latestBeatRef = useRef<BeatTelemetry | null>(null);

  useEffect(() => {
    let disposed = false;
    let unsubMedia: (() => void) | null = null;
    let unsubLang: (() => void) | null = null;
    let unsubApp: (() => void) | null = null;

    async function init() {
      const w = window as unknown as {
        AIS6Bridge?: {
          connect: (opts: { appId: string; window: string; version: string }) => Promise<BridgeClient>;
        };
      };
      if (isFrameless) {
        const applySync = (
          msg: {
            type?: string;
            media?: MediaSnapshot;
            beat?: BeatTelemetry;
            theme?: string;
            oneBit?: boolean;
            lang?: string;
          } | null,
        ) => {
          if (msg?.type !== "ais6-frameless-sync") return;
          if (msg.media) setMedia(msg.media);
          if (msg.beat) latestBeatRef.current = msg.beat;
          if (msg.theme) {
            setTheme(msg.theme);
            document.documentElement.dataset.theme = msg.theme;
          }
          if (typeof msg.oneBit === "boolean") setOneBit(msg.oneBit);
          if (msg.lang) setLang(detectLang(msg.lang));
        };
        const onMessage = (e: MessageEvent) => applySync(e.data as Parameters<typeof applySync>[0]);
        window.addEventListener("message", onMessage);
        window.parent?.postMessage({ type: "ais6-frameless-ready" }, "*");
        return () => {
          disposed = true;
          window.removeEventListener("message", onMessage);
        };
      }
      if (!w.AIS6Bridge) return;
      try {
        const bridge = await w.AIS6Bridge.connect({
          appId: "soundscape",
          window: "soundscape",
          version: "1.3.0",
        });
        if (disposed) return;
        bridgeRef.current = bridge;
        const applyAppearance = (app?: AppearancePayload | null) => {
          const id = String(app?.id || app?.theme || "system-6");
          const isMono = typeof app?.oneBit === "boolean" ? app.oneBit : id === "system-6" || id === "classic";
          setTheme(id);
          setOneBit(isMono);
          document.documentElement.dataset.theme = id;
        };
        setLang(detectLang(bridge.welcome.language));
        applyAppearance(bridge.welcome.appearance);
        unsubLang = bridge.on("language.changed", (d) => {
          const l = (d as { language?: string } | null)?.language;
          if (l) setLang(detectLang(l));
        });
        unsubApp = bridge.on("appearance.changed", (d) => {
          applyAppearance(d as AppearancePayload | null);
        });
        unsubMedia = bridge.on("media.changed", (d) => {
          if (d && typeof d === "object") setMedia(d as MediaSnapshot);
        });
        bridge.ready();
        bridge.enableSnapshots?.({ producer: "canvas" });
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
  }, [bridgeRef]);

  const lastTabSeqRef = useRef<number>(0);
  useEffect(() => {
    const seq = Number(media.requestedTabSeq) || 0;
    if (seq > lastTabSeqRef.current && media.requestedTab === "stage") {
      lastTabSeqRef.current = seq;
      setTab("stage");
    }
  }, [media.requestedTab, media.requestedTabSeq]);

  const playing = Boolean(media.playing || media.isPlaying);
  useEffect(() => {
    if (!playing) return;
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
  }, [playing, bridgeRef]);

  const loadIpodAds = useCallback(async () => {
    const sf = lang === "zh" ? "cn" : "us";
    setBusyText(lang === "zh" ? "正在载入 iPod 广告歌单..." : "Loading iPod Ad Playlist...");
    try {
      const res = await fetch(`./ipod-ads/${sf}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { songs?: Array<Record<string, unknown>> };
      const tracks = Array.isArray(data.songs) ? data.songs.slice(0, 120) : [];
      if (tracks.length) {
        await sendCommand("play-ipod-ad-tracks", { tracks, startIndex: 0 });
      }
    } finally {
      setBusyText("");
    }
  }, [lang, sendCommand]);

  const pollBeat = useCallback(async (): Promise<BeatTelemetry | null> => {
    if (isFrameless) return latestBeatRef.current;
    const bridge = bridgeRef.current;
    if (!bridge || bridge.standalone) return null;
    try {
      const res = await bridge.call("media.beat");
      return (res as BeatTelemetry | null) || null;
    } catch {
      return null;
    }
  }, [bridgeRef]);

  const pos = Number(media.position) || 0;
  const dur = Number(media.duration) || 0;
  const pct = dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)) : 0;
  const volLevel = media.muted ? 0 : Math.round(((Number(media.volume) || 0) / 100) * 7);
  const muted = Boolean(media.muted) || volLevel === 0;
  // Older players do not send hasQueue: keep the keys live for them.
  const idle = media.hasQueue === false;
  const sceneIntensity = Number(media.style?.intensity) || 0;
  const sceneLevel = Math.round((sceneIntensity / 100) * 7);
  const repeatKey = media.repeat === "one" ? "repeat_one" : media.repeat === "all" ? "repeat_all" : "repeat_off";
  const queue = media.queue || [];
  const saved = media.saved || [];
  const sourceText =
    media.source === "system"
      ? label("source_system", lang)
      : media.source === "local"
        ? label("source_local", lang)
        : media.source === "gamdl"
          ? label("source_gamdl", lang)
          : media.source === "ipod-ads"
            ? label("source_ipod_ads", lang)
            : label("no_source", lang);

  if (isFrameless) {
    return (
      <div
        class="ss-app is-frameless"
        data-theme={theme}
        style={{ "--ss-tint": media.color || "rgb(172 170 162)" } as Record<string, string>}
      >
        <Stage3D
          lang={lang}
          playing={playing}
          fieldColor={media.color || "rgb(172 170 162)"}
          monochrome={oneBit}
          trackTitle={media.title || media.currentTitle || label("no_source", lang)}
          trackArtist={[media.artist, media.album].filter(Boolean).join(" — ")}
          frameless
          onPollBeat={pollBeat}
          onOpenPocketPlayer={() => {}}
          onSummonDancer={() => {}}
        />
      </div>
    );
  }

  return (
    <div
      class="ss-shell"
      data-theme={theme}
      style={
        {
          "--ss-tint": media.color || "rgb(172 170 162)",
          "--ss-reach-deck": reachAt(sceneIntensity, 25),
          "--ss-reach-drawer": reachAt(sceneIntensity, 50),
          "--ss-reach-frame": reachAt(sceneIntensity, 75),
        } as Record<string, string>
      }
    >
      <header class="ss-status">
        <span role="status">{busyText || media.status || label("ready", lang)}</span>
        <span class="ss-source-pill">{sourceText}</span>
      </header>

      <section class="ss-player">
        <div class="ss-track-row">
          <div class="ss-swatch" style={{ background: media.color || "rgb(172 170 162)" }} />
          <div class="ss-meta">
            <div class="ss-title">{media.title || media.currentTitle || label("no_source", lang)}</div>
            <div class="ss-artist">{[media.artist, media.album].filter(Boolean).join(" — ") || "Soundscape"}</div>
          </div>
          <span class="ss-time">
            {formatSec(pos)} / {formatSec(dur)}
          </span>
        </div>

        <div
          class="ss-progress"
          role="slider"
          aria-label={label("position", lang)}
          aria-valuemin={0}
          aria-valuemax={Math.round(dur)}
          aria-valuenow={Math.round(pos)}
          tabIndex={0}
          onClick={(e: MouseEvent) => {
            if (!dur) return;
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            void sendCommand("seek", { position: ratio * dur });
          }}
          onKeyDown={(e: KeyboardEvent) => {
            if (!dur) return;
            if (e.key === "ArrowLeft") void sendCommand("seek", { position: Math.max(0, pos - 5) });
            else if (e.key === "ArrowRight") void sendCommand("seek", { position: Math.min(dur, pos + 5) });
          }}
        >
          <div class="ss-progress-fill" style={{ width: `${pct}%` }} />
        </div>

        <div class="ss-controls">
          <div class="ss-transport">
            <button
              type="button"
              class={`ss-btn ${media.shuffle ? "is-active" : ""}`}
              aria-label={label("shuffle", lang)}
              aria-pressed={Boolean(media.shuffle)}
              title={label("shuffle", lang)}
              onClick={() => void sendCommand("shuffle")}
            >
              <Icon id="shuffleTracks" />
            </button>
            <button
              type="button"
              class="ss-btn"
              aria-label={label("previous_track", lang)}
              title={idle ? label("empty_queue_reason", lang) : label("previous_track", lang)}
              disabled={idle}
              aria-describedby={idle ? "ss-transport-reason" : undefined}
              onClick={() => void sendCommand("previous")}
            >
              <Icon id="previousTrack" />
            </button>
            <button
              type="button"
              class="ss-btn ss-play"
              aria-label={label(playing ? "pause" : "play", lang)}
              title={idle ? label("empty_queue_reason", lang) : label(playing ? "pause" : "play", lang)}
              disabled={idle}
              aria-describedby={idle ? "ss-transport-reason" : undefined}
              onClick={() => void sendCommand("toggle-play")}
            >
              <Icon id={playing ? "pause" : "play"} />
            </button>
            <button
              type="button"
              class="ss-btn"
              aria-label={label("next_track", lang)}
              title={idle ? label("empty_queue_reason", lang) : label("next_track", lang)}
              disabled={idle}
              aria-describedby={idle ? "ss-transport-reason" : undefined}
              onClick={() => void sendCommand("next")}
            >
              <Icon id="nextTrack" />
            </button>
            <button
              type="button"
              class={`ss-btn ${media.repeat && media.repeat !== "off" ? "is-active" : ""}`}
              aria-label={label(repeatKey, lang)}
              aria-pressed={repeatKey !== "repeat_off"}
              title={label(repeatKey, lang)}
              onClick={() => void sendCommand("repeat")}
            >
              <Icon id="repeatTracks" />
              {media.repeat === "one" ? (
                <span class="ss-badge" aria-hidden="true">
                  1
                </span>
              ) : null}
            </button>
          </div>

          {idle ? (
            <span id="ss-transport-reason" class="ss-hint">
              {label("empty_queue_reason", lang)}
            </span>
          ) : null}
          <div class="ss-volume">
            <button
              type="button"
              class="ss-btn"
              aria-label={label(muted ? "unmute" : "mute", lang)}
              aria-pressed={muted}
              title={label(muted ? "unmute" : "mute", lang)}
              onClick={() => void sendCommand("toggle-mute")}
            >
              <Icon id={muted ? "speakerMuted" : "speaker"} />
            </button>
            <div class="ss-vol-segs">
              {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-label={`${label("volume", lang)} ${lvl}`}
                  aria-pressed={volLevel >= lvl}
                  class={`ss-seg ${volLevel >= lvl ? "is-on" : ""}`}
                  onClick={() => void sendCommand("set-volume", { level: lvl })}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            class="ss-btn ss-primary"
            disabled={!media.canSaveMoment}
            title={media.canSaveMoment ? undefined : label("save_disabled", lang)}
            aria-describedby={media.canSaveMoment ? undefined : "ss-save-reason"}
            onClick={() => void sendCommand("save-moment")}
          >
            {label("save_moment", lang)}
          </button>
          {media.canSaveMoment ? null : (
            <span id="ss-save-reason" class="ss-hint">
              {label("save_disabled", lang)}
            </span>
          )}
        </div>
      </section>

      <div class="ss-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "queue"}
          class={tab === "queue" ? "is-active" : ""}
          onClick={() => setTab("queue")}
        >
          {label("up_next", lang)} ({queue.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "stage"}
          class={tab === "stage" ? "is-active" : ""}
          onClick={() => setTab("stage")}
        >
          {label("stage", lang)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "style"}
          class={tab === "style" ? "is-active" : ""}
          onClick={() => setTab("style")}
        >
          {label("style", lang)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "saved"}
          class={tab === "saved" ? "is-active" : ""}
          onClick={() => setTab("saved")}
        >
          {label("saved", lang)} ({saved.length})
        </button>
      </div>

      <section class="ss-panel">
        {tab === "queue" ? (
          <div class="ss-queue-view">
            <div class="ss-sources">
              <button type="button" class="ss-btn" onClick={() => void sendCommand("connect-system")}>
                {label("connect_mac", lang)}
              </button>
              <button type="button" class="ss-btn" onClick={() => void sendCommand("open-music-app")}>
                {label("open_music", lang)}
              </button>
              <button type="button" class="ss-btn" onClick={() => void sendCommand("choose-local")}>
                {label("choose_local", lang)}
              </button>
              <button type="button" class="ss-btn" onClick={() => void loadIpodAds()}>
                {label("ipod_ads", lang)}
              </button>
            </div>

            <form
              class="ss-gamdl-form"
              onSubmit={(e: Event) => {
                e.preventDefault();
                if (!gamdlUrl.trim() || media.gamdlBusy) return;
                void sendCommand("gamdl-download", { url: gamdlUrl.trim() });
                setGamdlUrl("");
              }}
            >
              <input
                type="url"
                value={gamdlUrl}
                placeholder={label("gamdl_placeholder", lang)}
                onInput={(e: Event) => setGamdlUrl((e.currentTarget as HTMLInputElement).value)}
              />
              <button type="submit" class="ss-btn" disabled={Boolean(media.gamdlBusy)}>
                {label("gamdl_fetch", lang)}
              </button>
              {queue.length > 0 ? (
                <button type="button" class="ss-btn" onClick={() => void sendCommand("clear-queue")}>
                  {label("clear_queue", lang)}
                </button>
              ) : null}
            </form>

            <div class="ss-list">
              {queue.length === 0 ? (
                <p class="ss-empty">{label("empty_queue", lang)}</p>
              ) : (
                queue.map((item, idx) => (
                  <div key={`${item.id}-${idx}`} class={`ss-row ${item.current ? "is-current" : ""}`}>
                    <button
                      type="button"
                      class="ss-row-play"
                      onClick={() => void sendCommand("play-index", { index: idx })}
                    >
                      <span class="ss-idx">{String(idx + 1).padStart(2, "0")}</span>
                      <span class="ss-row-title">{item.title}</span>
                    </button>
                    {media.source === "system" ? null : (
                      <button
                        type="button"
                        class="ss-row-del"
                        aria-label={label("remove", lang)}
                        title={label("remove", lang)}
                        onClick={() => void sendCommand("remove-queue-item", { index: idx })}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : tab === "stage" ? (
          <Stage3D
            lang={lang}
            playing={playing}
            fieldColor={media.color || "rgb(172 170 162)"}
            monochrome={oneBit}
            trackTitle={media.title || media.currentTitle || label("no_source", lang)}
            trackArtist={[media.artist, media.album].filter(Boolean).join(" — ")}
            onPollBeat={pollBeat}
            onOpenPocketPlayer={() => {
              const bridge = bridgeRef.current;
              if (bridge && !bridge.standalone) {
                void bridge.call("window.open", { window: "pocketPlayer" }).catch(() => {
                  void sendCommand("open-pocket-player");
                });
              }
            }}
            onSummonDancer={() => void sendCommand("summon-dancer")}
            onToggleFrameless={() => void sendCommand("toggle-floating-stage")}
          />
        ) : tab === "style" ? (
          <div class="ss-style-view">
            <div class="ss-presets">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  class={`ss-btn ${media.style?.preset === p.id ? "is-active" : ""}`}
                  onClick={() => void sendCommand("set-style", { preset: p.id })}
                >
                  {lang === "zh" ? p.zh : p.en}
                </button>
              ))}
              <button type="button" class="ss-btn" onClick={() => void sendCommand("reset-style")}>
                {label("reset", lang)}
              </button>
            </div>
            <div class="ss-axes">
              <span class="ss-axis ss-axis-top" aria-hidden="true">
                {label("tension", lang)}
              </span>
              <span class="ss-axis ss-axis-left" aria-hidden="true">
                {label("cold", lang)}
              </span>
              <div
                class="ss-field"
                role="slider"
                aria-label={label("field", lang)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(media.style?.x ?? 50)}
                tabIndex={0}
                onClick={(e: MouseEvent) => {
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
                  const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)));
                  void sendCommand("set-style", { x, y });
                }}
                onKeyDown={(e: KeyboardEvent) => {
                  const curX = media.style?.x ?? 50;
                  const curY = media.style?.y ?? 50;
                  if (e.key === "ArrowLeft") void sendCommand("set-style", { x: Math.max(0, curX - 10), y: curY });
                  else if (e.key === "ArrowRight")
                    void sendCommand("set-style", { x: Math.min(100, curX + 10), y: curY });
                  else if (e.key === "ArrowUp") void sendCommand("set-style", { x: curX, y: Math.max(0, curY - 10) });
                  else if (e.key === "ArrowDown")
                    void sendCommand("set-style", { x: curX, y: Math.min(100, curY + 10) });
                }}
              >
                <div
                  class="ss-field-cursor"
                  style={{
                    left: `${media.style?.x ?? 50}%`,
                    top: `${media.style?.y ?? 50}%`,
                  }}
                />
              </div>
              <span class="ss-axis ss-axis-right" aria-hidden="true">
                {label("warm", lang)}
              </span>
              <span class="ss-axis ss-axis-bottom" aria-hidden="true">
                {label("calm", lang)}
              </span>
            </div>
            <div class="ss-volume ss-intensity">
              <span class="ss-control-label">{label("enter_scene", lang)}</span>
              <div class="ss-vol-segs">
                {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    aria-label={`${label("enter_scene", lang)} ${lvl}`}
                    aria-pressed={sceneLevel >= lvl}
                    class={`ss-seg ${sceneLevel >= lvl ? "is-on" : ""}`}
                    onClick={() => void sendCommand("set-style", { intensity: Math.round((lvl / 7) * 100) })}
                  />
                ))}
              </div>
            </div>
            <div class="ss-style-label">{media.styleLabel || ""}</div>
          </div>
        ) : (
          <div class="ss-list">
            {saved.length === 0 ? (
              <div class="ss-empty">
                <p>{label("empty_saved", lang)}</p>
                {/* The one next step: music to save a moment of. */}
                <button
                  type="button"
                  class="ss-btn"
                  onClick={() => {
                    setTab("queue");
                    void sendCommand("choose-local");
                  }}
                >
                  {label("choose_local", lang)}
                </button>
              </div>
            ) : (
              saved.map((m) => (
                <div key={m.id} class={`ss-row ${m.unavailable ? "is-unavailable" : ""}`}>
                  {renaming?.id === m.id ? (
                    <form
                      class="ss-rename"
                      onSubmit={(e: Event) => {
                        e.preventDefault();
                        const name = renaming.name.trim();
                        setRenaming(null);
                        if (name) void sendCommand("rename-moment", { id: m.id, name });
                      }}
                    >
                      <input
                        type="text"
                        aria-label={label("moment_name", lang)}
                        value={renaming.name}
                        onInput={(e: Event) =>
                          setRenaming({ id: m.id, name: (e.currentTarget as HTMLInputElement).value })
                        }
                      />
                      <button type="submit" class="ss-btn">
                        {label("rename_done", lang)}
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      class="ss-row-play"
                      onClick={() => void sendCommand("restore-moment", { id: m.id })}
                    >
                      <span class="ss-row-title">{m.name}</span>
                      <span class="ss-row-sub">{m.unavailable ? label("unavailable", lang) : m.count}</span>
                    </button>
                  )}
                  {m.unavailable ? (
                    <button
                      type="button"
                      class="ss-btn"
                      onClick={() => void sendCommand("recover-moment", { id: m.id })}
                    >
                      {label(recoverKey(m.source), lang)}
                    </button>
                  ) : null}
                  <button type="button" class="ss-row-del" onClick={() => setRenaming({ id: m.id, name: m.name })}>
                    {label("rename", lang)}
                  </button>
                  <button
                    type="button"
                    class="ss-row-del"
                    onClick={() => void sendCommand("delete-moment", { id: m.id })}
                  >
                    {label("delete", lang)}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function useRefState<T>(initial: T): { current: T } {
  const [box] = useState(() => ({ current: initial }));
  return box;
}
