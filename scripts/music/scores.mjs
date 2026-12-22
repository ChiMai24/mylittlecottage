// The room's four original pieces, written as notes. One bar per string:
// "D5:1 G5:.5" is pitch and length in beats, "r:1" a rest. Chords are spelled
// "bass | upper notes". Rendered to sound by synth.mjs; run build.mjs after a change.

/** The morning waltz's tune: the night piece plays it again on a music box. */
const A = [
  ['G2 | B D G', 'B4:1 D5:.5 E5:.5 D5:1'],
  ['F#2 | A D F#', 'A4:2 D5:1'],
  ['E2 | G B D', 'G5:1 F#5:.5 E5:.5 D5:1'],
  ['B2 | A D F#', 'B4:3'],
  ['C3 | G C E', 'C5:1 E5:.5 G5:.5 E5:1'],
  ['B2 | G B D', 'D5:2 B4:1'],
  ['A2 | G C E', 'C5:1 B4:.5 A4:.5 G4:1'],
  ['D3 | A C F#', 'A4:3'],
  ['G2 | B D G', 'B4:1 D5:.5 E5:.5 D5:1'],
  ['F#2 | A D F#', 'A4:1 D5:1 F#5:1'],
  ['E2 | G B D', 'G5:1.5 F#5:.5 E5:1'],
  ['B2 | A D F#', 'D5:2 B4:1'],
  ['C3 | G C E', 'E5:1 G5:.5 A5:.5 G5:1'],
  ['C3 | G A Eb', 'Eb5:2 C5:1'],
  ['D3 | G B D', 'D5:1 B4:1 A4:1'],
  ['G2 | B D G', 'G4:3'],
]
/** The same sixteen bars with small ornaments, for the second time round. */
const A2 = A.map(([c, m], i) => [
  c,
  {
    1: 'A4:1 B4:.5 A4:.5 D5:1',
    3: 'B4:2 D5:1',
    5: 'D5:1 E5:.5 D5:.5 B4:1',
    7: 'A4:2 D5:1',
    11: 'D5:1 E5:.5 D5:.5 B4:1',
    15: 'G4:2 D5:1',
  }[i] ?? m,
])
const B = [
  ['C3 | G B E', 'G5:2 E5:1'],
  ['D3 | A D F#', 'F#5:2 D5:1'],
  ['B2 | A D F#', 'D5:1 F#5:1 A5:1'],
  ['E2 | G B D', 'G5:3'],
  ['C3 | G C E', 'E5:1 G5:1 C6:1'],
  ['D3 | A D F#', 'B5:1 A5:1 F#5:1'],
  ['G2 | B D G', 'G5:2 D5:1'],
  ['G#2 | B D E', 'E5:2 D5:1'],
  ['A2 | G C E', 'C5:1 E5:1 A5:1'],
  ['D3 | A C F#', 'F#5:2 A5:1'],
  ['B2 | A D F#', 'F#5:1.5 E5:.5 D5:1'],
  ['E2 | G B D', 'B4:2 D5:1'],
  ['A2 | G C E', 'C5:1 D5:.5 E5:.5 G5:1'],
  ['C3 | G A Eb', 'Eb5:2 G5:1'],
  ['D3 | G C E', 'A5:1 G5:1 E5:1'],
  ['D3 | A C F#', 'F#5:2 D5:1'],
]
const waltzIntro = [
  ['G2 | B D G', 'r:3'],
  ['C3 | G B E', 'r:3'],
  ['G2 | B D G', 'r:3'],
  ['D3 | G A D', 'r:2 D5:1'],
]
const waltzEnd = [
  ['C3 | G C E', 'E5:3'],
  ['C3 | G A Eb', 'Eb5:3'],
  ['G2 | B D G', 'D5:3'],
  ['G2 | B D G', 'r:3'],
]

const GA = [
  ['D3 | A D F#', 'F#5:2 E5:1 D5:1'],
  ['B2 | A D F#', 'B4:3 D5:1'],
  ['G2 | B D A', 'B5:2 A5:1 G5:1'],
  ['A2 | A D E', 'E5:3 C#5:1'],
  ['F#2 | A C# E', 'A5:2 E5:1 C#5:1'],
  ['B2 | A D F#', 'D5:2.5 E5:.5 F#5:1'],
  ['E2 | G B D', 'G5:1.5 F#5:.5 E5:1 D5:1'],
  ['A2 | G C# E', 'E5:4'],
]
const GA2 = GA.map(([c, m], i) => [c, { 1: 'B4:2 C#5:1 D5:1', 6: 'G5:1 B5:1 A5:1 G5:1', 7: 'E5:2 C#5:2' }[i] ?? m])
const GB = [
  ['G2 | B D F#', 'D5:1 F#5:1 B5:2'],
  ['G2 | A C# E', 'A5:2 E5:2'],
  ['F#2 | A C# E', 'C#5:1 E5:1 A5:2'],
  ['B2 | A D F#', 'F#5:3 D5:1'],
  ['G2 | B D A', 'B4:1 D5:1 G5:2'],
  ['G2 | Bb D E', 'Bb5:1.5 A5:.5 G5:2'],
  ['A2 | A D F#', 'F#5:3 A5:1'],
  ['A2 | G C# E', 'G5:2 E5:2'],
]

