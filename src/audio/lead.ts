import type { Family, Of, Asset } from "../content/schema";
import type { Actor } from "../game/runner";
import { active, clamp, grid, STEP } from "../core/time";

type Chord = Of<"harmony">;
export type Key = {
  x: number;
  y: number;
  degree: number;
  captured: number;
  role: Family;
  depth?: number;
};
export type Strike = Key & {
  tick: number;
  pitch: number;
  bank: string;
  gain: number;
  length: number;
  head: boolean;
};

const banks: Record<Family, string> = {
  Pulse: "Tine",
  Shard: "Flare",
  Orbit: "Wire",
  Echo: "Bow",
  Prism: "Flare",
  Anomaly: "Bow",
  Guardian: "Wire",
};

// A rank stays a key even as the rail brings the row towards the camera.
// Curved formations use the position at capture, not their later position at release.
export function keyFor(a: Actor, captured: number, previous: Key[] = []): Key {
  if (a.gate) {
    // Keep the same phrase whether its notes arrive in one volley or several.
    const degree = [0, 2, 4, 5, 7, 6, 5, 7][a.gate.hits + previous.length];
    return { x: a.x, y: a.y, degree, captured, role: "Prism" };
  }
  const reverse = a.wave.path === "Return";
  const line = (a.wave.path === "Line" || reverse) && !a.phase && !a.bolt && a.wave.count > 1;
  const rank = reverse ? a.wave.count - 1 - a.i : a.i;
  const u = line ? rank / (a.wave.count - 1) : clamp(0.5 + 0.74 * a.x + 0.24 * a.y);
  // Anchor a held enemy to its first key. The answer goes towards the
  // middle of the keyboard. On the core, continue across separate volleys.
  const base = previous[0]?.degree ?? Math.round(7 * u);
  const index = previous.length;
  const degree =
    a.phase?.parts === 1
      ? [0, 3, 4, 2, 5, 4, 6, 3, 5, 7][(a.phase.hp - a.hp + index) % 10]
      : base + (base < 4 ? 1 : -1) * [0, 2, 3, 1, 4, 2, 1, 3][index];
  return { x: a.x, y: a.y, degree, captured, role: a.wave.path === "Mixed" ? a.family : a.wave.role };
}

// Expand playable pitch classes around the bass. Avoid a cramped second as
// the first leap. Dm9 opens on D4 F4 A4 C5 D5 E5 F5 A5.
export function keyboard(c: Chord) {
  const classes = new Set(c.notes.map((n) => n % 12));
  const low = 57 + ((((c.bass - 57) % 12) + 12) % 12);
  const notes: number[] = [];
  for (let n = low; n <= 86; n++) {
    if (!classes.has(n % 12)) continue;
    if (classes.size >= 5 && notes.length === 1 && n - notes[0] < 3) continue;
    notes.push(n);
  }
  return Array.from({ length: 8 }, (_, i) => notes[i % notes.length]);
}

export function stroke(
  at: number,
  keys: Key[],
  chords: Chord[],
  form: number,
  bright: boolean,
  mapTick = (t: number) => t,
): Strike[] {
  let tick = grid(at);
  const limit = Math.min(keys.length, 8, active(chords, mapTick(tick)).density);
  // Find breaks relative to the player's own speed. A steady slow sweep
  // should not spend the two available rests before the intentional gap.
  const gaps = keys.slice(1, limit).map((k, i) => ({ slot: i + 1, gap: k.captured - keys[i].captured }));
  gaps.sort((a, b) => b.gap - a.gap);
  const typical = gaps.length < 3 ? 0 : gaps[Math.floor(gaps.length / 2)].gap;
  const breaks = new Set(
    gaps
      .slice(0, 2)
      .filter(({ gap }) => gap > Math.max(STEP * 1.55, typical * 1.5))
      .map(({ slot }) => slot),
  );
  const line: Strike[] = [];
  for (let i = 0; i < limit; i++) {
    const k = keys[i];
    if (i) tick += breaks.has(i) ? 2 * STEP : STEP;
    const tones = keyboard(active(chords, mapTick(tick)));
    const bass = k.role === "Orbit" && tones[0] >= 59;
    const pitch = tones[k.degree] - (bass ? 12 : 0);
    const last = i === limit - 1;
    const accent = !i ? 1 : last ? 0.96 : i === 3 || i === 6 ? 0.92 : 0.74;
    const bank = bright && k.role === "Pulse" ? "Wire" : banks[k.role];
    const length = last ? (limit === 1 ? 3.5 : 5.25) : k.role === "Shard" ? 1.25 : 2.25;
    line.push({
      ...k,
      tick,
      pitch,
      bank,
      head: i === 0,
      length: length * STEP,
      gain: accent * (limit === 1 ? 0.63 : 0.54) * (1 + form * 0.04),
    });
  }
  return line;
}

// A damped lower partial follows the actual pitch, including held notes across chords.
export function hullPitch(note: Strike) {
  let pitch = note.pitch - 24;
  while (pitch < 36) pitch += 12;
  return pitch;
}

// Select the nearest available zone by metadata, including imported replacements.
export function zone(assets: Asset[], bank: string, note: number) {
  let best: Asset | undefined,
    distance = 7;
  for (const a of assets) {
    if (a.kind !== "note" || a.root === null || !a.id.startsWith(bank)) continue;
    const d = Math.abs(note - a.root);
    if (d < distance) {
      best = a;
      distance = d;
    }
  }
  return best;
}
