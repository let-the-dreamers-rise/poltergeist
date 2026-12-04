// The camera path of a scroll clip: glide to each chapter, hold, glide on. Pure, so it is the same on every run.

export interface Section { top: number; height: number }

const MOVE_S = 1.6;
const HOLD_S = 1.0;

/** Scroll positions to stop at: each section's top, plus its bottom edge when it is taller than the viewport. */
export function scrollStops(sections: Section[], viewport: number, maxScroll: number): number[] {
  const stops = [0];
  for (const s of sections) {
    for (const y of [s.top, s.top + s.height - viewport]) {
      const at = Math.round(Math.min(maxScroll, Math.max(0, y)));
      if (at - stops[stops.length - 1]! > viewport * 0.25) stops.push(at);
    }
  }
  if (maxScroll - stops[stops.length - 1]! > viewport * 0.25) stops.push(maxScroll);
  return stops;
}

const ease = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

/** Seconds the whole path takes: a hold on the first stop, then a move and a hold per further stop. */
export const pathSeconds = (stops: number[]): number => HOLD_S + (stops.length - 1) * (MOVE_S + HOLD_S);

/** Scroll position at time `t` seconds along the path. */
export function scrollAt(stops: number[], t: number): number {
  let left = t - HOLD_S;
  for (let i = 1; i < stops.length; i++) {
    if (left < MOVE_S) return Math.round(stops[i - 1]! + (stops[i]! - stops[i - 1]!) * ease(Math.max(0, left) / MOVE_S));
    left -= MOVE_S + HOLD_S;
    if (left < 0) return stops[i]!;
  }
  return stops[stops.length - 1]!;
}
