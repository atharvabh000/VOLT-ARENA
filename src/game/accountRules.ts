export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validUsername(value: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(normalizeUsername(value));
}

export function accountAddress(username: string): string {
  return `${normalizeUsername(username)}@players.volt.invalid`;
}

export function multiplayerUnlocked(userId: string | null, profileId: string | null): boolean {
  return Boolean(userId && userId === profileId);
}