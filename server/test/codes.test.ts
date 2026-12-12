import { describe, expect, it } from 'vitest';
import {
  ROOM_CODE_ALPHABET,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from '../src/multiplayer/codes.js';

describe('room codes', () => {
  it('generates unique five-character codes inside the safe alphabet', () => {
    const taken = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const code = generateRoomCode((candidate) => taken.has(candidate));
      expect(code).toHaveLength(5);
      expect([...code].every((char) => ROOM_CODE_ALPHABET.includes(char))).toBe(true);
      expect(taken.has(code)).toBe(false);
      taken.add(code);
    }
  });

  it('never contains the ambiguous characters 0, O, 1, I or L', () => {
    for (const char of ['0', 'O', '1', 'I', 'L']) {
      expect(ROOM_CODE_ALPHABET).not.toContain(char);
    }
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode(() => false);
      expect(code).not.toMatch(/[0O1IL]/);
    }
  });

  it('retries when a generated code is already taken', () => {
    // First draw always produces AAAAA, second produces AAAAA again only if the
    // exists check lies; the retry loop must reach a free code.
    let calls = 0;
    const code = generateRoomCode(() => {
      calls += 1;
      return calls === 1;
    });
    expect(code).toBeDefined();
    expect(calls).toBeGreaterThan(1);
  });

  it('rejects malformed codes', () => {
    expect(isValidRoomCode('ABCDE')).toBe(true);
    expect(isValidRoomCode('ABCD')).toBe(false);
    expect(isValidRoomCode('ABCDEF')).toBe(false);
    expect(isValidRoomCode('AB0DE')).toBe(false);
    expect(isValidRoomCode('ABcde')).toBe(false);
    expect(isValidRoomCode(12345)).toBe(false);
    expect(isValidRoomCode(null)).toBe(false);
    expect(isValidRoomCode(undefined)).toBe(false);
  });

  it('normalizes case and surrounding whitespace', () => {
    expect(normalizeRoomCode('  abcde ')).toBe('ABCDE');
    expect(normalizeRoomCode('ab0de')).toBeNull();
    expect(normalizeRoomCode(42)).toBeNull();
  });
});
