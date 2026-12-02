import { describe, it, expect, vi } from "vitest";
import { monSubmergesProjectiles } from "../monTraits.js";
import { MONS, makeMonsterFromBase, monsterAI, _resolveBolt } from "../monsters.js";
import { castSpellBolt, fireTrapArrowFromFacing, shootArrow, throwItemAlongLine } from "../items.js";
import { fireWandBolt } from "../wands.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { MW, T } from "../utils.js";
import { drainAnims } from "../animEvents.js";

const noop = () => {};

function makeTarget(name, x, y, hp = 50) {
  return { name, id: name, x, y, hp, maxHp: hp, atk: 1, def: 0 };
}

describe("かわしモグラ", () => {
  it("敵定義と3段階の名前を持つ", () => {
    const base = MONS.find((m) => m.baseKind === "dodgemole");
    expect(base?.name).toBe("かわしモグラ");
    expect(base?.levels?.map((level) => level.name)).toEqual(["ひょいひょいモグラ", "ディグダグダグダ"]);
    expect(base?.tile).toBe(181);
  });

  it("Lv1を16階水準にし、Lv2以降のパラメータは維持する", () => {
    const base = MONS.find((m) => m.baseKind === "dodgemole");
    expect([base.hp, base.atk, base.def, base.exp]).toEqual([30, 20, 6, 90]);
    expect([base.levels[0].hp, base.levels[0].atk, base.levels[0].def, base.levels[0].exp]).toEqual([58, 46, 20, 260]);
    expect([base.levels[1].hp, base.levels[1].atk, base.levels[1].def, base.levels[1].exp]).toEqual([74, 74, 27, 780]);
  });

  it("Lv1を16階から出し、Lv2以降の出現範囲は維持する", () => {
    const base = MONS.find((m) => m.baseKind === "dodgemole");
    expect(base.minFloor).toBe(16);
    expect(base.maxFloor).toBe(27);
    expect(base.dungeonFloors.intermediate).toBeNull();
    expect(base.dungeonFloors.advanced).toEqual({ min: 16, max: 27 });
    expect([base.levels[0].minFloor, base.levels[0].maxFloor]).toEqual([30, 38]);
    expect(base.levels[0].dungeonFloors.advanced).toEqual({ min: 30, max: 30 });
    expect([base.levels[1].minFloor, base.levels[1].maxFloor]).toEqual([41, 50]);
    expect(base.levels[1].dungeonFloors.advanced).toBeNull();
  });

  it("通過した罠を発動させずに消滅させる", () => {
    const base = MONS.find((m) => m.baseKind === "dodgemole");
    const mole = makeMonsterFromBase(base, 1, 5, 5, { aware: true });
    const player = makeTarget("プレイヤー", 9, 5, 100);
    const trap = { id: "trap-1", name: "召喚の罠", effect: "summon_trap", x: 6, y: 5 };
    const dg = makeEmptyDg({ monsters: [mole], traps: [trap], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const ml = [];

    monsterAI(mole, dg, player, ml, { moveOnly: true });

    expect([mole.x, mole.y]).toEqual([6, 5]);
    expect(dg.traps).toEqual([]);
    expect(ml).toContain("かわしモグラが召喚の罠を潜って消した！");
  });

  it("封印されていないかわしモグラだけが潜ってかわす", () => {
    expect(monSubmergesProjectiles({ baseKind: "dodgemole" })).toBe(true);
    expect(monSubmergesProjectiles({ baseKind: "dodgemole", sealed: true })).toBe(false);
    expect(monSubmergesProjectiles({ baseKind: "dodgemole", sleepTurns: 2 })).toBe(false);
    expect(monSubmergesProjectiles({ baseKind: "dodgemole", paralyzed: true })).toBe(false);
    expect(monSubmergesProjectiles({ baseKind: "runner" })).toBe(false);
  });

  it("通常の矢はモグラを通過して背後の敵に当たる", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const arrow = { name: "矢", type: "arrow", atk: 5, count: 1, id: "arrow-1" };
    p.inventory = [arrow];
    const mole = makeTarget("かわしモグラ", 6, 5, 40);
    mole.baseKind = "dodgemole";
    const target = makeTarget("背後の敵", 7, 5, 40);
    const dg = makeEmptyDg({ monsters: [mole, target] });
    const ml = [];

    shootArrow(p, dg, 0, 1, 0, ml, noop);

    expect(mole.hp).toBe(40);
    expect(target.hp).toBeLessThan(40);
    expect(ml.some((message) => message.includes("潜って") && message.includes("かわした"))).toBe(true);
  });

  it("石はかわしモグラに当たる", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const stone = { name: "石", type: "arrow", atk: 5, stone: true, count: 1, id: "stone-1" };
    p.inventory = [stone];
    const mole = makeTarget("かわしモグラ", 6, 5, 40);
    mole.baseKind = "dodgemole";
    const dg = makeEmptyDg({ monsters: [mole] });

    shootArrow(p, dg, 0, 1, 0, [], noop);

    expect(mole.hp).toBeLessThan(40);
  });

  it("杖の光弾と魔法弾はモグラを通過して背後へ進む", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const mole = makeTarget("かわしモグラ", 6, 5, 80);
    mole.baseKind = "dodgemole";
    const wandTarget = makeTarget("杖の背後", 7, 5, 80);
    const spellMole = makeTarget("かわしモグラ（魔法）", 6, 6, 80);
    spellMole.baseKind = "dodgemole";
    const spellTarget = makeTarget("魔法の背後", 7, 7, 80);
    const dg = makeEmptyDg({ monsters: [mole, wandTarget, spellMole, spellTarget] });
    const wandMessages = [];
    const spellMessages = [];

    fireWandBolt(p, dg, "fire_wand", 1, 0, wandMessages, noop, noop);
    castSpellBolt(p, dg, { name: "炎の魔法", effect: "fire_bolt", range: 10 }, 1, 1, spellMessages, noop);

    expect(mole.hp).toBe(80);
    expect(spellMole.hp).toBe(80);
    expect(wandTarget.hp).toBeLessThan(80);
    expect(spellTarget.hp).toBeLessThan(80);
    expect(wandMessages.some((message) => message.includes("杖の光弾"))).toBe(true);
    expect(spellMessages.some((message) => message.includes("魔法をかわした"))).toBe(true);
  });

  it("共通の物理弾経路でもモグラを通過する", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const mole = makeTarget("かわしモグラ", 6, 5, 80);
    mole.baseKind = "dodgemole";
    const target = makeTarget("背後の敵", 7, 5, 80);
    const dg = makeEmptyDg({ monsters: [mole, target] });
    const ml = [];

    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      _resolveBolt(p, dg, p, ml, null, {
        isPlayerShooter: true,
        dx: 1,
        dy: 0,
        baseRange: 5,
        boltName: "飛び道具",
        calcMonDmg: () => 10,
      });
    } finally {
      random.mockRestore();
    }

    expect(mole.hp).toBe(80);
    expect(target.hp).toBe(70);
  });

  it("ロキソ忍の薬瓶はかわしモグラを通過して負傷した味方へ届く", () => {
    drainAnims();
    const healer = makeMonsterFromBase(MONS.find((m) => m.baseKind === "potionhealer"), 1, 3, 5, { aware: true });
    healer.alwaysUseSpecial = true;
    const mole = makeTarget("かわしモグラ", 5, 5, 40);
    mole.baseKind = "dodgemole";
    const ally = makeTarget("負傷した味方", 7, 5, 40);
    ally.maxHp = 100;
    const player = makePlayer({ x: 10, y: 5 });
    const dg = makeEmptyDg({ monsters: [healer, mole, ally], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];

    monsterAI(healer, dg, player, messages, { moveOnly: true });
    expect(healer._potionHealerTarget).toBe(ally);
    monsterAI(healer, dg, player, messages, { attackOnly: true });

    expect(mole.hp).toBe(40);
    expect(ally.hp).toBe(70);
    expect(messages.some((message) => message.includes("かわしモグラが潜って回復薬をかわした"))).toBe(true);
    const potionAnim = drainAnims().find((event) => event.type === "monProjectile");
    expect(potionAnim?.path.some((point) => point.x === mole.x && point.y === mole.y)).toBe(true);
    expect(potionAnim?.path.some((point) => point.x === ally.x && point.y === ally.y)).toBe(true);
  });

  it("薬投げは壁と大箱を共通投擲ルールで処理する", () => {
    const player = makePlayer({ x: 10, y: 10 });
    const wallTarget = makeTarget("壁の向こうの味方", 6, 5, 40);
    wallTarget.maxHp = 100;
    const wallDg = makeEmptyDg({ monsters: [wallTarget] });
    wallDg.map[5][4] = T.WALL;
    throwItemAlongLine(
      { name: "ロキソ忍", x: 2, y: 5, hp: 30, atk: 1 },
      wallDg,
      { name: "回復薬", type: "potion", effect: "heal", value: 30, tile: 16, id: "wall-potion" },
      1, 0, MW + 1, [], player, noop,
      { killerMon: { name: "ロキソ忍" }, sourceIsPlayer: false, wind: false },
    );
    expect(wallTarget.hp).toBe(40);

    const boxTarget = makeTarget("大箱の向こうの味方", 6, 5, 40);
    boxTarget.maxHp = 100;
    const box = { id: "box-1", x: 4, y: 5, name: "大箱", items: [] };
    const boxDg = makeEmptyDg({ monsters: [boxTarget], bigboxes: [box] });
    const caught = [];
    throwItemAlongLine(
      { name: "ロキソ忍", x: 2, y: 5, hp: 30, atk: 1 },
      boxDg,
      { name: "回復薬", type: "potion", effect: "heal", value: 30, tile: 16, id: "box-potion" },
      1, 0, MW + 1, [], player, noop,
      { killerMon: { name: "ロキソ忍" }, sourceIsPlayer: false, bbFn: (_box, item) => caught.push(item), wind: false },
    );
    expect(caught).toHaveLength(1);
    expect(caught[0].name).toBe("回復薬");
    expect(boxTarget.hp).toBe(40);
  });

  it("敵の薬瓶は反射敵に跳ね返される", () => {
    const shooter = { name: "薬師", x: 2, y: 5, hp: 100, atk: 1, def: 0 };
    const reflector = makeMonsterFromBase(MONS.find((m) => m.subtype === "reflector"), 1, 4, 5);
    const player = makePlayer({ x: 10, y: 10 });
    const dg = makeEmptyDg({ monsters: [shooter, reflector] });
    const messages = [];

    const rand = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      throwItemAlongLine(
        shooter, dg,
        { name: "炎の薬", type: "potion", effect: "fire", value: 20, tile: 17, id: "reflected-potion" },
        1, 0, MW + 1, messages, player, noop,
        { killerMon: shooter, sourceIsPlayer: false, wind: false },
      );
    } finally {
      rand.mockRestore();
    }

    expect(messages.some((message) => message.includes("弾き返された"))).toBe(true);
    expect(shooter.hp).toBeLessThan(100);
  });

  it("敵の薬瓶が冒険者に当たっても敵対させない", () => {
    const shooter = { name: "薬師", x: 2, y: 5, hp: 100, atk: 1, def: 0 };
    const adventurer = makeTarget("冒険者", 4, 5, 40);
    adventurer.maxHp = 100;
    adventurer.isWanderingAdventurer = true;
    adventurer.state = "friendly";
    const player = makePlayer({ x: 10, y: 10 });
    const dg = makeEmptyDg({ monsters: [shooter, adventurer] });

    // 命中時の友好状態を調べるテストなので、ランダムな投擲ミスを除外する。
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      throwItemAlongLine(
        shooter, dg,
        { name: "回復薬", type: "potion", effect: "heal", value: 30, tile: 16, id: "npc-potion" },
        1, 0, MW + 1, [], player, noop,
        { killerMon: shooter, sourceIsPlayer: false, wind: false },
      );
    } finally {
      random.mockRestore();
    }

    expect(adventurer.hp).toBe(70);
    expect(adventurer.state).toBe("friendly");
  });

  it("遠投中のロキソ忍は壁を越え、呪いの遠投では射程1になる", () => {
    drainAnims();
    const healer = makeMonsterFromBase(MONS.find((m) => m.baseKind === "potionhealer"), 1, MW - 4, 5, { aware: true });
    healer.alwaysUseSpecial = true;
    const ally = makeTarget("遠方の味方", MW - 2, 5, 40);
    ally.maxHp = 100;
    const player = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg({
      monsters: [healer, ally],
      rooms: [{ x: 1, y: 1, w: MW, h: 10 }],
      pentacles: [{ kind: "farcast", x: 5, y: 5, blessed: true }],
    });
    dg.map[5][MW - 3] = T.WALL;
    const messages = [];

    monsterAI(healer, dg, player, messages, { moveOnly: true });
    expect(healer._potionHealerTarget).toBe(ally);
    monsterAI(healer, dg, player, messages, { attackOnly: true });
    expect(ally.hp).toBe(70);
    const potionAnim = drainAnims().find((event) => event.type === "monProjectile");
    expect(potionAnim?.path.some((point) => point.x === MW - 3 && point.y === 5)).toBe(true);
    expect(potionAnim?.path.some((point) => point.x === ally.x && point.y === ally.y)).toBe(true);

    const cursedHealer = makeMonsterFromBase(MONS.find((m) => m.baseKind === "potionhealer"), 1, 2, 5, { aware: true });
    cursedHealer.alwaysUseSpecial = true;
    const outOfRangeAlly = makeTarget("射程外の味方", 4, 5, 40);
    outOfRangeAlly.maxHp = 100;
    const cursedDg = makeEmptyDg({
      monsters: [cursedHealer, outOfRangeAlly],
      rooms: [{ x: 1, y: 1, w: 10, h: 10 }],
      pentacles: [{ kind: "farcast", x: 4, y: 5, blessed: false, cursed: true }],
    });
    monsterAI(cursedHealer, cursedDg, makePlayer({ x: 5, y: 5 }), [], { moveOnly: true });
    expect(cursedHealer._potionHealerTarget).toBeUndefined();
  });

  it("矢罠と水鉄砲はモグラを通過して後ろへ進む", () => {
    const trapMole = makeTarget("矢罠のかわしモグラ", 5, 4, 80);
    trapMole.baseKind = "dodgemole";
    const trapDg = makeEmptyDg({
      monsters: [trapMole],
      traps: [{ id: "arrow-trap", x: 5, y: 5, name: "矢の罠", effect: "arrow_trap" }],
    });
    const trapPlayer = makePlayer({ x: 10, y: 10, facing: { dx: 0, dy: 1 } });
    const trapMessages = [];

    fireTrapArrowFromFacing(trapDg.traps[0], trapPlayer, trapDg, trapMessages);

    expect(trapMole.hp).toBe(80);
    expect(trapMessages.some((message) => message.includes("矢罠のかわしモグラ") && message.includes("かわした"))).toBe(true);

    const wateri = makeMonsterFromBase(MONS.find((m) => m.baseKind === "wateri"), 1, 3, 5, { aware: true });
    wateri.alwaysUseSpecial = true;
    wateri.turnAttacks = 0;
    const waterMole = makeTarget("水鉄砲のかわしモグラ", 4, 5, 80);
    waterMole.baseKind = "dodgemole";
    const waterPlayer = makePlayer({ x: 7, y: 5 });
    const waterDg = makeEmptyDg({
      rooms: [{ x: 1, y: 1, w: 20, h: 10 }],
      monsters: [wateri, waterMole],
    });
    waterDg.map[5][3] = T.WATER;
    const waterMessages = [];

    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      monsterAI(wateri, waterDg, waterPlayer, waterMessages, { attackOnly: true });
    } finally {
      random.mockRestore();
    }

    expect(waterMole.hp).toBe(80);
    expect(waterPlayer.hp).toBeLessThan(100);
    expect(waterMessages.some((message) => message.includes("水鉄砲のかわしモグラ") && message.includes("かわした"))).toBe(true);
  });

  it("Lv1の直線ブレスは通過し、Lv2のブレスはモグラに当たる", () => {
    const dragonBase = MONS.find((m) => m.baseKind === "dragon");
    const dragon = makeMonsterFromBase(dragonBase, 1, 3, 5, { aware: true });
    dragon.alwaysUseSpecial = true;
    dragon.turnAttacks = 0;
    const straightMole = makeTarget("直線ブレスのかわしモグラ", 4, 5, 120);
    straightMole.baseKind = "dodgemole";
    const straightPlayer = makePlayer({ x: 8, y: 5 });
    const straightDg = makeEmptyDg({
      monsters: [dragon, straightMole],
      rooms: [{ x: 1, y: 1, w: 20, h: 10 }],
    });
    const straightMessages = [];

    monsterAI(dragon, straightDg, straightPlayer, straightMessages, { attackOnly: true });

    expect(straightMole.hp).toBe(120);
    expect(straightPlayer.hp).toBeLessThan(100);

    const dragonLv2 = makeMonsterFromBase(dragonBase, 2, 3, 5, { aware: true });
    dragonLv2.alwaysUseSpecial = true;
    dragonLv2.turnAttacks = 0;
    const homingMole = makeTarget("追尾ブレスのかわしモグラ", 4, 5, 120);
    homingMole.baseKind = "dodgemole";
    const homingPlayer = makePlayer({ x: 8, y: 5 });
    const homingDg = makeEmptyDg({
      monsters: [dragonLv2, homingMole],
      rooms: [{ x: 1, y: 1, w: 20, h: 10 }],
    });
    const homingMessages = [];

    monsterAI(dragonLv2, homingDg, homingPlayer, homingMessages, { attackOnly: true });

    expect(homingMole.hp).toBeLessThan(120);
    expect(homingMessages.some((message) => message.includes("追尾ブレスのかわしモグラ") && message.includes("命中"))).toBe(true);
  });

  it.each([
    ["dragon", 2, "炎"],
    ["dragon", 3, "炎"],
    ["icedragon", 2, "氷"],
    ["icedragon", 3, "氷"],
  ])("%s Lv%dの%sブレスは射線外の同部屋・同フロアのプレイヤーを追尾する", (baseKind, level, element) => {
    drainAnims();
    const base = MONS.find((monster) => monster.baseKind === baseKind);
    const attacker = makeMonsterFromBase(base, level, 3, 5, { aware: true });
    attacker.alwaysUseSpecial = true;
    attacker.turnAttacks = 0;
    const player = makePlayer({ x: level >= 3 ? 20 : 8, y: level >= 3 ? 15 : 7 });
    const rooms = level >= 3
      ? [{ x: 1, y: 1, w: 10, h: 10 }, { x: 15, y: 12, w: 12, h: 10 }]
      : [{ x: 1, y: 1, w: 20, h: 15 }];
    const dg = makeEmptyDg({ monsters: [attacker], rooms });
    const messages = [];

    monsterAI(attacker, dg, player, messages, { attackOnly: true });

    expect(player.hp).toBeLessThan(100);
    const projectile = drainAnims().find((event) => event.type === "monProjectile");
    expect(projectile?.path?.at(-1)).toEqual({ x: player.x, y: player.y });
    expect(projectile?.path?.some((point) => point.x === 5 && point.y === 7)).toBe(true);
    expect(messages.some((message) => message.includes(`${element}ブレスを吐いた`))).toBe(true);
  });

  it.each(["dragon", "icedragon"])("%s Lv3は未認識でもフロア追尾ブレスを吐き、発射時に認識する", (baseKind) => {
    drainAnims();
    const base = MONS.find((monster) => monster.baseKind === baseKind);
    const attacker = makeMonsterFromBase(base, 3, 3, 5, { aware: false });
    attacker.turnAttacks = 0;
    const player = makePlayer({ x: 20, y: 15 });
    const dg = makeEmptyDg({
      monsters: [attacker],
      rooms: [{ x: 1, y: 1, w: 10, h: 10 }, { x: 15, y: 12, w: 12, h: 10 }],
    });
    const messages = [];
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      monsterAI(attacker, dg, player, messages, { moveOnly: true });
      expect(attacker.aware).toBe(true);
      expect(attacker._rangedAttackThisTurn).toBe(true);
      monsterAI(attacker, dg, player, messages, { attackOnly: true });
    } finally {
      random.mockRestore();
    }

    expect(player.hp).toBeLessThan(100);
    expect(messages.some((message) => message.includes("ブレスを吐いた"))).toBe(true);
    expect([attacker.lastPx, attacker.lastPy]).toEqual([player.x, player.y]);

    attacker.turnAttacks = 0;
    const beforeMove = { x: attacker.x, y: attacker.y };
    const noSpecial = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      monsterAI(attacker, dg, player, messages, { moveOnly: true });
    } finally {
      noSpecial.mockRestore();
    }
    expect(attacker.aware).toBe(true);
    expect(attacker.x !== beforeMove.x || attacker.y !== beforeMove.y).toBe(true);
  });

  it.each([
    ["dragon", 2, 0.19, true],
    ["dragon", 2, 0.20, false],
    ["icedragon", 2, 0.19, true],
    ["icedragon", 2, 0.20, false],
    ["dragon", 3, 0.09, true],
    ["dragon", 3, 0.10, false],
    ["icedragon", 3, 0.09, true],
    ["icedragon", 3, 0.10, false],
  ])("%s Lv%dのブレス発射率は境界値で%s", (baseKind, level, randomValue, shouldReserve) => {
    const base = MONS.find((monster) => monster.baseKind === baseKind);
    const attacker = makeMonsterFromBase(base, level, 3, 5, { aware: true });
    attacker.turnAttacks = 0;
    const player = makePlayer({ x: level >= 3 ? 20 : 8, y: level >= 3 ? 15 : 7 });
    const rooms = level >= 3
      ? [{ x: 1, y: 1, w: 10, h: 10 }, { x: 15, y: 12, w: 12, h: 10 }]
      : [{ x: 1, y: 1, w: 20, h: 15 }];
    const dg = makeEmptyDg({ monsters: [attacker], rooms });
    const random = vi.spyOn(Math, "random").mockReturnValue(randomValue);
    try {
      monsterAI(attacker, dg, player, [], { moveOnly: true });
    } finally {
      random.mockRestore();
    }
    expect(!!attacker._rangedAttackThisTurn).toBe(shouldReserve);
  });

  it.each([
    ["dragon", 2, 0.19, true],
    ["dragon", 2, 0.20, false],
    ["icedragon", 3, 0.09, true],
    ["icedragon", 3, 0.10, false],
  ])("%s Lv%dは予約なしの攻撃フェーズでも指定率を使う", (baseKind, level, randomValue, shouldHit) => {
    drainAnims();
    const base = MONS.find((monster) => monster.baseKind === baseKind);
    const attacker = makeMonsterFromBase(base, level, 3, 5, { aware: true });
    attacker.turnAttacks = 0;
    const player = makePlayer({ x: level >= 3 ? 20 : 8, y: level >= 3 ? 15 : 7 });
    const rooms = level >= 3
      ? [{ x: 1, y: 1, w: 10, h: 10 }, { x: 15, y: 12, w: 12, h: 10 }]
      : [{ x: 1, y: 1, w: 20, h: 15 }];
    const dg = makeEmptyDg({ monsters: [attacker], rooms });
    const random = vi.spyOn(Math, "random").mockReturnValue(randomValue);
    try {
      monsterAI(attacker, dg, player, [], { attackOnly: true });
    } finally {
      random.mockRestore();
    }
    expect(player.hp < player.maxHp).toBe(shouldHit);
  });
});
