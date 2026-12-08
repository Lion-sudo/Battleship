/**
 * Room codes are five characters from an alphabet that deliberately omits the
 * ambiguous glyphs 0, O, 1, I and L so a code can be read aloud or retyped
 * without guessing.
 */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;

const CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{5}$`);

/**
 * Allocate a code that `exists` does not already know about. The caller owns
 * uniqueness (the RoomManager checks its live map); this only retries.
 */
export function generateRoomCode(exists: (code: string) => boolean, random: () => number = Math.random): string {
  for (let attempt = 0; attempt < 1_000; attempt++) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
    }
    if (!exists(code)) return code;
  }
  throw new Error('Unable to allocate a unique room code');
}

/** True when the value is a syntactically valid room code (case-sensitive). */
export function isValidRoomCode(value: unknown): value is string {
  return typeof value === 'string' && CODE_PATTERN.test(value);
}

/** Trim and upper-case user input, then validate. Returns null when unusable. */
export function normalizeRoomCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return isValidRoomCode(code) ? code : null;
}
