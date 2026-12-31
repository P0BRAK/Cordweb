import { describe, expect, it } from 'vitest';
import {
  parseChordPro,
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
  });

  it('supports {soc}/{eoc} ChordPro directives', () => {
    const sample = `{soc}\n[C]La la [G]la\n{eoc}`;
    const sections = parseChordPro(sample, 0, false);
    expect(sections[0].kind).toBe('hook');
    expect(sections[0].title).toBe('Hook');
  });
});
