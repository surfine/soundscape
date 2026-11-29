export type Lang = "en" | "zh";

const STRINGS: Record<string, { en: string; zh: string }> = {
  title: { en: "Pocket Player", zh: "随身听" },
  menu_music: { en: "Music", zh: "音乐" },
  menu_playlists: { en: "Playlists", zh: "播放列表" },
  menu_songs: { en: "Songs", zh: "歌曲" },
  menu_all_songs: { en: "All Songs", zh: "所有歌曲" },
  menu_artists: { en: "Artists", zh: "艺人" },
  menu_soundscape_queue: { en: "Soundscape Queue", zh: "Soundscape 队列" },
  menu_ipod_ads: { en: "iPod Ad Playlist", zh: "iPod 广告歌单" },
  menu_extras: { en: "Extras", zh: "附加功能" },
  menu_brick: { en: "Brick", zh: "Brick" },
  menu_settings: { en: "Settings", zh: "设置" },
  menu_now_playing: { en: "Now Playing", zh: "正在播放" },
  menu_stage: { en: "Silhouette Stage", zh: "剪影舞台" },
  menu_summon_dancer: { en: "Summon Dancer", zh: "归位桌宠" },
  menu_no_music: { en: "No Music", zh: "无音乐" },
  settings_clicker: { en: "Clicker", zh: "点按声" },
  settings_shuffle: { en: "Shuffle", zh: "随机播放" },
  settings_repeat: { en: "Repeat", zh: "重复播放" },
  settings_backlight: { en: "Backlight Timer", zh: "背光计时器" },
  settings_about: { en: "About", zh: "关于" },
  value_on: { en: "On", zh: "开" },
  value_off: { en: "Off", zh: "关" },
  value_one: { en: "One", zh: "单曲" },
  value_all: { en: "All", zh: "全部" },
  backlight_always: { en: "Always On", zh: "始终打开" },
  backlight_5s: { en: "5 Seconds", zh: "5 秒" },
  about_version: { en: "Version", zh: "版本" },
  about_songs: { en: "Songs", zh: "歌曲" },
  about_capacity: { en: "Capacity", zh: "容量" },
  about_available: { en: "Available", zh: "可用" },
  status_loading: { en: "Loading...", zh: "正在加载..." },
  status_unavailable: { en: "Track unavailable", zh: "曲目不可用" },
  status_not_connected: { en: "Not connected", zh: "没有接入互联网" },
  wheel_menu: { en: "MENU", zh: "菜单" },
  game_launch: { en: "Press Center to Launch", zh: "按下中央键发射球" },
  game_over: { en: "Game Over", zh: "游戏结束" },
  stage_pause_motion: { en: "Pause Stage", zh: "暂停舞台" },
  stage_resume_motion: { en: "Resume Stage", zh: "恢复舞台" },
};

export function detectLang(raw?: string): Lang {
  return String(raw || "")
    .toLowerCase()
    .startsWith("zh")
    ? "zh"
    : "en";
}

export function t(key: string, lang: Lang): string {
  const entry = STRINGS[key];
  if (!entry) return key;
  return lang === "zh" ? entry.zh : entry.en;
}
