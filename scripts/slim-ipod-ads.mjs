import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const rawMirrorDir = process.env.IPOD_MIRROR_DIR;
if (!rawMirrorDir) {
  console.error("Set IPOD_MIRROR_DIR to your local iPod catalog mirror directory.");
  process.exit(1);
}
const mirrorDir = resolve(rawMirrorDir);
const outDir = resolve(import.meta.dirname, "..", "public", "ipod-ads");

if (!existsSync(mirrorDir)) {
  console.error(`Mirror directory not found: ${mirrorDir}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const regions = readdirSync(mirrorDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const available = [];
let totalSongs = 0;

for (const sf of regions) {
  const srcPath = join(mirrorDir, sf, "index.json");
  if (!existsSync(srcPath)) continue;
  const raw = JSON.parse(readFileSync(srcPath, "utf8"));
  const songs = (Array.isArray(raw.songs) ? raw.songs : [])
    .filter((s) => s?.previewUrl)
    .map((s) => ({
      id: String(s.id || ""),
      name: String(s.name || ""),
      artistName: String(s.artistName || ""),
      albumName: String(s.albumName || ""),
      previewUrl: String(s.previewUrl || ""),
      durationInMillis: Number(s.durationInMillis) || 0,
    }));
  const playlists = (Array.isArray(raw.playlists) ? raw.playlists : []).map((p) => ({
    id: String(p.id || ""),
    name: String(p.name || ""),
    songIds: Array.isArray(p.songIds) ? p.songIds.map(String) : [],
  }));
  const slim = {
    storefront: String(raw.storefront || sf),
    language: String(raw.language || "en-US"),
    playlists,
    songs,
  };
  writeFileSync(join(outDir, `${sf}.json`), JSON.stringify(slim));
  available.push(sf);
  totalSongs += songs.length;
}

writeFileSync(join(outDir, "regions.json"), JSON.stringify({ regions: available }));
console.log(`Slimmed ${available.length} regions (${totalSongs} songs) into ${outDir}`);
