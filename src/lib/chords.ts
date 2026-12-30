import type { SpellingPreference } from '../types';

export const SHARP_NOTES = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const;

export const FLAT_NOTES = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

export const ALL_KEYS = [
  'C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
  'Am', 'Bbm', 'Bm', 'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m',
] as const;

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_KEY_SET = new Set([
  'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb',
  'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm',
]);

// Open guitar-friendly keys for capo suggestions
const OPEN_MAJOR_SEMITONES = [
  { name: 'C', semitone: 0 },
  { name: 'D', semitone: 2 },
  { name: 'E', semitone: 4 },
  { name: 'G', semitone: 7 },
  { name: 'A', semitone: 9 },
];

const OPEN_MINOR_SEMITONES = [
  { name: 'Am', semitone: 9 },
  { name: 'Dm', semitone: 2 },
  { name: 'Em', semitone: 4 },
];

// Normalize Unicode accidentals to ASCII # / b
export function normalizeAccidentals(text: string): string {
  return text.replace(/♯/g, '#').replace(/♭/g, 'b');
}

// Strict guitar chord pattern (rejects section headers like Verse, Chorus, Bridge, Intro, Outro)
const QUALITY_PATTERN =
  '(?:' +
  '(?:[Mm]aj|[Mm]in|m|M|[Dd]im|[Aa]ug|[Ss]us|[Aa]dd|[Dd]om)?' +
  '(?:2|4|5|6|7|9|11|13|6\\/9)?' +
  '(?:(?:[Mm]aj|[Mm]in|m|M|[Dd]im|[Aa]ug|[Ss]us|[Aa]dd|b|#|-|\\+|°|ø)(?:2|4|5|6|7|9|11|13)?)*' +
  ')';

const SINGLE_CHORD_REGEX = new RegExp(
  `^([A-G][#b]?)(${QUALITY_PATTERN})(?:\\/([A-G][#b]?))?$`
);

const NO_CHORD_REGEX = /^(?:N\.?C\.?|NC)$/i;

/**
 * Validates whether a token is a real guitar chord (or N.C.).
 * Rejects section labels such as "Verse 1", "Chorus", "Bridge", "Intro", "Outro".
 */
