export type SectionKind =
  | 'verse'
  | 'hook'
  | 'bridge'
  | 'intro'
  | 'outro'
  | 'other';

export type SpellingPreference = 'auto' | 'sharp' | 'flat';
export type LandscapeLayoutMode = 'sections' | 'phrases';
export type ViewMode = 'auto' | 'portrait' | 'sections' | 'phrases';
export type AlignmentMode = 'paired' | 'mono';

export interface Song {
  id: string;
  title: string;
  artist: string;
  originalKey: string;
  defaultTransposeSteps?: number;
  defaultSpelling?: SpellingPreference;
  content: string;
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
}

export interface SavedSongKey {
  songId: string;
  transposeSteps: number;
  spelling: SpellingPreference;
  updatedAt: number;
}

export interface PlaylistItem {
  songId: string;
  transposeSteps: number;
  note?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerName: string;
  isPublic: boolean;
  items: PlaylistItem[];
  createdAt: number;
  updatedAt: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  isAdmin: boolean;
}

export interface ChordSegment {
  chord?: string;
  lyric: string;
}

export interface ParsedLine {
  segments: ChordSegment[];
  isInstrumental: boolean;
  isEmpty: boolean;
}

export interface ParsedSection {
  id: string;
  title: string;
  kind: SectionKind;
  lines: ParsedLine[];
}

export interface PhraseRow {
  id: string;
  segments: ChordSegment[];
}
