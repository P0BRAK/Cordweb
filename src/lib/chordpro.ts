import type { ChordSegment, ParsedSection, SectionKind } from '../types';
import { isChordToken, transposeChord } from './chords';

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
