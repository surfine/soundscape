# Soundscape 应用组（Soundscape + 随身听 + 3D 剪影舞台）

面向 AI System 6 的独立 Preact + TypeScript + Three.js 应用包（`app.manifest.json`，桥接协议 `1`）。

## 目录结构

- `src/soundscape-ui/` — Soundscape 主界面、四音源队列、7×7 感官色场、已存时刻，以及 Three.js 3D 剪影舞台（`Stage3D.tsx`）。
- `src/pocket-player/` — 1:1 第一代 iPod 桌面附件（`App.tsx`、转盘状态机 `wheel.ts`、`brick.tsx`）。
- `src/dancer/` — 纯确定性 2D 剪影 Clio 舞姿与画布渲染器（`poses.ts`、`renderer.ts`）。

## 重建本地 iPod 广告歌单数据

172 区的瘦身数据 `public/ipod-ads/*.json` 不提交到 Git 仓库。如需从本地镜像重建，运行：

```sh
IPOD_MIRROR_DIR="/Volumes/TiPlus 7100/pocket-player-studio/mirror/includes/ipod/data" node scripts/slim-ipod-ads.mjs
```

## 开发与 Pin 进 AI System 6

```sh
npm install
npm run check
# 在 AI System 6 根目录执行：
npm run apps:pin -- soundscape --from-dir /Users/aaron/soundscape/dist
```
