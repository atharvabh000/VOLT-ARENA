export type ArenaMode = "ffa" | "duel";
export const roomCapacity = (mode: ArenaMode) => mode === "duel" ? 2 : 4;
export const roomCanStart = (count: number, mode: ArenaMode) => count >= 2 && count <= roomCapacity(mode);
export type PlayerPacket = { id: string; x: number; y: number; z: number; yaw: number; hp: number; kills: number; deaths: number; damage: number; pace: number; eye: number; recoil: number; sliding: number; reloading: number; seq: number };
export function validPlayerPacket(value: unknown): value is PlayerPacket {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return typeof p["id"] === "string" && ["x", "y", "z", "yaw", "hp", "kills", "deaths", "damage", "pace", "eye", "recoil", "sliding", "reloading", "seq"].every(key => typeof p[key] === "number" && Number.isFinite(p[key]))
    && Math.abs(p["x"] as number) <= 200 && Math.abs(p["z"] as number) <= 200 && (p["hp"] as number) >= 0 && (p["hp"] as number) <= 100;
}