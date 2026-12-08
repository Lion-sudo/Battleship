/** Must mirror the server alphabet: no 0, O, 1, I or L. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;

const CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{5}$`);

export function isValidRoomCode(value: unknown): value is string {
  return typeof value === 'string' && CODE_PATTERN.test(value);
}

/** Trim and upper-case user input, then validate. Null means "not a code". */
export function normalizeRoomCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return isValidRoomCode(code) ? code : null;
}
