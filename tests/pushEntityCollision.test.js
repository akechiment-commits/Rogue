import { describe, expect, it, vi } from "vitest";
import { pushEntity, fireTrapItem } from "../items.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import "../monsters.js"; // registers monster runtime hooks

describe("pushEntity collision fixes", () => {
  it("固定ダメージのみ有効（fixedDamageOnly）なモンスターは壁激突で1ダメージに制限される", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 2, y: 2 });
    // x: 1, y: 2 is next to x: 0, which is T.WALL
    const metalMon = { id: "metal1", name: "アイアン", x: 1, y: 2, hp: 5, maxHp: 5, fixedDamageOnly: true, def: 0 };
    dg.monsters = [metalMon];
    const ml = [];

    pushEntity(dg, metalMon.x, metalMon.y, -1, 0, 5, ml, "monster", metalMon, p, null, 0);

    // 5ダメージではなく1ダメージ
    expect(metalMon.hp).toBe(4);
    expect(ml.some(m => m.includes("1ダメージ"))).toBe(true);
  });

  it("壁激突ダメージでキノコモンスターのカウンター胞子が発動する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 1, y: 1 });
    const mushroom = {
      id: "shroom1",
      name: "毒キノコ",
      baseKind: "mushroom",
      x: 1,
      y: 2,
      hp: 20,
      maxHp: 20,
      monLevel: 1,
      def: 0,
    };
    dg.monsters = [mushroom];
    const ml = [];

    pushEntity(dg, mushroom.x, mushroom.y, -1, 0, 5, ml, "monster", mushroom, p, null, 0);

    expect(mushroom.hp).toBe(15);
    expect(ml.some(m => m.includes("毒胞子を撒き散らした"))).toBe(true);
  });

  it("プレイヤーに吹き飛ばされて壁に激突した店主はプレイヤーに敵対する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 3, y: 2 });
    const shopkeeper = {
      id: "shopkeeper1",
      type: "shopkeeper",
      name: "店主",
      x: 1,
      y: 2,
      hp: 100,
      maxHp: 100,
      def: 0,
      state: "neutral",
    };
    dg.monsters = [shopkeeper];
    const ml = [];

    pushEntity(dg, shopkeeper.x, shopkeeper.y, -1, 0, 5, ml, "monster", shopkeeper, p, null, 0, null);

    expect(shopkeeper.hp).toBe(95);
    expect(shopkeeper.state).toBe("hostile");
    expect(ml.some(m => m.includes("店主が怒った！"))).toBe(true);
  });

  it("敵に吹き飛ばされて壁に激突した店主はその敵に対して報復を開始する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5 });
    const enemy = { id: "mage1", name: "風魔道士", x: 3, y: 2, hp: 50, maxHp: 50 };
    const shopkeeper = {
      id: "shopkeeper2",
      type: "shopkeeper",
      name: "店主",
      x: 1,
      y: 2,
      hp: 100,
      maxHp: 100,
      def: 0,
      state: "neutral",
    };
    dg.monsters = [enemy, shopkeeper];
    const ml = [];

    pushEntity(dg, shopkeeper.x, shopkeeper.y, -1, 0, 5, ml, "monster", shopkeeper, p, null, 0, enemy);

    expect(shopkeeper.hp).toBe(95);
    expect(shopkeeper._npcRetaliationTargetId).toBe(enemy.id);
  });

  it("吹き飛ばしの罠の壁激突でもキノコ胞子が発動する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5 });
    const mushroom = {
      id: "shroom2",
      name: "睡眠キノコ",
      baseKind: "mushroom",
      monLevel: 2,
      x: 1,
      y: 2,
      hp: 30,
      maxHp: 30,
      dir: { x: 1, y: 0 }, // Blowback direction will be -dx: -1, 0 -> hits wall at x=0
      def: 0,
    };
    const trap = { id: "trap1", name: "吹き飛ばしの罠", effect: "blowback_trap", x: 1, y: 2 };
    dg.monsters = [mushroom];
    dg.traps = [trap];
    const ml = [];

    fireTrapItem(trap, null, dg, mushroom.x, mushroom.y, ml, new Set(), p);

    expect(mushroom.hp).toBe(20);
    expect(ml.some(m => m.includes("睡眠胞子を撒き散らした"))).toBe(true);
  });

  it("吹き飛ばしで移動したプレイヤーと敵は移動封じが解ける", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 3, y: 3, immobileTurns: 5 });
    const mon = { id: "m1", name: "ゴブリン", x: 5, y: 3, hp: 30, maxHp: 30, immobileTurns: 4 };
    dg.monsters = [mon];
    const ml = [];

    pushEntity(dg, p.x, p.y, 0, 1, 2, ml, "player", p, p, null, 5);
    expect(p.y).toBe(5);
    expect(p.immobileTurns).toBe(0);

    pushEntity(dg, mon.x, mon.y, 1, 0, 2, ml, "monster", mon, p, null, 5);
    expect(mon.x).toBe(7);
    expect(mon.immobileTurns).toBe(0);
  });

  it("吹き飛ばしの魔方陣で飛ばされたプレイヤーが着地先の罠を踏む", async () => {
    const { monsterAI } = await import("../monsters.js");
    const dg = makeEmptyDg({
      rooms: [{ x: 1, y: 1, w: 12, h: 10 }],
      pentacles: [{ kind: "knockback_aura", name: "吹き飛ばしの魔方陣", x: 3, y: 3 }],
      traps: [{ id: "t1", name: "地雷", effect: "mine", x: 10, y: 5 }],
    });
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const mon = { id: "atk1", name: "ゴブリン", x: 4, y: 5, hp: 30, maxHp: 30, atk: 5, aware: true };
    dg.monsters = [mon];
    const fireTrapFn = vi.fn();
    const randSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      monsterAI(mon, dg, p, [], { attackOnly: true, fireTrapFn });
    } finally {
      randSpy.mockRestore();
    }
    expect(p.x).toBe(10);
    expect(fireTrapFn).toHaveBeenCalledWith(dg.traps[0], p, dg, expect.any(Array));
  });
});
