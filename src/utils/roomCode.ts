const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

export function isValidRoomCode(value: string): boolean {
  return ROOM_CODE_PATTERN.test(value);
}
