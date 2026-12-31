import { describe, expect, it } from "vitest";
import { accountAddress, validUsername, multiplayerUnlocked } from "../game/accountRules";

describe("player account rules", () => {
  it("uses the same username credentials on any device", () => {
    expect(accountAddress(" Atharva_1 ")).toBe("atharva_1@players.volt.invalid");
    expect(accountAddress("ATHARVA_1")).toBe(accountAddress("atharva_1"));
  });
  it("accepts only supported unique username format", () => {
    expect(validUsername("atharva_1")).toBe(true);
    expect(validUsername("ab")).toBe(false);
    expect(validUsername("atharva pal")).toBe(false);
  });
  it("locks multiplayer without a signed-in matching profile", () => {
    expect(multiplayerUnlocked(null, null)).toBe(false);
    expect(multiplayerUnlocked("player-1", null)).toBe(false);
    expect(multiplayerUnlocked("player-1", "player-2")).toBe(false);
    expect(multiplayerUnlocked("player-1", "player-1")).toBe(true);
  });
});