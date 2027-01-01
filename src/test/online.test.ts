import { describe, expect, it } from "vitest";
import { roomCapacity, roomCanStart, validPlayerPacket } from "../game/onlineRules";
describe("casual online rules", () => {
  it("duels allow two players and FFA four", () => {
    expect(roomCapacity("duel")).toBe(2);
    expect(roomCapacity("ffa")).toBe(4);
    expect(roomCanStart(3, "duel")).toBe(false);
    expect(roomCanStart(4, "ffa")).toBe(true);
  });
  it("requires an opponent before starting", () => {
    expect(roomCanStart(1, "ffa")).toBe(false);
    expect(roomCanStart(1, "duel")).toBe(false);
    expect(roomCanStart(2, "duel")).toBe(true);
  });
  it("rejects invalid remote player coordinates and health", () => {
    const packet = { id: "a", x: 0, y: 0, z: 0, yaw: 0, hp: 100, kills: 0, deaths: 0, damage: 0, pace: 0, eye: 1.76, recoil: 0, sliding: 0, reloading: 0, seq: 1 };
    expect(validPlayerPacket(packet)).toBe(true);
    expect(validPlayerPacket({ ...packet, hp: 101 })).toBe(false);
    expect(validPlayerPacket({ ...packet, x: Infinity })).toBe(false);
    expect(validPlayerPacket({ id: "a" })).toBe(false);
  });
});