export function isChordToken(rawToken: string): boolean {
  const token = normalizeAccidentals(rawToken.trim());
  if (!token) return false;
  if (NO_CHORD_REGEX.test(token)) return true;

  // Reject any whitespace inside a single chord token
  if (/\s/.test(token)) return false;

  const match = SINGLE_CHORD_REGEX.exec(token);
  if (!match) return false;

  const [, root, quality, bass] = match;
  if (!(root in NOTE_TO_SEMITONE)) return false;
  if (bass && !(bass in NOTE_TO_SEMITONE)) return false;

  // Extra guard: if quality starts with a lowercase letter that forms an English word not in chord qualities
  if (quality) {
    // Allow only standard chord quality characters
    if (!/^[a-zA-Z0-9#b+\-°ø/()]*$/.test(quality)) return false;
    // Strip known quality keywords and check nothing unexpected remains
    const stripped = quality
      .replace(/maj|min|dim|aug|sus|add|dom/gi, '')
      .replace(/[mM0-9#b+\-°ø/()]/g, '');
    if (stripped.length > 0) return false;
  }

  return true;
}

function normalizeSemitone(value: number): number {
  return ((value % 12) + 12) % 12;
}

function parseKeyRoot(key: string): { semitone: number; isMinor: boolean } | null {
  const normalized = normalizeAccidentals(key.trim());
  const match = /^([A-G][#b]?)(m(?!aj))?/.exec(normalized);
  if (!match) return null;
  const semitone = NOTE_TO_SEMITONE[match[1]];
  if (semitone === undefined) return null;
  return { semitone, isMinor: Boolean(match[2]) };
}

export function shouldPreferFlats(key: string): boolean {
  const normalized = normalizeAccidentals(key.trim());
  const match = /^([A-G][#b]?)(m(?!aj))?/.exec(normalized);
  if (!match) return false;
  const canonical = `${match[1]}${match[2] ? 'm' : ''}`;
  return FLAT_KEY_SET.has(canonical);
}

export function resolvePreferFlats(
  currentKey: string,
  spelling: SpellingPreference = 'auto'
): boolean {
  if (spelling === 'flat') return true;
  if (spelling === 'sharp') return false;
  return shouldPreferFlats(currentKey);
}

export function transposeNote(
  note: string,
  semitones: number,
  preferFlats: boolean
): string {
  const normalized = normalizeAccidentals(note);
  const current = NOTE_TO_SEMITONE[normalized];
  if (current === undefined) return note;
  const next = normalizeSemitone(current + semitones);
  return preferFlats ? FLAT_NOTES[next] : SHARP_NOTES[next];
}

export function transposeKey(
  originalKey: string,
  semitones: number,
  spelling: SpellingPreference = 'auto'
): string {
  const parsed = parseKeyRoot(originalKey);
  if (!parsed) return originalKey;

  const nextSemitone = normalizeSemitone(parsed.semitone + semitones);
  const suffix = parsed.isMinor ? 'm' : '';

  if (spelling === 'flat') return `${FLAT_NOTES[nextSemitone]}${suffix}`;
  if (spelling === 'sharp') return `${SHARP_NOTES[nextSemitone]}${suffix}`;

  // Auto mode: prefer conventional enharmonic key spelling
  const sharpCandidate = `${SHARP_NOTES[nextSemitone]}${suffix}`;
  const flatCandidate = `${FLAT_NOTES[nextSemitone]}${suffix}`;

  if (FLAT_KEY_SET.has(flatCandidate) && !FLAT_KEY_SET.has(sharpCandidate)) {
    return flatCandidate;
  }
  // Avoid awkward major keys like D#, G#, A#
  if (!parsed.isMinor && ['D#', 'G#', 'A#'].includes(sharpCandidate)) {
    return flatCandidate;
  }
  // Prefer Db over C# for major; prefer C#m over Dbm for minor
  if (!parsed.isMinor && sharpCandidate === 'C#') return 'Db';
  if (parsed.isMinor && flatCandidate === 'Dbm') return 'C#m';
  if (parsed.isMinor && flatCandidate === 'Gbm') return 'F#m';
  if (parsed.isMinor && flatCandidate === 'Abm') return 'G#m';

  return sharpCandidate;
}

export function transposeChord(
  rawChord: string,
  semitones: number,
  preferFlats: boolean
): string {
  const trimmed = rawChord.trim();
  const normalized = normalizeAccidentals(trimmed);

  if (NO_CHORD_REGEX.test(normalized)) {
    return 'N.C.';
  }

  if (semitones === 0) {
    // Still return clean trimmed chord
    return trimmed;
  }

  const match = /^([A-G][#b]?)([^/]*?)(?:\/([A-G][#b]?))?$/.exec(normalized);
  if (!match || !isChordToken(normalized)) {
    return trimmed;
  }

  const [, root, quality, bass] = match;
  const newRoot = transposeNote(root, semitones, preferFlats);
  const newBass = bass ? `/${transposeNote(bass, semitones, preferFlats)}` : '';
  return `${newRoot}${quality}${newBass}`;
}

export function formatTransposeDelta(steps: number): string {
  const wrapped = ((steps % 12) + 12) % 12;
  const shortest = wrapped > 6 ? wrapped - 12 : wrapped;
  if (shortest === 0) return '0';
  return shortest > 0 ? `+${shortest}` : `${shortest}`;
}

/**
 * Suggests a convenient capo fret + open-chord shape when the target key is barre-heavy.
 */
export function getCapoSuggestion(currentKey: string): string | null {
  const parsed = parseKeyRoot(currentKey);
  if (!parsed) return null;

  const openShapes = parsed.isMinor ? OPEN_MINOR_SEMITONES : OPEN_MAJOR_SEMITONES;

  // Already an easy open key
  if (openShapes.some((s) => s.semitone === parsed.semitone)) {
    return null;
  }

  let best: { fret: number; shape: string } | null = null;
  for (const shape of openShapes) {
    const fret = normalizeSemitone(parsed.semitone - shape.semitone);
    if (fret >= 1 && fret <= 7) {
      if (!best || fret < best.fret) {
        best = { fret, shape: shape.name };
      }
    }
  }

  if (!best) return null;
  return `Capo ${best.fret} (play ${best.shape})`;
}

/**
 * Returns true for zero-width combining marks (Thai above/below vowels & tone marks,
 * and general Unicode non-spacing/enclosing marks).
 * NOTE: Thai SARA AM (U+0E33, "ำ") is intentionally NOT zero-width because it has a visible advance width.
 */
export function isZeroWidthMark(ch: string): boolean {
  return /^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\p{Mn}\p{Me}]$/u.test(ch);
}

/**
 * Expands tab characters to spaces according to tab stops while preserving every other space.
 */
export function expandTabs(line: string, tabSize = 4): string {
  const safeSize = Math.max(1, Math.min(16, Math.round(tabSize)));
  if (!line.includes('\t')) return line;
  let result = '';
  let visualCol = 0;

  for (const ch of line) {
    if (ch === '\t') {
      const spaces = safeSize - (visualCol % safeSize);
      result += ' '.repeat(spaces);
      visualCol += spaces;
    } else {
      result += ch;
      if (!isZeroWidthMark(ch)) {
        visualCol += 1;
      }
    }
  }
  return result;
}

export interface VisualCluster {
  start: number;
  end: number;
  visualCol: number;
}

/**
 * Splits a line into visual column clusters where each base character absorbs any
 * immediately following zero-width combining marks (e.g. Thai สระบน-ล่าง และวรรณยุกต์).
 * Guarantees chords never drift on Thai text and never split a mark from its base consonant.
 */
export function getVisualClusters(line: string): VisualCluster[] {
  const clusters: VisualCluster[] = [];
  let index = 0;

  while (index < line.length) {
    const codePoint = line.codePointAt(index);
    const charLen = codePoint !== undefined && codePoint > 0xffff ? 2 : 1;
    const ch = line.slice(index, index + charLen);

    if (isZeroWidthMark(ch) && clusters.length > 0) {
      clusters[clusters.length - 1].end = index + charLen;
    } else {
      clusters.push({
        start: index,
        end: index + charLen,
        visualCol: clusters.length,
      });
    }
    index += charLen;
  }

  return clusters;
}

export function getVisualWidth(line: string): number {
  return getVisualClusters(line).length;
}

/**
 * Detects a likely original key from the first valid chord token in ChordPro content.
 */
export function detectKeyFromChordPro(content: string): string {
  const regex = /\[([^\]]+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const token = normalizeAccidentals(match[1].trim());
    if (!isChordToken(token) || NO_CHORD_REGEX.test(token)) continue;
    const rootMatch = /^([A-G][#b]?)(m(?!aj))?/.exec(token);
    if (!rootMatch) continue;
    const candidate = `${rootMatch[1]}${rootMatch[2] ? 'm' : ''}`;
    if ((ALL_KEYS as readonly string[]).includes(candidate)) {
      return candidate;
    }
  }
  return 'C';
}

export interface PlainTextConversionOptions {
  tabSize?: number;
  chordOffset?: number;
}

/**
 * Detects whether a line consists solely of guitar chords (and optional spacing / barlines).
 * Recognizes space-separated "/" barlines (e.g. "/ A B / G#m C#m /") without breaking slash chords (D/F#).
 */
export function isChordOnlyLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Strip standalone slash barlines, pipes, colons, parentheses, and repeat markers (e.g. x2)
  const cleaned = trimmed
    .replace(/(?:^|\s)\/(?=\s|$)/g, ' ')
    .replace(/[|:()]/g, ' ')
    .replace(/\bx\d+\b/gi, ' ')
    .trim();
  if (!cleaned) return false;
  const tokens = cleaned.split(/\s+/);
  if (tokens.length === 0) return false;
  return tokens.every((tok) => isChordToken(tok));
}

function mergeChordAndLyricLine(
  chordLine: string,
  lyricLine: string,
  options: PlainTextConversionOptions = {}
): string {
  const tabSize = options.tabSize ?? 4;
  const chordOffset = Math.round(options.chordOffset ?? 0);

  const expandedChordLine = expandTabs(chordLine, tabSize);
  const expandedLyricLine = expandTabs(lyricLine, tabSize);

  // Collect chord tokens with their exact visual column indices (Thai-safe)
  const chordMatches: Array<{ chord: string; visualCol: number }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(expandedChordLine)) !== null) {
    const token = match[0];
    if (isChordToken(token)) {
      const visualCol = getVisualWidth(expandedChordLine.slice(0, match.index));
      const adjustedCol = Math.max(0, visualCol + chordOffset);
      chordMatches.push({ chord: token, visualCol: adjustedCol });
    }
  }

  if (chordMatches.length === 0) return expandedLyricLine;

  const clusters = getVisualClusters(expandedLyricLine);
  let merged = expandedLyricLine;

  // Pad trailing spaces when a chord sits past the end of the lyric text
  const maxVisualCol = chordMatches[chordMatches.length - 1].visualCol;
  if (maxVisualCol > clusters.length) {
    merged += ' '.repeat(maxVisualCol - clusters.length);
  }

  const paddedClusters = getVisualClusters(merged);

  // Insert from right to left so earlier string positions stay valid
  for (let i = chordMatches.length - 1; i >= 0; i--) {
    const { chord, visualCol } = chordMatches[i];
    const insertPos =
      visualCol < paddedClusters.length ? paddedClusters[visualCol].start : merged.length;
    merged = `${merged.slice(0, insertPos)}[${chord}]${merged.slice(insertPos)}`;
  }

  return merged;
}

const INLINE_SECTION_CHORD_REGEX =
  /^(\s*)(intro|outro|verse|chorus|pre-?chorus|bridge|interlude|instru(?:mental)?|solo|tag|hook|refrain)(?:\s+(\d+))?\s*([/:|][\s\S]*)$/i;

function wrapChordsPreservingSpacing(line: string): string {
  return line.replace(/\S+/g, (tok) => (isChordToken(tok) ? `[${tok}]` : tok));
}

/**
 * Converts plain-text "chords above lyrics" format into inline ChordPro format.
 * Preserves exact leading spaces, consecutive spaces, and empty lines between sections.
 * Supports Thai combining vowels/tone marks and inline section+chord lines like "Intro / A B /".
 */
export function convertPlainTextToChordPro(
  input: string,
  options: PlainTextConversionOptions = {}
): string {
  const tabSize = options.tabSize ?? 4;
  const lines = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const output: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const current = expandTabs(lines[i], tabSize);
    const trimmed = current.trim();

    if (!trimmed) {
      // Preserve empty lines verbatim
      output.push('');
      continue;
    }

    // Inline section header followed by chords, e.g. "Intro / A B / G#m C#m /"
    const inlineSectionMatch = INLINE_SECTION_CHORD_REGEX.exec(current);
    if (inlineSectionMatch) {
      const [, leading, rawLabel, num = '', rest] = inlineSectionMatch;
      const normalizedLabel = /^instru/i.test(rawLabel)
        ? 'Instrumental'
        : rawLabel.replace(/\bchorus\b/gi, 'Hook');
      const restContent = rest.replace(/^:\s*/, '');
      if (isChordOnlyLine(restContent)) {
        output.push(`[${num ? `${normalizedLabel} ${num}` : normalizedLabel}]`);
        output.push(`${leading}${wrapChordsPreservingSpacing(restContent)}`);
        continue;
      }
    }

    // Normalize bare section labels like "Chorus:" or "Verse 1" into [Chorus] / [Verse 1]
    if (/^(intro|outro|verse|chorus|pre-?chorus|bridge|interlude|instru(?:mental)?|solo|tag|hook|refrain)(\s*\d*)?:?$/i.test(trimmed)) {
      const cleanLabel = trimmed.replace(/:$/, '');
      const normalizedLabel = (/^instru/i.test(cleanLabel)
        ? cleanLabel.replace(/^instru(?!mental)/i, 'Instrumental')
        : cleanLabel
      ).replace(/\bchorus\b/gi, 'Hook');
      output.push(`[${normalizedLabel}]`);
      continue;
    }

    // Already bracketed section header
    if (/^\[[^\]]+\]$/.test(trimmed) && !isChordToken(trimmed.slice(1, -1))) {
      output.push(trimmed);
      continue;
    }

    if (isChordOnlyLine(current)) {
      const next = i + 1 < lines.length ? expandTabs(lines[i + 1], tabSize) : '';
      const nextTrimmed = next.trim();
      const nextIsSectionHeader =
        /^\[[^\]]+\]$/.test(nextTrimmed) && !isChordToken(nextTrimmed.slice(1, -1));

      if (
        nextTrimmed.length > 0 &&
        !isChordOnlyLine(next) &&
        !nextIsSectionHeader &&
        !nextTrimmed.includes('[')
      ) {
        output.push(mergeChordAndLyricLine(current, next, options));
        i += 1; // Consume the paired lyric line
      } else {
        // Standalone instrumental chord line: wrap each chord token while preserving exact spacing
        output.push(wrapChordsPreservingSpacing(current));
      }
      continue;
    }

    output.push(current);
  }

  return output.join('\n');
}
