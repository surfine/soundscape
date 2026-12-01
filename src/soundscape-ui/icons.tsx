// The transport keys are drawn the way the AI System 6 desk draws them: the
// same 1-bit 32×32 paths as its system icons (apps/desktop/app/core/
// system-icons.js), not Unicode or emoji glyphs that change with the font.
const PATHS = {
  play: ["M10 6l16 10-16 10z"],
  pause: ["M8 6h6v20H8zM18 6h6v20h-6z"],
  previousTrack: ["M6 6h4v20H6zM28 6L12 16l16 10z"],
  nextTrack: ["M22 6h4v20h-4zM4 6l16 10L4 26z"],
  shuffleTracks: [
    "M2 8h8v2H2zM10 10h2v2h-2zM12 12h2v2h-2zM14 14h2v2h-2zM16 16h2v2h-2zM18 18h2v2h-2zM20 20h4v2h-4z",
    "M2 22h8v2H2zM10 20h2v2h-2zM12 18h2v2h-2zM14 16h2v2h-2zM16 14h2v2h-2zM18 12h2v2h-2zM20 10h4v2h-4z",
    "M24 4l6 5-6 5zM24 18l6 5-6 5z",
  ],
  repeatTracks: ["M8 8h14v2H8zM10 22h14v2H10z", "M22 4l6 5-6 5zM10 18l-6 5 6 5z"],
  speaker: ["M4 12h6v8H4zM10 12l8-8v24l-8-8z", "M22 12h2v8h-2zM26 8h2v16h-2z"],
  // The desk's speaker without its sound waves.
  speakerMuted: ["M4 12h6v8H4zM10 12l8-8v24l-8-8z"],
} as const;

export type IconId = keyof typeof PATHS;

export function Icon({ id }: { id: IconId }) {
  return (
    <svg class="ss-icon" viewBox="0 0 32 32" width="16" height="16" aria-hidden="true" focusable="false">
      {PATHS[id].map((d) => (
        <path key={d} d={d} fill="currentColor" shape-rendering="crispEdges" />
      ))}
    </svg>
  );
}