const RA = [
  ['F2 | A C E G', 'A4:1.5 C5:.5 G5:2'],
  ['D2 | A C F', 'F5:1 E5:.5 D5:.5 C5:2'],
  ['Bb2 | A D F', 'D5:1.5 F5:.5 A5:2'],
  ['C3 | Bb D F', 'G5:1 F5:1 D5:2'],
  ['A2 | G C E', 'E5:1.5 G5:.5 C5:2'],
  ['D3 | A C F', 'A4:1 C5:1 D5:2'],
  ['G2 | Bb D F', 'F5:.5 D5:.5 Bb4:1 A4:2'],
  ['C3 | Bb E G', 'Bb4:1 A4:1 G4:2'],
]
const RB = [
  ['Bb2 | A D F', 'F5:1 A5:1 D5:2'],
  ['Bb2 | G Db F', 'Db5:1.5 F5:.5 G5:2'],
  ['A2 | G C E', 'E5:2 C5:2'],
  ['D3 | A C F#', 'F#5:1 E5:1 C5:2'],
  ['G2 | Bb D F', 'Bb4:1 D5:1 F5:2'],
  ['C3 | Bb D F', 'G5:1.5 F5:.5 D5:1 Bb4:1'],
  ['F2 | A C E', 'A4:1 C5:1 E5:2'],
  ['F2 | A C E', 'C5:3 r:1'],
]

export const PIECES = {
  day: {
    title: 'Morning in the Meadow',
    beats: 3,
    bpm: 112,
    style: 'waltz',
    lead: 'piano',
    strings: 0.5,
    sections: [
      { bars: waltzIntro, strings: 0.5 },
      { bars: A, strings: 0 },
      { bars: A2, strings: 0.8 },
      { bars: B, strings: 1, flow: true, octave: true },
      { bars: A2, strings: 1, flow: true },
      { bars: waltzEnd, strings: 0.8, slow: true },
    ],
  },
  dawn: {
    title: 'Golden Hour',
    beats: 4,
    bpm: 72,
    style: 'arpeggio',
    lead: 'piano',
    strings: 0.6,
    sections: [
      { bars: [GA[0], ['G2 | B D F#', 'r:4']].map(([c]) => [c, 'r:4']), strings: 0.4 },
      { bars: GA, strings: 0.35 },
      { bars: GA2, strings: 0.8 },
      { bars: GB, strings: 1, octave: true },
      { bars: GA2, strings: 0.9 },
      { bars: [['D3 | A D F#', 'D5:4'], ['G2 | Bb D E', 'r:4'], ['D3 | A D F#', 'F#5:4'], ['D3 | A D F#', 'r:4']], strings: 0.7, slow: true },
    ],
  },
  night: {
    title: 'Lantern Light',
    beats: 3,
    bpm: 80,
    style: 'box',
    lead: 'box',
    transpose: -2,
    strings: 0.42,
    sections: [
      { bars: waltzIntro.slice(0, 2), strings: 0.5 },
      { bars: A, strings: 0.5 },
      { bars: B, strings: 1 },
      { bars: A2, strings: 0.7 },
      { bars: waltzEnd, strings: 0.8, slow: true },
    ],
  },
  reading: {
    title: 'A Page and the Rain',
    beats: 4,
    bpm: 66,
    style: 'lofi',
    lead: 'piano',
    strings: 0.22,
    warm: true,
    sections: [
      { bars: [RA[0], RA[1], RA[2], RA[3]].map(([c]) => [c, 'r:4']), strings: 0 },
      { bars: RA, strings: 0.4 },
      { bars: RB, strings: 1 },
      { bars: RA, strings: 0.7 },
      { bars: [RA[2], ['Bb2 | G Db F', 'r:4'], ['F2 | A C E G', 'C5:4'], ['F2 | A C E G', 'r:4']].map(([c, m], i) => [c, i ? m : 'D5:2 A5:2']), strings: 0.7, slow: true },
    ],
  },
}
