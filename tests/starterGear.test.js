import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { grantDungeonStarterGear, ITEMS } from "../items.js";

describe("grantDungeonStarterGear", () => {
  it("短剣と革の鎧を追加して装備する", () => {
    const p = { inventory: [], maxInventory: 30, weapon: null, armor: null };
    const r = grantDungeonStarterGear(p);
    expect(r.dagger?.name).toBe("短剣");
    expect(r.armor?.name).toBe("革の鎧");
    expect(p.weapon).toBe(r.dagger);
    expect(p.armor).toBe(r.armor);
    expect(p.inventory).toHaveLength(2);
    expect(p.inventory).toContain(r.dagger);
    expect(p.inventory).toContain(r.armor);
    expect(r.dagger).toMatchObject({ fullIdent: true, bcKnown: true });
    expect(r.armor).toMatchObject({ fullIdent: true, bcKnown: true });
    expect(r.dagger).not.toHaveProperty("blessed");
    expect(r.dagger).not.toHaveProperty("cursed");
    expect(r.armor).not.toHaveProperty("blessed");
    expect(r.armor).not.toHaveProperty("cursed");
  });

  it("満杯なら何も入らない", () => {
    const fillers = Array.from({ length: 30 }, (_, i) => ({ id: `f${i}`, name: "石" }));
    const p = { inventory: fillers, maxInventory: 30, weapon: null, armor: null };
    const r = grantDungeonStarterGear(p);
    expect(r.dagger).toBeNull();
    expect(r.armor).toBeNull();
    expect(p.weapon).toBeNull();
    expect(p.armor).toBeNull();
    expect(p.inventory).toHaveLength(30);
  });

  it("空き1なら短剣だけ入って装備する", () => {
    const fillers = Array.from({ length: 29 }, (_, i) => ({ id: `f${i}`, name: "石" }));
    const p = { inventory: fillers, maxInventory: 30, weapon: null, armor: null };
    const r = grantDungeonStarterGear(p);
    expect(r.dagger?.name).toBe("短剣");
    expect(r.armor).toBeNull();
    expect(p.weapon).toBe(r.dagger);
    expect(p.armor).toBeNull();
    expect(p.inventory).toHaveLength(30);
  });

  it("持ち込み装備があれば補給せず、数値最大の武器・防具と上から2個の指輪を装備する", () => {
    const lowWeapon = { id: "w1", type: "weapon", name: "弱い剣", atk: 10, plus: 0 };
    const highWeapon = { id: "w2", type: "weapon", name: "強い剣", atk: 8, plus: 3 };
    const lowArmor = { id: "a1", type: "armor", name: "弱い鎧", def: 4, plus: 0 };
    const highArmor = { id: "a2", type: "armor", name: "強い鎧", def: 5, plus: 2 };
    const ring1 = { id: "r1", type: "ring", name: "指輪1", effect: "ring1" };
    const ring2 = { id: "r2", type: "ring", name: "指輪2", effect: "ring2" };
    const ring3 = { id: "r3", type: "ring", name: "指輪3", effect: "ring3" };
    const p = {
      inventory: [lowWeapon, highWeapon, lowArmor, highArmor, ring1, ring2, ring3],
      maxInventory: 30, weapon: null, armor: null, rings: [],
    };

    const r = grantDungeonStarterGear(p);

    expect(r.dagger).toBeNull();
    expect(p.inventory).toHaveLength(7);
    expect(p.weapon).toBe(highWeapon);
    expect(p.armor).toBe(highArmor);
    expect(p.rings).toEqual([ring1, ring2]);
  });

  it("指輪だけの持ち込みでも補給装備を追加しない", () => {
    const ring = { id: "r1", type: "ring", name: "指輪", effect: "ring1" };
    const p = { inventory: [ring], maxInventory: 30, weapon: null, armor: null, rings: [] };

    const r = grantDungeonStarterGear(p);

    expect(r.dagger).toBeNull();
    expect(r.armor).toBeNull();
    expect(p.weapon).toBeNull();
    expect(p.armor).toBeNull();
    expect(p.rings).toEqual([ring]);
    expect(p.inventory).toHaveLength(1);
  });

  it("ITEMS に短剣・革の鎧が存在する", () => {
    expect(ITEMS.find((i) => i.name === "短剣")).toBeTruthy();
    expect(ITEMS.find((i) => i.name === "革の鎧")).toBeTruthy();
  });

  it("装備に化けたひとくいばこは自動装備せず、他に実装備がなければ短剣・革の鎧を補給する", () => {
    const mimicSword = {
      id: "ms1",
      type: "weapon",
      name: "伝説の剣",
      atk: 99,
      plus: 10,
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 3, name: "パンドラボックス", identified: true },
    };
    const mimicArmor = {
      id: "ma1",
      type: "armor",
      name: "伝説の鎧",
      def: 99,
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 2, name: "ミミック", identified: true },
    };
    const mimicRing = {
      id: "mr1",
      type: "ring",
      name: "力の指輪",
      effect: "power_ring",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: true },
    };

    const p1 = { inventory: [mimicSword, mimicArmor, mimicRing], maxInventory: 30, weapon: null, armor: null, rings: [] };
    const r1 = grantDungeonStarterGear(p1);
    expect(r1.dagger?.name).toBe("短剣");
    expect(r1.armor?.name).toBe("革の鎧");
    expect(p1.weapon).toBe(r1.dagger);
    expect(p1.armor).toBe(r1.armor);
    expect(p1.rings).toEqual([]);

    const realSword = { id: "rw1", type: "weapon", name: "鉄の剣", atk: 5, plus: 0 };
    const p2 = { inventory: [mimicSword, realSword], maxInventory: 30, weapon: null, armor: null, rings: [] };
    const r2 = grantDungeonStarterGear(p2);
    expect(r2.dagger).toBeNull();
    expect(p2.weapon).toBe(realSword);
  });

  it("持ち込み30個のときに初期食料が30個目を追い出さない配線になっている", () => {
    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain("if (p.inventory.length < (p.maxInventory || 30)) {\n      p.inventory.unshift(makeStarterFoodItem(favoriteFood));\n    }");
  });
});
