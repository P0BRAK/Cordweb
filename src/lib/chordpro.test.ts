import { describe, expect, it } from 'vitest';
import {
  formatLineToMonospacePair,
  parseChordPro,
  splitLineIntoPhrases,
} from './chordpro';

describe('parseChordPro', () => {
  it('parses sections without confusing headers like [Bridge] or [Chorus] for chords', () => {
    const sample = `
{title: Test Song}
{key: G}
[Verse 1]
[G]Hello [C]world tonight

[Chorus]
[Em]Sing it [D/F#]loud and [G]clear

[Bridge]
[Am]Walking [C]through the [D]rain
`.trim();

    const sections = parseChordPro(sample, 2, false);
    expect(sections).toHaveLength(3);
    expect(sections[0].title).toBe('Verse 1');
    expect(sections[0].kind).toBe('verse');
    expect(sections[0].lines[0].segments[0].chord).toBe('A');
    expect(sections[1].title).toBe('Hook');
    expect(sections[1].kind).toBe('hook');
    expect(sections[1].lines[0].segments[1].chord).toBe('E/G#');
    expect(sections[2].title).toBe('Bridge');
    expect(sections[2].kind).toBe('bridge');
  });

  it('marks chord-only lines as instrumental', () => {
    const sample = `[Intro]\n[G]  [D]  [Em]  [C]`;
    const sections = parseChordPro(sample, 0, false);
    expect(sections[0].kind).toBe('intro');
    expect(sections[0].lines[0].isInstrumental).toBe(true);
  });

  it('marks slash-separated instrumental bars as instrumental and preserves slashes', () => {
    const sample = `[Intro]\n/ [A] [B] / [G#m] [C#m] / [F#m] [B] / [E] [B] /`;
    const sections = parseChordPro(sample, 0, false);
    expect(sections[0].kind).toBe('intro');
    expect(sections[0].lines[0].isInstrumental).toBe(true);

    const allSlashes = sections[0].lines[0].segments
      .map((s) => s.lyric)
      .join('')
      .match(/\//g);
    expect(allSlashes).toHaveLength(5);

    const rows = splitLineIntoPhrases(sections[0].lines[0]);
    expect(rows).toHaveLength(2);
    expect(rows[0].segments.filter((s) => s.chord).map((s) => s.chord)).toEqual([
      'A', 'B', 'G#m', 'C#m',
    ]);
    expect(rows[0].segments[rows[0].segments.length - 1].lyric).toContain('/');
    expect(rows[1].segments.filter((s) => s.chord).map((s) => s.chord)).toEqual([
      'F#m', 'B', 'E', 'B',
    ]);
  });

  it('supports {soc}/{eoc} ChordPro directives', () => {
    const sample = `{soc}\n[C]La la [G]la\n{eoc}`;
    const sections = parseChordPro(sample, 0, false);
    expect(sections[0].kind).toBe('hook');
    expect(sections[0].title).toBe('Hook');
  });
});

describe('splitLineIntoPhrases', () => {
  it('splits long lines on punctuation without detaching chords from lyrics', () => {
    const sections = parseChordPro(
      '[G]Amazing grace, how [C]sweet the sound, that [G]saved a wretch like [D]me',
      0,
      false
    );
    const line = sections[0].lines[0];
    const phrases = splitLineIntoPhrases(line, 24);

    expect(phrases.length).toBeGreaterThanOrEqual(2);
    // Ensure chords remain attached to their following lyric text
    const flatText = phrases
      .map((p) => p.segments.map((s) => s.lyric).join(''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    expect(flatText).toBe('Amazing grace, how sweet the sound, that saved a wretch like me');
    expect(phrases[0].segments[0].chord).toBe('G');
    expect(phrases[0].segments[0].lyric).toContain('Amazing');
  });

  it('keeps short lines intact as a single phrase', () => {
    const sections = parseChordPro('[C]I once was [G]lost', 0, false);
    const phrases = splitLineIntoPhrases(sections[0].lines[0], 34);
    expect(phrases).toHaveLength(1);
  });

  it('splits long instrumental lines into groups of 4 chords', () => {
    const sections = parseChordPro('[G] [D] [Em] [C] [G] [D] [C] [G]', 0, false);
    const phrases = splitLineIntoPhrases(sections[0].lines[0]);
    expect(phrases).toHaveLength(2);
  });

  it('splits Thai space-separated lyric phrases without detaching chords', () => {
    const sections = parseChordPro(
      '[A]เศษใจเหลือ[B]เหลือ ถ้าเธอยังคงเผื่อเอา[G#m]ไว้ ถ้าเธอยังไม่แน่[C#m]ใจ เก็บไว้ให้ฉันได้รึ[F#m]เปล่า',
      0,
      false
    );
    const phrases = splitLineIntoPhrases(sections[0].lines[0], 26);
    expect(phrases.length).toBeGreaterThanOrEqual(2);
    expect(phrases[0].segments[0].chord).toBe('A');
    expect(phrases[0].segments[0].lyric).toContain('เศษใจเหลือ');
    const joined = phrases
      .map((p) => p.segments.map((s) => s.lyric).join(''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    expect(joined).toBe('เศษใจเหลือเหลือ ถ้าเธอยังคงเผื่อเอาไว้ ถ้าเธอยังไม่แน่ใจ เก็บไว้ให้ฉันได้รึเปล่า');
  });
});

describe('formatLineToMonospacePair', () => {
  it('aligns stacked chords to Thai visual columns and preserves leading/consecutive spaces', () => {
    const sections = parseChordPro('  [E]เมื่อเกม[C#m]รัก  [F#m]ยังไม่จบ', 0, false);
    const { chordLine, lyricLine } = formatLineToMonospacePair(sections[0].lines[0]);

    expect(lyricLine).toBe('  เมื่อเกมรัก  ยังไม่จบ');
    expect(chordLine.startsWith('  E')).toBe(true);
    // C#m aligns to visual col 8 ("  เมื่อเกม"); F#m aligns to visual col 12 ("  เมื่อเกมรัก  ", since ั is zero-width)
    expect(chordLine.indexOf('C#m')).toBe(8);
    expect(chordLine.indexOf('F#m')).toBe(12);
  });

  it('pads both chordLine and lyricLine if adjacent chords would collide', () => {
    const sections = parseChordPro('[C#m7][F#m]Hi', 0, false);
    const { chordLine, lyricLine } = formatLineToMonospacePair(sections[0].lines[0]);

    expect(chordLine).toBe('C#m7 F#m');
    expect(lyricLine.startsWith('     Hi')).toBe(true);
  });
});
