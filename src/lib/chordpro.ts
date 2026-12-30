import type { ChordSegment, ParsedLine, ParsedSection, PhraseRow, SectionKind } from '../types';
import { getVisualWidth, isChordToken, transposeChord } from './chords';

export function classifySectionKind(title: string): SectionKind {
  const lower = title.toLowerCase();
  if (lower.includes('hook') || lower.includes('chorus') || lower.includes('refrain')) {
    return 'hook';
  }
  if (lower.includes('bridge')) return 'bridge';
  if (lower.includes('intro')) return 'intro';
  if (lower.includes('outro') || lower.includes('ending') || lower.includes('coda')) {
    return 'outro';
  }
  if (lower.includes('verse')) return 'verse';
  return 'other';
}

const META_DIRECTIVES = new Set([
  'title', 't', 'subtitle', 'st', 'artist', 'a', 'key', 'tempo', 'capo',
  'time', 'duration', 'album', 'year', 'copyright', 'composer', 'lyricist',
]);

function parseInlineSegments(
  line: string,
  transposeSteps: number,
  preferFlats: boolean
): ChordSegment[] {
  const segments: ChordSegment[] = [];
  const regex = /\[([^\]]+)\]/g;
  let lastIndex = 0;
  let pendingChord: string | undefined;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    const textBefore = line.slice(lastIndex, match.index);
    if (textBefore.length > 0 || pendingChord !== undefined) {
      segments.push({ chord: pendingChord, lyric: textBefore });
      pendingChord = undefined;
    }

    const token = match[1].trim();
    if (isChordToken(token)) {
      pendingChord = transposeChord(token, transposeSteps, preferFlats);
    } else {
      // Non-chord bracketed note kept as lyric text
      segments.push({ lyric: `[${token}]` });
    }
    lastIndex = match.index + match[0].length;
  }

  const remaining = line.slice(lastIndex);
  if (remaining.length > 0 || pendingChord !== undefined) {
    segments.push({ chord: pendingChord, lyric: remaining });
  }

  return segments;
}

/**
 * Parses ChordPro text into structured, transposed sections ready for rendering.
 */
export function parseChordPro(
  content: string,
  transposeSteps = 0,
  preferFlats = false
): ParsedSection[] {
  const rawLines = content.replace(/\r\n/g, '\n').split('\n');
  const sections: ParsedSection[] = [];

  let currentSection: ParsedSection | null = null;
  let sectionCounter = 0;

  const ensureSection = (title = 'Song', kind?: SectionKind): ParsedSection => {
    if (!currentSection) {
      sectionCounter += 1;
      currentSection = {
        id: `section-${sectionCounter}`,
        title,
        kind: kind ?? classifySectionKind(title),
        lines: [],
      };
      sections.push(currentSection);
    }
    return currentSection;
  };

  const startSection = (title: string, forcedKind?: SectionKind) => {
    // Drop trailing empty lines from previous section
    if (currentSection) {
      while (
        currentSection.lines.length > 0 &&
        currentSection.lines[currentSection.lines.length - 1].isEmpty
      ) {
        currentSection.lines.pop();
      }
      if (currentSection.lines.length === 0) {
        const idx = sections.indexOf(currentSection);
        if (idx >= 0) sections.splice(idx, 1);
      }
    }
    sectionCounter += 1;
    const rawTitle = title.trim() || 'Section';
    const cleanTitle = rawTitle.replace(/\bchorus\b/gi, 'Hook');
    currentSection = {
      id: `section-${sectionCounter}`,
      title: cleanTitle,
      kind: forcedKind ?? classifySectionKind(cleanTitle),
      lines: [],
    };
    sections.push(currentSection);
  };

  const appendEmptyLine = () => {
    if (!currentSection || currentSection.lines.length === 0) return;
    currentSection.lines.push({ segments: [], isInstrumental: false, isEmpty: true });
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      appendEmptyLine();
      continue;
    }

    // ChordPro directive: {directive: value} or {directive}
    const directiveMatch = /^\{([a-zA-Z_]+)(?:\s*:\s*(.*))?\}$/.exec(trimmed);
    if (directiveMatch) {
      const name = directiveMatch[1].toLowerCase();
      const value = (directiveMatch[2] ?? '').trim();

      if (META_DIRECTIVES.has(name)) {
        continue;
      }
      if (name === 'soc' || name === 'start_of_chorus') {
        startSection(value || 'Hook', 'hook');
        continue;
      }
      if (name === 'sov' || name === 'start_of_verse') {
        startSection(value || 'Verse', 'verse');
        continue;
      }
      if (name === 'sob' || name === 'start_of_bridge') {
        startSection(value || 'Bridge', 'bridge');
        continue;
      }
      if (
        name === 'eoc' ||
        name === 'end_of_chorus' ||
        name === 'eov' ||
        name === 'end_of_verse' ||
        name === 'eob' ||
        name === 'end_of_bridge'
      ) {
        currentSection = null;
        continue;
      }
      if (name === 'c' || name === 'comment' || name === 'comment_italic') {
        if (value) startSection(value);
        continue;
      }
      continue;
    }

    // Standalone bracketed section header, e.g. [Verse 1], [Chorus], [Bridge]
    const headerMatch = /^\[([^\]]+)\]$/.exec(trimmed);
    if (headerMatch && !isChordToken(headerMatch[1])) {
      startSection(headerMatch[1]);
      continue;
    }

    const section = ensureSection('Verse', 'verse');
    const segments = parseInlineSegments(rawLine, transposeSteps, preferFlats);
    const hasChords = segments.some((s) => Boolean(s.chord));
    const lyricText = segments.map((s) => s.lyric).join('').replace(/[|\s/-]/g, '');
    const isInstrumental = hasChords && lyricText.length === 0;

    section.lines.push({
      segments,
      isInstrumental,
      isEmpty: false,
    });
  }

  // Final cleanup: trim trailing empty lines and remove empty sections
  return sections
    .map((sec) => {
      const lines = [...sec.lines];
      while (lines.length > 0 && lines[lines.length - 1].isEmpty) {
        lines.pop();
      }
      return { ...sec, lines };
    })
    .filter((sec) => sec.lines.length > 0);
}

