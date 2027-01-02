import { describe, it, expect } from "vitest";
import { fireTrapPlayer } from "../traps.js";
import { fireTrapItem, applyRockfallEffect, isPlayerFloating, placeItemAt, removeTrap, runMineExplosion, mineExplosionPending, fireTrapArrowFromFacing, multiplyRoomMonsters, unidentPlayerItems, TRAPS, trapStepBreakChance, maybeKatanaToSoboro, maybeLongswordToSoboro, SOBURO_T, makePoisonArrow, shootArrow } from "../items.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { T, MW, MH } from "../utils.js";
import { MONS, makeMonsterFromBase } from "../monsters.js";
import { vi } from "vitest";
import { drainAnims } from "../animEvents.js";

describe("fireTrapPlayer mp_absorb_trap", () => {
  it("プレイヤーのMPが5減る", () => {
    const p = makePlayer({ mp: 20, maxMp: 30 });
    const dg = makeEmptyDg();
    const trap = { effect: "mp_absorb_trap", name: "MP吸収の罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.mp).toBe(15);
    expect(ml.some(m => m.includes("MPが5吸い取られた"))).toBe(true);
  });
});

describe("fireTrapPlayer", () => {
  it.each([["rot_trap", "腐敗"], ["watergun_trap", "水"]])("%sで床・所持品のヤバイ食料が崩れる", (effect, cause) => {
    const food = { type: "food", name: "ヤバイパン", yabai: true, rotten: true };
    const floorTrap = { effect, name: "床への罠", x: 8, y: 5, id: "food-trap", permanent: true };
    const playerTrap = { effect, name: "所持品への罠", x: 5, y: 5, id: "player-trap", permanent: true };
    const held = { ...food };
    const p = makePlayer({ x: 5, y: 5, inventory: [held] });
    const dg = makeEmptyDg({ traps: [floorTrap, playerTrap] });
    const ml = [];

    placeItemAt(dg, 8, 5, food, ml, new Set(), 0, p);
    fireTrapPlayer(playerTrap, p, dg, ml);

    expect(dg.items).toEqual([]);
    expect(p.inventory).toEqual([]);
    expect(ml.filter(message => message.includes(`ヤバイパンが${cause}で崩れて消滅した`))).toHaveLength(2);
  });

  it("腐敗の罠は焦げた食料を元の状態に戻す", () => {
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const food = {
        type: "food", name: "焦げた癒しのパン", _foodBase: "パン", _foodEfLabel: "癒しの",
        effect: "heal_food", cooked: true, burnt: true, value: 21,
      };
      const p = makePlayer({ x: 5, y: 5, inventory: [food] });
      const trap = { effect: "rot_trap", name: "腐敗の罠", x: 5, y: 5, id: "rot-burnt" };
      const messages = [];

      fireTrapPlayer(trap, p, makeEmptyDg(), messages);

      expect(food).toMatchObject({ name: "癒しのパン", effect: "heal_food", value: 35 });
      expect(food.burnt).toBeUndefined();
      expect(messages.some(message => message.includes("焦げが取れて元に戻った"))).toBe(true);
    } finally {
      randomSpy.mockRestore();
    }
  });

  it("吹き飛ばしの罠はプレイヤーのスライド演出を発行する", () => {
    drainAnims();
    const p = makePlayer({ x: 5, y: 5, facing: { dx: 1, dy: 0 } });
    const dg = makeEmptyDg();
    const trap = { effect: "blowback_trap", name: "吹き飛ばしの罠", x: 5, y: 5, id: "blowback" };
    fireTrapPlayer(trap, p, dg, []);
    const ev = drainAnims().find(e => e.type === "playerKnockback");
    expect(ev).toMatchObject({ fromX: 5, fromY: 5, toX: 0, toY: 5, dx: -1, dy: 0 });
  });

  it("吹き飛ばしで倒れた敵は通常のドロップを落とす", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const runnerBase = MONS.find((monster) => monster.subtype === "runner");
    const runner = makeMonsterFromBase(runnerBase, 1, 4, 5);
    runner.hp = 1;
    const p = makePlayer({ x: 5, y: 5, facing: { dx: 1, dy: 0 } });
    const dg = makeEmptyDg({ monsters: [runner] });
    const ml = [];
    const trap = { effect: "blowback_trap", name: "吹き飛ばしの罠", x: 5, y: 5, id: "blowback-drop" };

    fireTrapPlayer(trap, p, dg, ml);

    expect(dg.monsters).not.toContain(runner);
    expect(dg.items.length).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });

  it("投擲物で吹き飛ばされて倒れた敵も通常のドロップを落とす", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const runnerBase = MONS.find((monster) => monster.subtype === "runner");
    const runner = makeMonsterFromBase(runnerBase, 1, 5, 5);
    runner.hp = 1;
    runner.dir = { x: 1, y: 0 };
    const dg = makeEmptyDg({ monsters: [runner] });
    const p = makePlayer({ x: 1, y: 1 });
    const ml = [];
    const trap = { effect: "blowback_trap", name: "吹き飛ばしの罠", x: 5, y: 5, id: "blowback-item-drop" };

    fireTrapItem(trap, { name: "石", type: "misc" }, dg, 5, 5, ml, new Set(), p);

    expect(dg.monsters).not.toContain(runner);
    expect(dg.items.length).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });

  it("鈍足の罠でプレイヤーが鈍足になる", () => {
    const p = makePlayer();
    const dg = makeEmptyDg();
    const trap = { effect: "slow_trap", name: "鈍足の罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.slowTurns).toBe(10);
    expect(trap.revealed).toBe(true);
    expect(ml.some(m => m.includes("鈍足"))).toBe(true);
  });

  it("耐鈍足の防具で鈍足の罠を防げる", () => {
    const armor = { name: "鉄の鎧", type: "armor", ability: "slow_proof" };
    const p = makePlayer({ armor });
    const dg = makeEmptyDg();
    const trap = { effect: "slow_trap", name: "鈍足の罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.slowTurns).toBeUndefined();
    expect(ml.some(m => m.includes("耐鈍足"))).toBe(true);
  });

  it("空腹の罠で満腹度が10%減る", () => {
    const p = makePlayer({ hunger: 80, maxHunger: 100 });
    const dg = makeEmptyDg();
    const trap = { effect: "hunger_trap", name: "空腹の罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.hunger).toBe(70);
  });

  it("錆びの罠で武器の強化値が下がる", () => {
    const sword = { name: "短剣", type: "weapon", plus: 2 };
    const p = makePlayer({ weapon: sword, inventory: [sword] });
    const dg = makeEmptyDg();
    const trap = { effect: "rust", name: "錆びの罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(sword.plus).toBe(1);
    expect(ml.some(m => m.includes("錆び"))).toBe(true);
  });

  it("油膜付き装備は錆を防ぎ、3回目で油膜が消える", () => {
    const sword = { name: "短剣", type: "weapon", plus: 2, ability: "oil_proof", oilProofUses: 1 };
    const p = makePlayer({ weapon: sword, inventory: [sword] });
    const dg = makeEmptyDg();
    const trap = { effect: "rust", name: "錆びの罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(sword.plus).toBe(2);
    expect(sword.ability).toBeUndefined();
    expect(ml.some(m => m.includes("油膜が錆を防いだ"))).toBe(true);
  });

  it("地雷を踏んでも爆発前は壊れず pending に登録される", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const trap = { effect: "explode", name: "地雷", x: 5, y: 5, id: "t1" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    const origRandom = Math.random;
    Math.random = () => 0.1;
    try {
      const result = fireTrapPlayer(trap, p, dg, ml);
      expect(result).toBe("deferred_explosion");
      expect(dg.traps).toHaveLength(1);
      expect(dg._pendingMineExplosion?.trapId).toBe("t1");
      expect(ml.some(m => m.includes("壊れた"))).toBe(false);
    } finally {
      Math.random = origRandom;
    }
  });

  it("地雷の爆発後25%未満なら残る", () => {
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const trap = { effect: "explode", name: "地雷", x: 5, y: 5, id: "t1" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    const origRandom = Math.random;
    Math.random = () => 0.99;
    try {
      runMineExplosion(dg, mineExplosionPending(trap), p, ml, () => {});
      expect(dg.traps).toHaveLength(1);
      expect(ml.some(m => m.includes("壊れた"))).toBe(false);
    } finally {
      Math.random = origRandom;
    }
  });

  it("地雷の爆発後25%以上で壊れる", () => {
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const trap = { effect: "explode", name: "地雷", x: 5, y: 5, id: "t1" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    const origRandom = Math.random;
    Math.random = () => 0.1;
    try {
      runMineExplosion(dg, mineExplosionPending(trap), p, ml, () => {});
      expect(dg.traps).toHaveLength(0);
      expect(ml.some(m => m.includes("壊れた"))).toBe(true);
    } finally {
      Math.random = origRandom;
    }
  });

  it("誘爆した地雷も爆発後25%未満なら残る", () => {
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const center = { effect: "explode", name: "地雷", x: 5, y: 5, id: "t0" };
    const chained = { effect: "explode", name: "地雷", x: 6, y: 5, id: "t1" };
    const dg = makeEmptyDg({ traps: [center, chained] });
    const ml = [];
    const origRandom = Math.random;
    Math.random = () => 0.99;
    try {
      runMineExplosion(dg, mineExplosionPending(center), p, ml, () => {});
      expect(dg.traps.some(t => t.id === "t1")).toBe(true);
      expect(ml.some(m => m.includes("誘爆"))).toBe(true);
      expect(ml.some(m => m.includes("壊れた"))).toBe(false);
    } finally {
      Math.random = origRandom;
    }
  });

  it("投げ命中の地雷も爆発後に破壊判定する", () => {
    const p = makePlayer({ x: 1, y: 1, hp: 100, maxHp: 100 });
    const trap = { effect: "explode", name: "地雷", x: 5, y: 5, id: "t1" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    const origRandom = Math.random;
    Math.random = () => 0.1;
    try {
      const r = fireTrapItem(trap, { name: "石", type: "misc" }, dg, 5, 5, ml, new Set(), p);
      expect(r).toBe("destroyed");
      expect(dg.traps).toHaveLength(0);
      expect(ml.some(m => m.includes("壊れた"))).toBe(true);
    } finally {
      Math.random = origRandom;
    }
  });

  it("地雷を直接起動した杖は消滅して床に残らない", () => {
    const p = makePlayer({ x: 1, y: 1, hp: 100, maxHp: 100 });
    const wand = { name: "テレポートの杖", type: "wand", tile: 24, id: "wand1" };
    const trap = { effect: "explode", name: "地雷", x: 5, y: 5, id: "t2" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    const origRandom = Math.random;
    Math.random = () => 0.1;
    try {
      placeItemAt(dg, 5, 5, wand, ml, new Set(), 0, p);
      expect(dg.items).not.toContain(wand);
      expect(dg.items.some(it => it.id === "wand1")).toBe(false);
      expect(ml.some(m => m.includes("テレポートの杖は爆発で消し飛んだ！"))).toBe(true);
    } finally {
      Math.random = origRandom;
    }
  });

  it("床にあるアイテムが直接地雷を起動した場合も消滅する", () => {
    const p = makePlayer({ x: 1, y: 1, hp: 100, maxHp: 100 });
    const wand = { name: "転送の杖", type: "wand", tile: 24, id: "wand2", x: 5, y: 5 };
    const trap = { effect: "explode", name: "地雷", x: 5, y: 5, id: "t3" };
    const dg = makeEmptyDg({ traps: [trap], items: [wand] });
    const ml = [];
    const origRandom = Math.random;
    Math.random = () => 0.1;
    try {
      const r = fireTrapItem(trap, wand, dg, 5, 5, ml, new Set(), p);
      expect(r).toBe("destroyed");
      expect(dg.items).not.toContain(wand);
    } finally {
      Math.random = origRandom;
    }
  });

  it("落とし穴の罠は pitfall を返す", () => {
    const p = makePlayer();
    const dg = makeEmptyDg();
    const trap = { effect: "pitfall", name: "落とし穴", x: 5, y: 5, id: "t1" };
    const ml = [];
    const result = fireTrapPlayer(trap, p, dg, ml);
    expect(result).toBe("pitfall");
  });

  it("眠りの罠を踏むと起動するが、バリアで眠りを防げる", () => {
    const p = makePlayer({ x: 5, y: 5, barrier: 1 });
    const trap = { effect: "sleep", name: "眠りの罠", x: 5, y: 5, id: "sleep", permanent: true };
    const dg = makeEmptyDg({ traps: [trap] });
    fireTrapPlayer(trap, p, dg, []);
    expect(trap.revealed).toBe(true);
    expect(p.barrier).toBe(0);
    expect(p.sleepTurns || 0).toBe(0);
  });

  it("道具で起動した落とし穴はバリア持ちの敵を落とさない", () => {
    const enemy = { id: "enemy", name: "敵", x: 5, y: 5, hp: 100, barrier: 1 };
    const trap = { effect: "pitfall", name: "落とし穴", x: 5, y: 5, id: "pitfall", permanent: true };
    const dg = makeEmptyDg({ monsters: [enemy], traps: [trap] });
    const item = { name: "杖", type: "wand" };
    expect(fireTrapItem(trap, item, dg, 5, 5, [], new Set())).toBe("destroyed");
    expect(dg.monsters).toContain(enemy);
    expect(enemy.barrier).toBe(0);
  });
});

describe("fireTrapItem mp_absorb_trap", () => {
  it("モンスターが封印状態になる", () => {
    const p = makePlayer({ x: 1, y: 1, mp: 20 });
    const mon = { name: "スライム", hp: 10, x: 5, y: 5 };
    const dg = makeEmptyDg({ monsters: [mon] });
    const trap = { effect: "mp_absorb_trap", name: "MP吸収の罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapItem(trap, { name: "石", type: "misc" }, dg, 5, 5, ml, new Set(), p);
    expect(mon.sealed).toBe(true);
    expect(p.mp).toBe(20);
    expect(ml.some(m => m.includes("特技が封印された"))).toBe(true);
  });
});

describe("fireTrapItem rockfall", () => {
  it("落石の罠でモンスターが倒れたときメッセージを出す", () => {
    const p = makePlayer();
    const mon = { name: "スライム", hp: 10, maxHp: 10, x: 5, y: 5 };
    const dg = makeEmptyDg({ monsters: [mon] });
    const trap = { effect: "rockfall", name: "落石の罠", x: 5, y: 5, id: "t1" };
    const ml = [];
    fireTrapItem(trap, { name: "石", type: "misc" }, dg, 5, 5, ml, new Set(), p);
    expect(dg.monsters).toHaveLength(0);
    expect(ml.some(m => m.includes("スライムは落石の罠で倒れた！（経験値なし）"))).toBe(true);
  });

  it.each([[0.5, "石"], [0.01, "右"]])("落石の罠で対象がいないとき乱数%sでは%sが罠の近くに落ちる", (randomValue, expectedName) => {
    const p = makePlayer({ x: 1, y: 1 });
    const trap = { effect: "rockfall", name: "落石の罠", x: 5, y: 5, id: "t1" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    const random = vi.spyOn(Math, "random").mockReturnValue(randomValue);
    try {
      fireTrapItem(trap, { name: "薬", type: "potion" }, dg, 5, 5, ml, new Set(["t1"]), p);
    } finally {
      random.mockRestore();
    }
    expect(dg.items).toHaveLength(1);
    const stone = dg.items[0];
    expect(stone.name).toBe(expectedName);
    expect(stone.x === 5 && stone.y === 5).toBe(false);
    expect(Math.abs(stone.x - 5) + Math.abs(stone.y - 5)).toBeLessThanOrEqual(2);
    expect(ml.some(m => m.includes("転がった"))).toBe(true);
  });
});

describe("arrow trap facing", () => {
  it("permanent指定なら破損抽選に当選しても残る", () => {
    const map = Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR));
    const p = makePlayer({ x: 10, y: 10, hp: 50, maxHp: 50, facing: { dx: 0, dy: 1 } });
    const trap = { effect: "arrow_trap", name: "矢の罠", x: 10, y: 10, id: "tutorial-arrow", permanent: true };
    const dg = makeEmptyDg({ map, traps: [trap], monsters: [] });
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      fireTrapPlayer(trap, p, dg, []);
      expect(trap.revealed).toBe(true);
      expect(dg.traps).toContain(trap);
    } finally {
      randomSpy.mockRestore();
    }
  });

  it("矢がプレイヤー正面から飛んできて命中する", () => {
    /* 床全面。プレイヤーは下向き → 南の壁相当から北へ矢が来る */
    const map = Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR));
    for (let x = 0; x < MW; x++) map[MH - 1][x] = T.WALL;
    const p = makePlayer({ x: 10, y: 10, hp: 50, maxHp: 50, facing: { dx: 0, dy: 1 } });
    const trap = { effect: "arrow_trap", name: "矢の罠", x: 10, y: 10, id: "at1" };
    const dg = makeEmptyDg({ map, traps: [trap], monsters: [] });
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.hp).toBeLessThan(50);
    expect(ml.some((m) => m.includes("矢が命中") || m.includes("命中"))).toBe(true);
  });

  it("正面の敵に矢が当たる（プレイヤーより先）", () => {
    const map = Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR));
    for (let x = 0; x < MW; x++) map[0][x] = T.WALL;
    const p = makePlayer({ x: 10, y: 10, hp: 50, maxHp: 50, facing: { dx: 0, dy: -1 } });
    const mon = { id: "m1", name: "的", x: 10, y: 5, hp: 20, maxHp: 20, atk: 1 };
    const trap = { effect: "arrow_trap", name: "矢の罠", x: 10, y: 10, id: "at2" };
    const dg = makeEmptyDg({ map, traps: [trap], monsters: [mon] });
    const ml = [];
    fireTrapArrowFromFacing(trap, p, dg, ml, { poison: false });
    expect(p.hp).toBe(50);
    expect(mon.hp).toBeLessThan(20);
  });

  it("強矢の罠は通常矢より大きなダメージになる", () => {
    const map = Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR));
    for (let x = 0; x < MW; x++) map[MH - 1][x] = T.WALL;
    const p = makePlayer({ x: 10, y: 10, hp: 100, maxHp: 100, facing: { dx: 0, dy: 1 } });
    const trap = { effect: "strong_arrow", name: "強矢の罠", x: 10, y: 10, id: "sa1" };
    const dg = makeEmptyDg({ map, traps: [trap], monsters: [] });
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    /* base 8 + rng(2,6) => 10..14 vs 通常矢 max 約7 */
    expect(p.hp).toBeLessThanOrEqual(90);
    expect(p.hp).toBeGreaterThanOrEqual(86);
    expect(ml.some((m) => m.includes("強矢"))).toBe(true);
  });

  it("壊した強矢の罠から強矢が散らばる", () => {
    const trap = { effect: "strong_arrow", name: "強矢の罠", x: 5, y: 5, id: "sa2", ammoStock: 3 };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    removeTrap(dg, trap, ml, { message: "壊れた" });
    expect(dg.items).toHaveLength(1);
    expect(dg.items[0].name).toBe("強矢");
    expect(dg.items[0].strong).toBe(true);
    expect(dg.items[0].count).toBe(3);
  });
});

