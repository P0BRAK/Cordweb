import type { SavedSongKey, Song } from '../types';

export interface ResolveSongKeyInput {
  playlistTransposeSteps?: number;
  urlKeyParam?: string | null;
  personalSavedKey?: SavedSongKey | null;
  song?: Pick<Song, 'defaultTransposeSteps'> | null;
}

export interface ResolvedSongKey {
  transposeSteps: number;
  source: 'playlist' | 'url' | 'personal' | 'global' | 'original';
}

/**
 * Resolves the initial transpose offset when opening a song:
 * 1. Playlist saved key (?playlist=...)
 * 2. Explicit URL query param (?key=...)
 * 3. User's personal saved key for this song
 * 4. Song's global default key (saved by admin)
 * 5. Original key (0)
 */
export function resolveInitialSongKey(input: ResolveSongKeyInput): ResolvedSongKey {
  if (input.playlistTransposeSteps !== undefined) {
    return {
      transposeSteps: input.playlistTransposeSteps,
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
      source: 'url',
    };
  }

  if (input.personalSavedKey) {
    return {
      transposeSteps: input.personalSavedKey.transposeSteps,
      source: 'personal',
    };
  }

  if (input.song && input.song.defaultTransposeSteps !== undefined) {
    return {
      transposeSteps: input.song.defaultTransposeSteps,
      source: 'global',
    };
  }

  return {
    transposeSteps: 0,
    source: 'original',
  };
}