/**
 * Formats a parsed line into exact 1:1 monospace stacked chord & lyric lines.
 * Uses Thai-aware visual column widths so combining vowels/tone marks never drift.
 * If two adjacent chords would collide, pads both lines by 1 space so nothing overlaps.
 */
export function formatLineToMonospacePair(
  line: ParsedLine
): { chordLine: string; lyricLine: string } {
  let chordLine = '';
  let lyricLine = '';
  let lyricVisualCol = 0;

  for (const seg of line.segments) {
    if (seg.chord) {
      const targetCol = Math.max(lyricVisualCol, chordLine.length);
      if (targetCol > chordLine.length) {
        chordLine += ' '.repeat(targetCol - chordLine.length);
      }
      if (targetCol > lyricVisualCol) {
        lyricLine += ' '.repeat(targetCol - lyricVisualCol);
        lyricVisualCol = targetCol;
      }
      chordLine += seg.chord;
      // Reserve at least 1 trailing space after a chord so the next chord cannot touch it
      chordLine += ' ';
    }

    if (seg.lyric) {
      lyricLine += seg.lyric;
      lyricVisualCol += getVisualWidth(seg.lyric);
    }
  }

  return {
    chordLine: chordLine.trimEnd(),
    lyricLine,
  };
}

/**
 * Splits a ParsedLine into clear, easy-to-read horizontal phrases for Landscape Phrase-Row mode.
 * - Prefers natural punctuation breaks (`,`, `;`, `.`, `!`, `?`, `—`, `|`, `/`)
 * - Never detaches a chord from the syllable right after it
 * - Never splits inside a word
 */
