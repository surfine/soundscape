# Soundscape

[English](README.md)

AI System 6 的音乐引擎、第一代随身听桌面附件与 3D 剪影舞台应用组。Soundscape 负责唯一曲库、7×7 感官色场与 `AnalyserNode` 节拍时钟；随身听以 1:1 第一代滚轮形态控制同一套播放状态；剪影舞者则同步舞动在 3D 舞台与桌面上。

在 AI System 6 桌面里实际运行时截取，左为 Classic，右为 Aqua。

<p><img src="screenshots/soundscape-classic.png" width="49%" alt="Soundscape · Classic"> <img src="screenshots/soundscape-aqua.png" width="49%" alt="Soundscape · Aqua"></p>

- **四音源播放**：本机「音乐」App、本地音频文件、Apple Music 链接，以及 172 区 iPod 广告歌单。
- **随身听 DA**：1:1 第一代 iPod 外观、按角度步进的点击轮盘状态机（`wheel.ts`）、单色 LCD 菜单、正在播放、设置与 Brick 小游戏（`brick.tsx`）。
- **3D 剪影舞台**：基于 Three.js 的哑光墨黑低多边形 Clio（`Stage3D.tsx`），手持纯白 iPod 与随拍摆动的耳机线，带真实地面投影、节拍切镜与平滑 / 16 位 / 8 位三档滤镜，并支持无边框悬浮模式（`?frameless=1`）。
- **共享舞者引擎**：确定性 2D 舞姿编排（`src/dancer/`），构建时导出 `dist/dancer-engine.js` 供宿主桌面舞者共用。

本应用既可直接在浏览器独立运行，也可作为抽出式应用组嵌入 AI System 6 桌面，并通过 `public/ais6-bridge.js` 与 `public/kit.css` 与宿主通信。

## 运行

```sh
npm install
npm run dev
```

打开 Vite 打印的本地地址即可预览。`npm run build` 将产物输出至 `dist/`；`npm run preview` 用于预览构建结果。

## 检查

```sh
npm run check      # 类型检查、lint、单元测试、构建
```

## iPod 广告歌单目录

`public/ipod-ads/` 放着 172 区的歌单，每区一个 JSON 文件，内容是 Apple 公开目录里的歌名、艺人、专辑、长度和 30 秒试听地址。仓库里没有音频；播放时试听直接从 Apple 串流。

从本地镜像重新生成这些文件：

```sh
IPOD_MIRROR_DIR=/path/to/ipod/data node scripts/slim-ipod-ads.mjs
```

## 目录

| 目录 | 内容 |
| --- | --- |
| `src/soundscape-ui/` | Soundscape 主窗口、播放队列、7×7 色场、已存时刻与 Three.js `Stage3D.tsx` |
| `src/pocket-player/` | 第一代 iPod 桌面附件（`App.tsx`、`wheel.ts`、`brick.tsx`、`i18n.ts`） |
| `src/dancer/` | 确定性舞姿引擎（`poses.ts`）、HiDPI 绘制器（`renderer.ts`）与 `engine.ts` 入口 |
| `public/` | `app.manifest.json`、`ais6-bridge.js` 与 `kit.css` |
| `scripts/` | 用于生成本地试听目录的 `slim-ipod-ads.mjs` |

## 宿主提供什么

在 AI System 6 桌面中，应用在 `public/app.manifest.json` 声明以下五项能力：

- `state`：持久化偏好与界面状态；
- `appearance`：`--kit-*` 外观令牌、浅色/深色模式、1-bit 标记与减动效开关；
- `media`：实时播放快照、`AnalyserNode` 节拍遥测与播控指令；
- `snapshot`：基于画布的窗口预览图，供桌面缩略预览与最小化动画使用；
- `windows`：唤起同组兄弟窗口（`pocketPlayer` ↔ `soundscape`）。

## 许可

代码采用 MIT。iPod 广告歌单里的歌名、艺人与专辑名称和试听音频归 Apple 及版权方所有。
