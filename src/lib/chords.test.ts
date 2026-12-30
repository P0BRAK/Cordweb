import { describe, expect, it } from 'vitest';
import {
  convertPlainTextToChordPro,
  expandTabs,
  getCapoSuggestion,
  getVisualWidth,
  isChordOnlyLine,
  isChordToken,
  shouldPreferFlats,
  transposeChord,
  transposeKey,
} from './chords';

describe('isChordToken', () => {
  it('accepts valid guitar chords and N.C.', () => {
    const valid = [
      'C', 'G', 'Am', 'F#m7', 'Bb', 'EbMaj7', 'Dsus4', 'Cadd9',
      'D/F#', 'G/B', 'Em7/D', 'A7b5', 'Cdim7', 'Gaug', 'E7#9',
      'Fmaj9', 'Bm7b5', 'G6/9', 'A5', 'N.C.',
    ];
    for (const chord of valid) {
      expect(isChordToken(chord), `Expected "${chord}" to be valid`).toBe(true);
    }
  });

  it('rejects section headers and plain words', () => {
    const invalid = [
      'Verse 1', 'Verse', 'Chorus', 'Hook', 'Bridge', 'Pre-Chorus',
      'Intro', 'Outro', 'Guitar Solo', 'Ending', 'Tag', '', 'Hello',
    ];
    for (const token of invalid) {
      expect(isChordToken(token), `Expected "${token}" to be rejected`).toBe(false);
    }
  });
});

describe('transposeChord and transposeKey', () => {
  it('wraps around the chromatic scale accurately', () => {
    expect(transposeChord('B', 1, false)).toBe('C');
    expect(transposeChord('C', -1, false)).toBe('B');
    expect(transposeChord('E', 1, false)).toBe('F');
    expect(transposeChord('F', -1, false)).toBe('E');
  });

  it('transposes slash chords and preserves extensions', () => {
    expect(transposeChord('D/F#', 2, false)).toBe('E/G#');
    expect(transposeChord('Gmaj7/B', 2, false)).toBe('Amaj7/C#');
    expect(transposeChord('Am7', 3, true)).toBe('Cm7');
    expect(transposeChord('N.C.', 5, false)).toBe('N.C.');
  });

  it('uses flat spelling appropriately for flat keys', () => {
    expect(transposeKey('G', -2)).toBe('F');
    expect(shouldPreferFlats('F')).toBe(true);
    expect(transposeChord('C', -2, true)).toBe('Bb');
    expect(transposeChord('D', -2, true)).toBe('C');
    expect(transposeKey('A', 1)).toBe('Bb');
  });

  it('supports manual sharp/flat spelling override', () => {
    expect(transposeKey('A', 1, 'sharp')).toBe('A#');
    expect(transposeKey('A', 1, 'flat')).toBe('Bb');
  });

  it('suggests helpful capo positions for barre keys', () => {
    expect(getCapoSuggestion('G')).toBeNull();
    expect(getCapoSuggestion('F')).toContain('Capo');
    expect(getCapoSuggestion('Bb')).toContain('Capo');
  });
});

describe('convertPlainTextToChordPro', () => {
  it('merges chord-only lines with the lyric line below', () => {
    const input = [
      'Verse 1:',
      'G       C         G',
      'Amazing grace how sweet the sound',
      'G              D',
      'That saved a wretch like me',
    ].join('\n');

    const result = convertPlainTextToChordPro(input);
    expect(result).toContain('[Verse 1]');
    expect(result).toContain('[G]Amazing [C]grace how [G]sweet the sound');
    expect(result).toContain('[G]That saved a wr[D]etch like me');
  });

  it('wraps standalone instrumental chord lines in brackets', () => {
    const input = 'Intro:\nG  D/F#  Em  C';
    const result = convertPlainTextToChordPro(input);
    expect(result).toBe('[Intro]\n[G]  [D/F#]  [Em]  [C]');
  });

  it('aligns Thai lyrics with combining vowels/tone marks without splitting clusters', () => {
    // Visual columns of "เมื่อ" are: เ(0) มื่(1) อ(2) -> NOT 5 UTF-16 code units!
    expect(getVisualWidth('เมื่อ')).toBe(3);
    // "ลำพัง": ล(0) ำ(1) พั(2, ั is zero-width) ง(3) -> 4 visual columns
    expect(getVisualWidth('ลำพัง')).toBe(4);

    const input = [
      '  E  C#m   F#m',
      '  เมื่อเกมรัก  ยังไม่จบ',
    ].join('\n');

    const result = convertPlainTextToChordPro(input);
    // Leading 2 spaces preserved, consecutive spaces preserved:
    // col 2 (E) -> "เ", col 5 (C#m) -> "เ" in "เกมรัก" (NOT splitting "มื่"), col 11 (F#m) -> second space
    expect(result).toBe('  [E]เมื่อ[C#m]เกมรัก [F#m] ยังไม่จบ');
    // Ensure combining marks stayed attached to ม
    expect(result).toContain('มื่');
  });

  it('preserves exact leading spaces, consecutive spaces, and empty lines', () => {
    const input = [
      '   G       C',
      '   Line    one',
      '',
      '',
      '  D   G',
      '  Line two',
    ].join('\n');

    const result = convertPlainTextToChordPro(input);
    expect(result).toBe('   [G]Line    [C]one\n\n\n  [D]Line[G] two');
  });

  it('supports tab expansion, manual chordOffset nudging, and inline section+chords', () => {
    expect(expandTabs('A\tB', 4)).toBe('A   B');
    expect(isChordOnlyLine('/ A B / G#m C#m /')).toBe(true);

    const inline = convertPlainTextToChordPro('Intro / A B / G#m C#m /');
    expect(inline).toBe('[Intro]\n/ [A] [B] / [G#m] [C#m] /');

    expect(convertPlainTextToChordPro('Chorus:\n[G]Sing')).toBe('[Hook]\n[G]Sing');
    expect(convertPlainTextToChordPro('Pre-Chorus:\n[G]Build')).toBe('[Pre-Hook]\n[G]Build');

    const nudged = convertPlainTextToChordPro('G     C\nHello world', { chordOffset: 1 });
    expect(nudged).toBe('H[G]ello w[C]orld');
  });
});
