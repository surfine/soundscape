# Soundscape

[中文](README.zh-CN.md)

The music engine, 1st-generation Pocket Player Desk Accessory, and 3D Silhouette Stage for AI System 6. Soundscape owns the queue, the 7×7 sensory color field, and the `AnalyserNode` beat clock; Pocket Player controls the same library through a 1:1 1st-generation click-wheel shell, and the silhouette dancer moves across both the 3D stage and the desktop.

Captured running inside the AI System 6 desk: Classic on the left, Aqua on the right.

<p><img src="screenshots/soundscape-classic.png" width="49%" alt="Soundscape · Classic"> <img src="screenshots/soundscape-aqua.png" width="49%" alt="Soundscape · Aqua"></p>

- **Four sources**: Music on This Mac, local audio files, Apple Music links, and the 172-region iPod Ad Playlist.
- **Pocket Player DA**: 1:1 1st-generation iPod appearance with a degree-accurate click wheel (`wheel.ts`), monochrome LCD menus, Now Playing, Settings, and Brick (`brick.tsx`).
- **3D Silhouette Stage**: Matte-obsidian low-poly Clio in Three.js (`Stage3D.tsx`) holding a white iPod with a trailing cord, grounded shadows, beat-driven camera cuts, and Smooth / 16-bit / 8-bit filters. Also supports a frameless floating mode (`?frameless=1`).
- **Shared dancer engine**: Deterministic 2D pose choreography (`src/dancer/`) compiled to `dist/dancer-engine.js` for the host desktop pet.

It runs standalone in the browser and as an extracted app group inside AI System 6, communicating with the desk through `public/ais6-bridge.js` and `public/kit.css`.

## Run

```sh
npm install
npm run dev
```

Open the URL printed by Vite. `npm run build` outputs the bundle to `dist/`; `npm run preview` serves that build.

## Check

```sh
npm run check      # typecheck, lint, unit tests, build
```

## iPod Ad Playlist catalog

`public/ipod-ads/` holds the playlist for 172 regions: one JSON file per region with song titles, artists, albums, lengths and 30-second preview addresses from Apple's public catalog. The repository holds no audio; previews stream from Apple when played.

To rebuild the files from a local mirror:

```sh
IPOD_MIRROR_DIR=/path/to/ipod/data node scripts/slim-ipod-ads.mjs
```

## How it is laid out

| Folder | What lives there |
| --- | --- |
| `src/soundscape-ui/` | Soundscape main window, queue, 7×7 color field, saved moments, and Three.js `Stage3D.tsx` |
| `src/pocket-player/` | 1st-gen iPod Desk Accessory (`App.tsx`, `wheel.ts`, `brick.tsx`, `i18n.ts`) |
| `src/dancer/` | Deterministic pose engine (`poses.ts`), HiDPI renderer (`renderer.ts`), and `engine.ts` entry |
| `public/` | `app.manifest.json`, `ais6-bridge.js`, and `kit.css` |
| `scripts/` | `slim-ipod-ads.mjs` for building local catalog JSONs |

## What a host provides

Inside AI System 6, the app declares five capabilities in `public/app.manifest.json`:

- `state`: persisted settings and UI preferences;
- `appearance`: `--kit-*` tokens, light/dark mode, one-bit flag, and reduced-motion state;
- `media`: live playback snapshot, `AnalyserNode` beat telemetry, and transport commands;
- `snapshot`: canvas-backed window previews for peek and minimize effects;
- `windows`: opening sibling windows (`pocketPlayer` ↔ `soundscape`).

## License

MIT for the code. The song titles, artist and album names and preview audio in the iPod Ad Playlist belong to Apple and the rights holders.
