import { describe, expect, it } from 'vitest';
import { resolveInitialSongKey } from './songKeyPrefs';

describe('resolveInitialSongKey', () => {
  const baseSong = { defaultTransposeSteps: 2 };
  const personal = {
    songId: 's1',
    transposeSteps: -3,
    updatedAt: 1000,
  };

  it('gives playlist saved key highest precedence', () => {
    const resolved = resolveInitialSongKey({
      playlistTransposeSteps: 5,
      urlKeyParam: '1',
      personalSavedKey: personal,
      song: baseSong,
    });
    expect(resolved.source).toBe('playlist');
    expect(resolved.transposeSteps).toBe(5);
  });

  it('gives explicit URL ?key= param precedence over personal and global defaults', () => {
    const resolved = resolveInitialSongKey({
      urlKeyParam: '-1',
      personalSavedKey: personal,
      song: baseSong,
    });
    expect(resolved.source).toBe('url');
    expect(resolved.transposeSteps).toBe(-1);
  });

  it('uses user personal saved key before global song default', () => {
    const resolved = resolveInitialSongKey({
      personalSavedKey: personal,
      song: baseSong,
    });
    expect(resolved).toEqual({
      transposeSteps: -3,
      source: 'personal',
    });
  });

  it('falls back to song global default when no personal key exists', () => {
    const resolved = resolveInitialSongKey({
      song: baseSong,
    });
    expect(resolved).toEqual({
      transposeSteps: 2,
      source: 'global',
    });
  });

  it('falls back to original key (0) when nothing is saved', () => {
    const resolved = resolveInitialSongKey({
      urlKeyParam: 'not-a-number',
      song: {},
    });
    expect(resolved).toEqual({
      transposeSteps: 0,
      source: 'original',
    });
  });
});