describe("new weird traps", () => {
  it("浮遊の罠で floatTurns が付く", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg();
    const trap = { effect: "float_trap", name: "浮遊の罠", x: 5, y: 5, id: "f1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.floatTurns).toBe(30);
    expect(isPlayerFloating(p, dg)).toBe(true);
  });

  it("浮遊中は直接操作で罠を起動しても回避し、効果を受けない", () => {
    const p = makePlayer({ x: 5, y: 5, floatTurns: 12, hp: 100 });
    const dg = makeEmptyDg();
    const trap = { effect: "strong_arrow", name: "強矢の罠", x: 5, y: 5, id: "float-proof", revealed: true };
    const ml = [];

    const result = fireTrapPlayer(trap, p, dg, ml);

    expect(result).toBe("avoided_float");
    expect(p.hp).toBe(100);
    expect(ml).toContain("浮遊しているので強矢の罠を回避した！");
    expect(trap.revealed).toBe(true);
  });

  it("油まみれの罠で oilyTurns が30付く", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg();
    const trap = { effect: "oil_trap", name: "油まみれの罠", x: 5, y: 5, id: "o1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.oilyTurns).toBe(50);
  });

  it("未識別の罠は識別済み1つだけ剥がす", () => {
    const pot = { name: "回復薬", type: "potion", effect: "heal", fullIdent: true, bcKnown: true };
    const scroll = { name: "テレポートの巻物", type: "scroll", effect: "teleport", fullIdent: true, bcKnown: true };
    const p = makePlayer({ x: 5, y: 5, inventory: [pot, scroll] });
    const ident = new Set(["p:heal", "s:teleport"]);
    const dg = makeEmptyDg();
    const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "u1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml, null, null, { ident });
    expect(ident.size).toBe(1);
    const unidentCount = [pot, scroll].filter((i) => !i.fullIdent && !i.bcKnown).length;
    expect(unidentCount).toBe(1);
  });

  it("敵が油まみれの罠を踏むと oilyTurns が付く", () => {
    const p = makePlayer({ x: 1, y: 1 });
    const mon = { id: "m1", name: "敵", x: 5, y: 5, hp: 10 };
    const trap = { effect: "oil_trap", name: "油まみれの罠", x: 5, y: 5, id: "o2" };
    const dg = makeEmptyDg({ traps: [trap], monsters: [mon] });
    const ml = [];
    fireTrapItem(trap, { name: "石", type: "arrow" }, dg, 5, 5, ml, new Set(), p);
    expect(mon.oilyTurns).toBe(100);
  });

  it("敵が浮遊の罠を踏むとボスにも floatTurns が付く", () => {
    const p = makePlayer({ x: 1, y: 1 });
    const mon = { id: "m1", name: "敵", x: 5, y: 5, hp: 10 };
    const boss = { id: "b1", name: "ボス", x: 6, y: 6, hp: 100, isBoss: true };
    const trap = { effect: "float_trap", name: "浮遊の罠", x: 5, y: 5, id: "f2" };
    const trapB = { effect: "float_trap", name: "浮遊の罠", x: 6, y: 6, id: "f3" };
    const dg = makeEmptyDg({ traps: [trap, trapB], monsters: [mon, boss] });
    const ml = [];
    fireTrapItem(trap, { name: "石", type: "arrow" }, dg, 5, 5, ml, new Set(), p);
    fireTrapItem(trapB, { name: "石", type: "arrow" }, dg, 6, 6, ml, new Set(), p);
    expect(mon.floatTurns).toBe(30);
    expect(boss.floatTurns).toBe(10);
  });

  it("未識別の罠を敵が踏むと混乱する", () => {
    const p = makePlayer({ x: 1, y: 1 });
    const mon = { id: "m1", name: "敵", x: 5, y: 5, hp: 10 };
    const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "u2" };
    const dg = makeEmptyDg({ traps: [trap], monsters: [mon] });
    const ml = [];
    fireTrapItem(trap, { name: "石", type: "arrow" }, dg, 5, 5, ml, new Set(), p);
    expect(mon.confusedTurns).toBe(20);
  });

  it("落ちたアイテムで未識別の罠が作動するとそのアイテムが未識別になる", () => {
    const p = makePlayer({ x: 1, y: 1 });
    const pot = { name: "回復薬", type: "potion", effect: "heal", fullIdent: true, bcKnown: true, tile: 16 };
    const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "u3" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ident = new Set(["p:heal"]);
    const ml = [];
    fireTrapItem(trap, pot, dg, 5, 5, ml, new Set(), p, (it) => it.name, null, ident);
    expect(pot.fullIdent).toBe(false);
    expect(pot.bcKnown).toBe(false);
    expect(ident.has("p:heal")).toBe(false);
    expect(ml.some((m) => m.includes("未識別になった"))).toBe(true);
  });

  it("落ちた武器は種別未識別がなくても祝呪既知が落ちる", () => {
    const p = makePlayer({ x: 1, y: 1 });
    const weapon = { name: "ロングソード", type: "weapon", atk: 5, fullIdent: true, bcKnown: true, blessed: true, tile: 20 };
    const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "u4" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    fireTrapItem(trap, weapon, dg, 5, 5, ml, new Set(), p, (it) => it.name, null, new Set());
    expect(weapon.fullIdent).toBe(false);
    expect(weapon.bcKnown).toBe(false);
    expect(weapon.blessed).toBe(true);
    expect(ml.some((m) => m.includes("未識別になった"))).toBe(true);
  });

  it("落ちた食料も祝呪既知が落ちる", () => {
    const p = makePlayer({ x: 1, y: 1 });
    const food = { name: "大きな肉", type: "food", value: 30, fullIdent: true, bcKnown: true, blessed: true, tile: 19 };
    const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "u5" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    fireTrapItem(trap, food, dg, 5, 5, ml, new Set(), p, (it) => it.name, null, new Set());
    expect(food.fullIdent).toBe(false);
    expect(food.bcKnown).toBe(false);
    expect(food.blessed).toBe(true);
    expect(ml.some((m) => m.includes("未識別になった"))).toBe(true);
  });

  it("未識別の罠は装備中の武器の祝呪既知も剥がせる", () => {
    const weapon = { name: "鉄の剣", type: "weapon", atk: 3, bcKnown: true, cursed: true };
    const p = makePlayer({ x: 5, y: 5, inventory: [], weapon });
    const dg = makeEmptyDg();
    const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "u6" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml, null, null, { ident: new Set() });
    expect(weapon.bcKnown).toBe(false);
    expect(weapon.fullIdent).toBe(false);
    expect(weapon.cursed).toBe(true);
    expect(ml.some((m) => m.includes("わからなくなった"))).toBe(true);
  });

  it("未識別の罠は食料の祝呪既知も剥がせる", () => {
    const food = { name: "パン", type: "food", value: 20, bcKnown: true, blessed: true };
    const p = makePlayer({ x: 5, y: 5, inventory: [food] });
    const dg = makeEmptyDg();
    const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "u7" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml, null, null, { ident: new Set() });
    expect(food.bcKnown).toBe(false);
    expect(food.blessed).toBe(true);
    expect(ml.some((m) => m.includes("わからなくなった"))).toBe(true);
  });

  it("増殖の罠の破損率は50%", () => {
    expect(trapStepBreakChance({ effect: "multiply_trap" })).toBe(0.5);
    expect(trapStepBreakChance({ effect: "oil_trap" })).toBe(0.25);
  });

  it("鳴動の罠で敵が aware になる", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const m = { id: "m1", name: "敵", x: 8, y: 8, hp: 10, aware: false };
    const dg = makeEmptyDg({ monsters: [m] });
    const trap = { effect: "alarm_trap", name: "鳴動の罠", x: 5, y: 5, id: "a1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(m.aware).toBe(true);
    expect(m.lastPx).toBe(5);
  });

  it("増殖の罠で同部屋の敵が分裂しボスは増えない", () => {
    const map = Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR));
    const rooms = [{ x: 0, y: 0, w: 15, h: 15 }];
    const p = makePlayer({ x: 2, y: 2 });
    const m1 = { id: "m1", name: "スライム", x: 4, y: 4, hp: 10, maxHp: 10, aware: false };
    const boss = { id: "b1", name: "ボス", x: 6, y: 6, hp: 100, maxHp: 100, isBoss: true };
    const sk = { id: "s1", name: "店主", x: 7, y: 7, hp: 200, type: "shopkeeper" };
    const dg = makeEmptyDg({ map, rooms, monsters: [m1, boss, sk] });
    const trap = { effect: "multiply_trap", name: "増殖の罠", x: 2, y: 2, id: "mul1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(dg.monsters.filter((m) => m.name === "スライム").length).toBe(2);
    expect(dg.monsters.filter((m) => m.isBoss).length).toBe(1);
    expect(dg.monsters.filter((m) => m.type === "shopkeeper").length).toBe(1);
  });

  it("TRAPS に新種が定義されている", () => {
    const effects = TRAPS.map((t) => t.effect);
    for (const e of ["float_trap", "oil_trap", "unident_trap", "alarm_trap", "multiply_trap", "confuse_trap"]) {
      expect(effects).toContain(e);
    }
  });

  it("混乱の罠でプレイヤーが混乱する", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg();
    const trap = { effect: "confuse_trap", name: "混乱の罠", x: 5, y: 5, id: "c1" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.confusedTurns).toBe(5);
  });

  it("混乱の罠は耐混乱で防げる", () => {
    const armor = { name: "鎧", type: "armor", ability: "confuse_proof" };
    const p = makePlayer({ x: 5, y: 5, armor });
    const dg = makeEmptyDg();
    const trap = { effect: "confuse_trap", name: "混乱の罠", x: 5, y: 5, id: "c2" };
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.confusedTurns || 0).toBe(0);
    expect(ml.some((m) => m.includes("耐混乱"))).toBe(true);
  });

  it("混乱の罠を敵が踏むと20T混乱", () => {
    const p = makePlayer({ x: 1, y: 1 });
    const mon = { id: "m1", name: "敵", x: 5, y: 5, hp: 10 };
    const trap = { effect: "confuse_trap", name: "混乱の罠", x: 5, y: 5, id: "c3" };
    const dg = makeEmptyDg({ traps: [trap], monsters: [mon] });
    const ml = [];
    fireTrapItem(trap, { name: "石", type: "arrow" }, dg, 5, 5, ml, new Set(), p);
    expect(mon.confusedTurns).toBe(20);
  });

  it("アイテムで盗みの罠を起動すると起動アイテムがフロアに飛ぶ", () => {
    const map = Array.from({ length: 15 }, () => Array(20).fill(T.FLOOR));
    const rooms = [{ x: 1, y: 1, w: 10, h: 10 }];
    const trap = { effect: "steal_trap", name: "盗みの罠", x: 5, y: 5, id: "st1" };
    const dg = makeEmptyDg({ map, rooms, traps: [trap], monsters: [], items: [] });
    const p = makePlayer({ x: 1, y: 1 });
    const stone = { name: "石", type: "misc", id: "stone1", tile: 23 };
    const ml = [];
    const r = fireTrapItem(trap, stone, dg, 5, 5, ml, new Set(["st1"]), p);
    expect(r).toBe("destroyed");
    expect(dg.items.some((it) => it.id === "stone1" || it.name === "石")).toBe(true);
    expect(ml.some((m) => String(m).includes("どこかへ飛んでいった"))).toBe(true);
  });

  it("maybeKatanaToSoboro がカタナを変換しロングソードは変換しない", () => {
    const rnd = vi.spyOn(Math, "random").mockReturnValue(0.05);
    try {
      const outKatana = maybeKatanaToSoboro({ name: "カタナ", type: "weapon", plus: 1, id: "k1" });
      expect(outKatana.name).toBe(SOBURO_T.name);
      expect(outKatana.plus).toBe(1);

      const outLongsword = maybeKatanaToSoboro({ name: "ロングソード", type: "weapon", plus: 1, id: "ls1" });
      expect(outLongsword.name).toBe("ロングソード");
    } finally {
      rnd.mockRestore();
    }
    expect(maybeKatanaToSoboro({ name: "石", type: "misc" }).name).toBe("石");
  });

  it("アイテム起動の盗みの罠でカタナがソボロ助広になり得る", () => {
    const rnd = vi.spyOn(Math, "random").mockReturnValue(0.05);
    const map = Array.from({ length: 15 }, () => Array(20).fill(T.FLOOR));
    const rooms = [{ x: 1, y: 1, w: 10, h: 10 }];
    const trap = { effect: "steal_trap", name: "盗みの罠", x: 5, y: 5, id: "st2" };
    const dg = makeEmptyDg({ map, rooms, traps: [trap], monsters: [], items: [] });
    const p = makePlayer({ x: 1, y: 1 });
    const sword = { name: "カタナ", type: "weapon", plus: 2, id: "k2", tile: 20 };
    const ml = [];
    try {
      fireTrapItem(trap, sword, dg, 5, 5, ml, new Set(["st2"]), p);
      expect(dg.items.some((it) => it.name === "ソボロ助広")).toBe(true);
      expect(ml.some((m) => String(m).includes("ソボロ助広"))).toBe(true);
    } finally {
      rnd.mockRestore();
    }
  });
});

