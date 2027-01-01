import { describe, it, expect } from "vitest";
import { hasRingEffect, resistsForcedMove, pushEntity, fireTrapItem, RINGS } from "../items.js";
import { fireTrapPlayer } from "../traps.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { T } from "../utils.js";

describe("体幹の指輪 core_ring", () => {
  it("RINGS に定義されている", () => {
    const r = RINGS.find((x) => x.effect === "core_ring");
    expect(r).toBeTruthy();
    expect(r.name).toBe("体幹の指輪");
    expect(r.rarity).toBe("B");
  });

  it("resistsForcedMove は core_ring 装備時 true", () => {
    expect(resistsForcedMove({ rings: [] })).toBe(false);
    expect(resistsForcedMove({ rings: [{ effect: "core_ring" }] })).toBe(true);
    expect(hasRingEffect({ rings: [{ effect: "core_ring" }] }, "core_ring")).toBe(true);
  });

  it("pushEntity がプレイヤーを動かさない", () => {
    const map = Array.from({ length: 15 }, () => Array(20).fill(T.FLOOR));
    const dg = makeEmptyDg({ map, monsters: [], traps: [] });
    const p = makePlayer({ x: 5, y: 5, rings: [{ effect: "core_ring" }], hp: 30, maxHp: 30 });
    const ml = [];
    const res = pushEntity(dg, p.x, p.y, 1, 0, 5, ml, "player", p, p, null, 0);
    expect(p.x).toBe(5);
    expect(p.y).toBe(5);
    expect(res.blocked).toBe(true);
    expect(ml.some((m) => m.includes("体幹"))).toBe(true);
  });

  it("吹き飛ばしの罠（踏み・アイテム起動）でも体幹の指輪が防ぐ", () => {
    const trap = { id: "bt-core", name: "吹き飛ばしの罠", effect: "blowback_trap", x: 5, y: 5 };
    const dg1 = makeEmptyDg({ traps: [trap] });
    const p1 = makePlayer({ x: 5, y: 5, facing: { dx: 0, dy: -1 }, rings: [{ effect: "core_ring" }] });
    const ml1 = [];
    fireTrapPlayer(trap, p1, dg1, ml1);
    expect([p1.x, p1.y]).toEqual([5, 5]);
    expect(ml1.some((m) => m.includes("体幹"))).toBe(true);

    const dg2 = makeEmptyDg({ traps: [trap] });
    const p2 = makePlayer({ x: 5, y: 5, facing: { dx: 0, dy: -1 }, rings: [{ effect: "core_ring" }] });
    const ml2 = [];
    fireTrapItem(trap, { name: "石", type: "misc" }, dg2, 5, 5, ml2, new Set(), p2);
    expect([p2.x, p2.y]).toEqual([5, 5]);
    expect(ml2.some((m) => m.includes("体幹"))).toBe(true);
  });
});
