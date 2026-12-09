// "Silent Night" (Franz Gruber, 1818) — public domain melody, 6/8, in C major.
// Durations are in eighth notes.
const P: Record<string, number> = {
  C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77,
};
type N = [string, number];
const phraseA: N[] = [["G4", 3], ["A4", 1], ["G4", 2], ["E4", 6]];
const phraseC: N[] = [["A4", 4], ["A4", 2], ["C5", 3], ["B4", 1], ["A4", 2], ["G4", 3], ["A4", 1], ["G4", 2], ["E4", 6]];
export const MELODY: N[] = [
  ...phraseA, ...phraseA,
  ["D5", 4], ["D5", 2], ["B4", 6],
  ["C5", 4], ["C5", 2], ["G4", 6],
  ...phraseC, ...phraseC,
  ["D5", 4], ["D5", 2], ["F5", 3], ["D5", 1], ["B4", 2], ["C5", 6], ["E5", 6],
  ["C5", 3], ["G4", 1], ["E4", 2], ["G4", 3], ["F4", 1], ["D4", 2], ["C4", 12],
];
const BARS = "C C C C G G C C F F C C F F C C G G C C C G C C".split(" ");
const CHORD: Record<string, [number, number, number]> = { C: [48, 55, 64], G: [43, 50, 59], F: [41, 48, 57] };

export const TOTAL_EIGHTHS = MELODY.reduce((s, [, d]) => s + d, 0);

export interface NoteEvent { t: number; dur: number; midi: number; vel: number; voice: "lead" | "bass" }

export function buildTimeline(): NoteEvent[] {
  const ev: NoteEvent[] = [];
  let t = 0;
  for (const [name, d] of MELODY) {
    ev.push({ t, dur: d, midi: (P[name] ?? 60) + 12, vel: 0.9, voice: "lead" });
    t += d;
  }
  BARS.forEach((c, i) => {
    const [r, f, th] = CHORD[c] ?? CHORD["C"]!;
    ev.push({ t: i * 6, dur: 6, midi: r, vel: 0.55, voice: "bass" });
    ev.push({ t: i * 6 + 3, dur: 3, midi: f + 12, vel: 0.22, voice: "bass" });
    ev.push({ t: i * 6 + 4, dur: 2, midi: th, vel: 0.18, voice: "bass" });
  });
  return ev.sort((a, b) => a.t - b.t);
}