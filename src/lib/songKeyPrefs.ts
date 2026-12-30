import type { SavedSongKey, Song, SpellingPreference } from '../types';

export interface ResolveSongKeyInput {
  playlistTransposeSteps?: number;
  urlKeyParam?: string | null;
  personalSavedKey?: SavedSongKey | null;
  song?: Pick<Song, 'defaultTransposeSteps' | 'defaultSpelling'> | null;
}

export interface ResolvedSongKey {
  transposeSteps: number;
  spelling: SpellingPreference;
  source: 'playlist' | 'url' | 'personal' | 'global' | 'original';
}

/**
 * Resolves the initial transpose offset and sharp/flat spelling when opening a song:
 * 1. Playlist saved key (?playlist=...)
 * 2. Explicit URL query param (?key=...)
 * 3. User's personal saved key for this song
 * 4. Song's global default key (saved by admin)
 * 5. Original key (0, 'auto')
 */
export function resolveInitialSongKey(input: ResolveSongKeyInput): ResolvedSongKey {
  if (input.playlistTransposeSteps !== undefined) {
    return {
      transposeSteps: input.playlistTransposeSteps,
      spelling: input.personalSavedKey?.spelling ?? input.song?.defaultSpelling ?? 'auto',
      source: 'playlist',
    };
  }

  if (
    input.urlKeyParam !== null &&
    input.urlKeyParam !== undefined &&
    input.urlKeyParam.trim() !== '' &&
    !Number.isNaN(Number(input.urlKeyParam))
  ) {
    return {
      transposeSteps: Math.round(Number(input.urlKeyParam)),
      spelling: input.personalSavedKey?.spelling ?? input.song?.defaultSpelling ?? 'auto',
      source: 'url',
    };
  }

  if (input.personalSavedKey) {
    return {
      transposeSteps: input.personalSavedKey.transposeSteps,
      spelling: input.personalSavedKey.spelling ?? 'auto',
      source: 'personal',
    };
  }

  if (
    input.song &&
    (input.song.defaultTransposeSteps !== undefined || input.song.defaultSpelling !== undefined)
  ) {
    return {
      transposeSteps: input.song.defaultTransposeSteps ?? 0,
      spelling: input.song.defaultSpelling ?? 'auto',
      source: 'global',
    };
  }

  return {
    transposeSteps: 0,
    spelling: 'auto',
    source: 'original',
  };
}
