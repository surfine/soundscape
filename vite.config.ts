import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [preact()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      preserveEntrySignatures: "exports-only",
      input: {
        pocketPlayer: "index.html",
        soundscape: "soundscape.html",
        dancerEngine: "src/dancer/engine.ts",
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === "dancerEngine" ? "dancer-engine.js" : "assets/[name]-[hash].js",
      },
    },
  },
});