export function splitLineIntoPhrases(
  line: ParsedLine,
  maxChars = 34
): PhraseRow[] {
  if (line.isEmpty || line.segments.length === 0) {
    return [];
  }

  // Instrumental lines: keep slash/pipe barlines intact when wrapping long progressions
  if (line.isInstrumental) {
    const chordOnly = line.segments.filter((s) => s.chord);
    if (chordOnly.length <= 4) {
      return [{ id: 'p-0', segments: line.segments }];
    }

    const hasBarlines = line.segments.some((s) => /[\/|]/.test(s.lyric));
    if (hasBarlines) {
      const rows: PhraseRow[] = [];
      let current: ChordSegment[] = [];
      let chordCount = 0;

      for (const seg of line.segments) {
        current.push(seg);
        if (seg.chord) chordCount += 1;

        if (chordCount >= 4 && /[\/|]/.test(seg.lyric)) {
          rows.push({ id: `p-${rows.length}`, segments: current });
          current = [];
          chordCount = 0;
        }
      }

      if (current.length > 0) {
        rows.push({ id: `p-${rows.length}`, segments: current });
      }
      return rows;
    }

    const rows: PhraseRow[] = [];
    for (let i = 0; i < line.segments.length; i += 4) {
      rows.push({
        id: `p-${rows.length}`,
        segments: line.segments.slice(i, i + 4),
      });
    }
    return rows;
  }

  // Total lyric length check: short lines stay intact as one crisp phrase
  const totalLen = line.segments.reduce((sum, s) => sum + s.lyric.length, 0);
  const totalChords = line.segments.filter((s) => s.chord).length;
  if (totalLen <= maxChars && totalChords <= 4) {
    return [{ id: 'p-0', segments: line.segments }];
  }

  const phrases: ChordSegment[][] = [];
  let current: ChordSegment[] = [];
  let currentLen = 0;
  let currentChords = 0;

  const flush = () => {
    // Trim leading/trailing empty lyric whitespace on phrase boundaries
    while (current.length > 0 && !current[0].chord && !current[0].lyric.trim()) {
      current.shift();
    }
    if (current.length > 0) {
      const first = current[0];
      current[0] = { ...first, lyric: first.lyric.replace(/^\s+/, '') };
      const lastIdx = current.length - 1;
      const last = current[lastIdx];
      current[lastIdx] = { ...last, lyric: last.lyric.replace(/\s+$/, '') };

      const hasContent = current.some((s) => s.chord || s.lyric.trim().length > 0);
      if (hasContent) {
        phrases.push(current);
      }
    }
    current = [];
    currentLen = 0;
    currentChords = 0;
  };

  for (let i = 0; i < line.segments.length; i++) {
    const seg = line.segments[i];
    const lyric = seg.lyric;

    // Look for natural punctuation break inside this segment's lyric
    const punctBreakMatch = /^([\s\S]*?[,;.!?—|])(\s+)([\s\S]+)$/.exec(lyric);
    if (punctBreakMatch && currentLen + punctBreakMatch[1].length >= 10) {
      const [, before, , after] = punctBreakMatch;
      current.push({ chord: seg.chord, lyric: before });
      flush();
      // Remainder starts next phrase (without repeating the chord)
      if (after.trim().length > 0) {
        current.push({ lyric: after });
        currentLen += after.length;
      }
      continue;
    }

    // Check if adding this segment exceeds maxChars or chord density limit
    const segStartsWithWordBreak = /^\s/.test(lyric);
    const prevEndedWithSpace =
      current.length > 0 && /\s$/.test(current[current.length - 1].lyric);

    const shouldBreakBefore =
      current.length > 0 &&
      (currentLen >= maxChars ||
        (currentLen + lyric.length > maxChars + 8 && currentLen >= 16) ||
        (currentChords >= 3 && seg.chord && currentLen >= 16));

    // Only break BEFORE this segment if we are cleanly between words (never mid-word)
    if (shouldBreakBefore && (segStartsWithWordBreak || prevEndedWithSpace)) {
      flush();
    }

    // If this segment pushes past maxChars (or chord density) and contains a space,
    // break cleanly at the space boundary without detaching the chord from its syllable.
    if (
      (currentLen + lyric.length > maxChars || (currentChords >= 3 && seg.chord)) &&
      lyric.includes(' ') &&
      currentLen >= 8
    ) {
      const spaceTarget = Math.max(0, maxChars - currentLen);
      const beforeTarget = lyric.lastIndexOf(' ', spaceTarget);
      const afterTarget = lyric.indexOf(' ', spaceTarget);
      const splitIdx =
        beforeTarget > 0 && currentLen + beforeTarget >= 10
          ? beforeTarget
          : afterTarget > 0
          ? afterTarget
          : beforeTarget >= 0
          ? beforeTarget
          : -1;

      if (splitIdx === 0) {
        flush();
        const right = lyric.slice(1);
        if (right.length > 0 || seg.chord) {
          current.push({ chord: seg.chord, lyric: right });
          currentLen += right.length;
          if (seg.chord) currentChords += 1;
        }
        continue;
      }

      if (splitIdx > 0) {
        const left = lyric.slice(0, splitIdx);
        const right = lyric.slice(splitIdx + 1);
        current.push({ chord: seg.chord, lyric: left });
        flush();
        if (right.length > 0) {
          current.push({ lyric: right });
          currentLen += right.length;
        }
        continue;
      }
    }

    current.push(seg);
    currentLen += lyric.length;
    if (seg.chord) currentChords += 1;
  }

  flush();

  // Merge a tiny trailing orphan phrase (<= 1 word and no chord) back into the previous phrase
  if (phrases.length > 1) {
    const last = phrases[phrases.length - 1];
    const lastText = last.map((s) => s.lyric).join('').trim();
    const lastHasChord = last.some((s) => Boolean(s.chord));
    if (!lastHasChord && lastText.length <= 8) {
      const prev = phrases[phrases.length - 2];
      prev.push({ lyric: ` ${lastText}` });
      phrases.pop();
    }
  }

  return phrases.map((segments, idx) => ({
    id: `p-${idx}`,
    segments,
  }));
}