describe("removeTrap break loot", () => {
  it("踏む以外で壊れた矢の罠から矢が散らばる", () => {
    const trap = { effect: "arrow_trap", name: "矢の罠", x: 5, y: 5, id: "t1", ammoStock: 4 };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    removeTrap(dg, trap, ml, { message: "壊れた" });
    expect(dg.traps).toHaveLength(0);
    expect(dg.items).toHaveLength(1);
    expect(dg.items[0].name).toBe("矢");
    expect(dg.items[0].count).toBe(4);
  });

  it("在庫切れ後の破壊では残弾を出さない", () => {
    const trap = { effect: "poison_arrow", name: "毒矢の罠", x: 3, y: 3, id: "t2", ammoStock: 0 };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    removeTrap(dg, trap, ml, { fromStep: true });
    expect(dg.items).toHaveLength(0);
  });

  it("skipLoot では罠師の置き換え相当でアイテムを出さない", () => {
    const trap = { effect: "rockfall", name: "落石の罠", x: 4, y: 4, id: "t3" };
    const dg = makeEmptyDg({ traps: [trap] });
    const ml = [];
    removeTrap(dg, trap, ml, { skipLoot: true });
    expect(dg.traps).toHaveLength(0);
    expect(dg.items).toHaveLength(0);
  });

  it("吹き飛ばしの罠の衝突ダメージはfixedDamageOnlyを尊重し、撃破時に共通撃破処理を通る", () => {
    const trap = { effect: "blowback_trap", name: "吹き飛ばしの罠", x: 5, y: 5, id: "bb1" };
    const mon = {
      id: "m1",
      name: "メタルスライム",
      x: 5,
      y: 4,
      hp: 1,
      maxHp: 5,
      fixedDamageOnly: 1,
      dormant: true,
      paralyzed: true,
      paralyzeTurns: 2,
    };
    const revPc = { kind: "revival", name: "復活の魔方陣", x: 5, y: 4 };
    const dg = makeEmptyDg({ traps: [trap], monsters: [mon], pentacles: [revPc] });
    const p = makePlayer({ x: 5, y: 5, facing: { dx: 0, dy: 1 }, sleepTurns: 3, paralyzeTurns: 2 });
    const ml = [];
    fireTrapPlayer(trap, p, dg, ml);
    expect(p.sleepTurns).toBe(0);
    expect(p.paralyzeTurns).toBe(0);
    expect(mon.dormant).toBe(false);
    expect(mon.paralyzed).toBe(false);
    expect(mon.hp).toBe(5);
    expect(ml.some((m) => String(m).includes("メタルスライムに1ダメージ"))).toBe(true);
    expect(ml.some((m) => String(m).includes("復活の魔方陣の力でHP全回復"))).toBe(true);
  });

  it("矢の罠・落石の罠のダメージでプレイヤーの睡眠・金縛りと敵の金縛りが解除される", () => {
    const arrowTrap = { effect: "arrow_trap", name: "矢の罠", x: 5, y: 5, id: "ar1" };
    const rockTrap = { effect: "rockfall", name: "落石の罠", x: 5, y: 5, id: "rf1" };
    const dg = makeEmptyDg({ traps: [arrowTrap, rockTrap] });
    const p = makePlayer({ x: 5, y: 5, facing: { dx: 0, dy: 1 }, sleepTurns: 3, paralyzeTurns: 2 });
    const ml = [];
    fireTrapPlayer(arrowTrap, p, dg, ml);
    expect(p.sleepTurns).toBe(0);
    expect(p.paralyzeTurns).toBe(0);

    const mon = { id: "m2", name: "ゴブリン", x: 5, y: 5, hp: 50, maxHp: 50, paralyzed: true, paralyzeTurns: 2 };
    dg.monsters.push(mon);
    p.x = 1;
    p.y = 1;
    applyRockfallEffect(dg, 5, 5, rockTrap, ml, new Set(["rf1"]), p);
    expect(mon.paralyzed).toBe(false);
    expect(mon.paralyzeTurns).toBe(0);
  });

  it("吹き飛ばしの罠でキノコと衝突時、胞子が発動し休眠が解除される", () => {
    const blowTrap = { effect: "blowback_trap", name: "吹き飛ばしの罠", x: 5, y: 5, id: "bb1" };
    const mushroom = { id: "mush1", name: "オオマツタケ", baseKind: "mushroom", monLevel: 1, x: 5, y: 8, hp: 50, maxHp: 50, dormant: true };
    const dg = makeEmptyDg({ traps: [blowTrap], monsters: [mushroom] });
    const p = makePlayer({ x: 5, y: 5, facing: { dx: 0, dy: -1 } });
    const ml = [];

    fireTrapPlayer(blowTrap, p, dg, ml);

    expect(mushroom.hp).toBe(40);
    expect(mushroom.dormant).toBe(false);
    expect(ml.some(m => m.includes("毒胞子を撒き散らした"))).toBe(true);
  });

  it("吹き飛ばしの罠で店主と衝突時、店主が敵対する", () => {
    const blowTrap = { effect: "blowback_trap", name: "吹き飛ばしの罠", x: 5, y: 5, id: "bb2" };
    const shopkeeper = { id: "shop1", name: "店主", type: "shopkeeper", state: "friendly", x: 5, y: 3, hp: 100, maxHp: 100 };
    const dg = makeEmptyDg({ traps: [blowTrap], monsters: [shopkeeper] });
    const p = makePlayer({ x: 5, y: 5, facing: { dx: 0, dy: 1 } });
    const ml = [];

    fireTrapPlayer(blowTrap, p, dg, ml);

    expect(shopkeeper.state).toBe("hostile");
    expect(ml.some(m => m.includes("店主が怒った！"))).toBe(true);
  });

  it("毒矢が敵に当たった時のログは『攻撃力が下がった！』だけにする", () => {
    const mon = { id: "m_pa1", name: "アンデッドナイト", x: 5, y: 7, hp: 50, maxHp: 50, def: 0 };
    const dg = makeEmptyDg({ monsters: [mon] });
    const p = makePlayer({ x: 5, y: 5, facing: { dx: 0, dy: 1 } });
    const trapMl = [];
    fireTrapArrowFromFacing({ effect: "poison_arrow", name: "毒矢の罠", x: 5, y: 8 }, p, dg, trapMl, { poison: true });
    expect(trapMl.some(m => /毒矢がアンデッドナイトに命中！\d+ダメージ！攻撃力が下がった！$/.test(m))).toBe(true);

    p.inventory = [makePoisonArrow(2)];
    const shootMl = [];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.9);
    try {
      shootArrow(p, dg, 0, 0, 1, shootMl, () => {});
    } finally {
      randomSpy.mockRestore();
    }
    expect(shootMl.some(m => /毒矢がアンデッドナイトに命中！\d+ダメージ！攻撃力が下がった！$/.test(m))).toBe(true);
  });

  it("盗みの罠で装備中の武器や指輪が盗まれると装備解除され最大HP補正も戻る", () => {
    const sword = { id: "st-w1", type: "weapon", name: "鉄の剣", atk: 5, plus: 0 };
    const p1 = makePlayer({ x: 5, y: 5, inventory: [sword], weapon: sword });
    const dg1 = makeEmptyDg({ rooms: [{ x: 1, y: 1, w: 10, h: 10 }] });
    fireTrapPlayer({ id: "steal-1", effect: "steal_trap", name: "盗みの罠", x: 5, y: 5 }, p1, dg1, []);
    expect(p1.inventory).not.toContain(sword);
    expect(p1.weapon).toBeNull();

    const lifeRing = { id: "st-r1", type: "ring", name: "命の指輪", effect: "life_ring", plus: 2 };
    const p2 = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100, inventory: [lifeRing], rings: [lifeRing], _ringMaxHpBonus: 20 });
    const dg2 = makeEmptyDg({ rooms: [{ x: 1, y: 1, w: 10, h: 10 }] });
    fireTrapPlayer({ id: "steal-2", effect: "steal_trap", name: "盗みの罠", x: 5, y: 5 }, p2, dg2, []);
    expect(p2.inventory).not.toContain(lifeRing);
    expect(p2.rings).toEqual([]);
    expect(p2.maxHp).toBe(90);
  });

  it("吹き飛ばしの罠で落とし穴の上に着地するとpitfallを返す", () => {
    const p = makePlayer({ x: 5, y: 5, hp: 50, maxHp: 50, facing: { dx: 0, dy: -1 } });
    const blow = { id: "bt-pf", effect: "blowback_trap", name: "吹き飛ばしの罠", x: 5, y: 5 };
    const pit = { id: "pf-land", effect: "pitfall", name: "落とし穴", x: 5, y: 15 };
    const dg = makeEmptyDg({ traps: [blow, pit] });
    dg.map[16][5] = T.WALL;
    const res = fireTrapPlayer(blow, p, dg, []);
    expect(res).toBe("pitfall");
  });

  it("Game.jsx の doDash は checkTrap より前に p.facing を更新する", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    const dashStart = src.indexOf("const doDash =");
    const dashSlice = src.slice(dashStart, dashStart + 10000);
    const facingIdx = dashSlice.indexOf("p.facing = { dx: stepDx, dy: stepDy };");
    const trapIdx = dashSlice.indexOf("const tr = checkTrap(");
    expect(dashStart).toBeGreaterThan(0);
    expect(facingIdx).toBeGreaterThan(0);
    expect(trapIdx).toBeGreaterThan(facingIdx);
  });

  it("Game.jsx の interact と _doFloorTrap は時間停止を尊重し、浮遊時の隠し罠で無言ターン消費しない", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(src).toContain("} else if (_trapHere && (dg.timeStopTurns || 0) > 0) {");
    expect(src).toContain("} else if (_trapHere && isPlayerFloating(p, dg)) {");
    expect(src).toContain('if ((_dg.timeStopTurns || 0) > 0) { setMsgs(prev => [...prev.slice(-80), "時間停止中のため罠は作動しない！"]); return; }');
  });
});
