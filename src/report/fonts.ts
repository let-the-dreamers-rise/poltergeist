export interface FontFace {
  family: string;
  file: string;
  weight: string;
  style: "normal" | "italic";
}

/** Fonts are SIL OFL 1.1 (see fonts/README.md): Geist, Geist Mono and Instrument Serif. */
export const FONTS: FontFace[] = [
  { family: "Geist Mono", file: "geist-mono.woff2", weight: "100 900", style: "normal" },
  { family: "Geist", file: "geist.woff2", weight: "100 900", style: "normal" },
  { family: "Instrument Serif", file: "instrument-serif-italic.woff2", weight: "400", style: "italic" },
];
