# Soundscape Suite (Soundscape + Pocket Player + 3D Silhouette Stage)

Standalone Preact + TypeScript + Three.js package for AI System 6 (`app.manifest.json`, bridge protocol `1`).

## Contents

- `src/soundscape-ui/` — Soundscape player, 4-source queue, 7×7 sensory color field, saved moments, and Three.js 3D Silhouette Stage (`Stage3D.tsx`).
- `src/pocket-player/` — 1:1 1st-gen iPod Desk Accessory (`App.tsx`, click-wheel state machine `wheel.ts`, `brick.tsx`).
- `src/dancer/` — Deterministic 2D silhouette Clio pose & canvas renderer (`poses.ts`, `renderer.ts`).

## Rebuild Local iPod Ad Catalog

The 172-region slimmed `public/ipod-ads/*.json` catalog is excluded from Git. To rebuild it from a local mirror:

```sh
IPOD_MIRROR_DIR="/Volumes/TiPlus 7100/pocket-player-studio/mirror/includes/ipod/data" node scripts/slim-ipod-ads.mjs
```

## Development & Pinning into AI System 6

```sh
npm install
npm run check
# From AI System 6 root:
npm run apps:pin -- soundscape --from-dir /Users/aaron/soundscape/dist
```
