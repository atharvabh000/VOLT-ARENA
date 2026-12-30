import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The game file is untyped and browser-only, so the rules are checked on its source.
const src = readFileSync("src/game/VoltArena.ts", "utf8");

describe("bot identities", () => {
  it("uses the requested Indian names", () => {
    const names = /BOT_NAMES = (\[[^\]]+\])/.exec(src)?.[1] ?? "[]";
    expect(JSON.parse(names)).toEqual(["AYUSH", "RUDRA", "ANSH", "AARAV", "VIVAAN", "ARJUN", "KABIR", "DEV", "REYANSH", "ISHAAN"]);
  });
  it("gives a bot the same look across matches", () => {
    const expr = /botLook = \(j\) => \(\{([^\n]+)\}\),/.exec(src)?.[1];
    if (!expr) throw new Error("Bot look rule missing");
    const botLook = new Function("j", "GEAR_NAMES", "FABRIC_NAMES", `return ({${expr}})`) as (j: number, gear: number[], fabric: number[]) => Record<string, number>;
    const gear = Array(9).fill(0) as number[];
    const fabric = Array(7).fill(0) as number[];
    const before = Array.from({ length: 10 }, (_, j) => botLook(j, gear, fabric));
    const after = Array.from({ length: 10 }, (_, j) => botLook(j, gear, fabric));
    expect(before).toEqual(after);
    expect(new Set(before.map((x) => JSON.stringify(x))).size).toBe(10);
    expect(before[0]).toEqual({operator:1,suit:0,trim:2,gear:3,fabric:0});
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
