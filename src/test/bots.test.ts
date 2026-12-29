import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The game file is untyped and browser-only, so the rules are checked on its source.
const src = readFileSync("src/game/VoltArena.ts", "utf8");

describe("bot identities", () => {
  it("uses the requested Indian names", () => {
    const names = /BOT_NAMES = (\[[^\]]+\])/.exec(src)?.[1] ?? "[]";
    expect(JSON.parse(names)).toEqual(["AYUSH", "RUDRA", "ANSH", "AARAV", "VIVAAN", "ARJUN", "KABIR", "DEV", "REYANSH", "ISHAAN"]);
  });
  it("gives a bot its look from its name, never at random", () => {
    const look = /botLook = \(j\) => \(\{[^\n]+/.exec(src)?.[0] ?? "random";
    expect(look).not.toMatch(/random|pick\(/);
    expect(src).toContain("s.look = botLook(cast[s.id])");
  });
});

describe("weapon roster", () => {
  it("lists exactly the requested guns", () => {
    const block = /GUNS = \[([\s\S]*?)\n  \],/.exec(src)?.[1] ?? "";
    const names = [...block.matchAll(/\["([^"]+)", "(\w+)"/g)].map((m) => `${m[2]}:${m[1]}`);
    expect(names).toEqual([
      "SMG:MP40", "SMG:UMP", "SMG:Thompson", "SMG:Skorpion", "SMG:MP5",
      "AR:AN94", "AR:AK47", "AR:XM8", "AR:ParaFAL",
      "Sniper:Kar98k", "Sniper:AWM", "Sniper:M82B",
      "Shotgun:M1887", "Shotgun:M1014", "Shotgun:Trogon", "Shotgun:MAG-7",
    ]);
  });
});
