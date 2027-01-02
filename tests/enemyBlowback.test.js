import fs from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FLOCK_REVENGE_BOSS, monsterAI, MONS, makeMonsterFromBase, findRoom, resolveMonsterWandEffect, _resolveMonsterWandBolt } from "../monsters.js";
import { fireTrapPlayer } from "../traps.js";
import { takeDueActions } from "../actionClock.js";
import { hasCursedTeleportPentacle, hasPlayerMagicReflect, playerMagicReflectLabel, inMagicSealRoom, runMineExplosion, killMonster, setPitfallBag, clearPitfallBag, doGunpowderExplosion, doExplosion, doTimeBombExplosion, applyPotionEffect, reducePotCapacity, multiplyCursedMagicDamage, breakBigboxContents } from "../items.js";
import { itemDisplayName } from "../render.js";
import { isFloorOccupancyBlocked, pickFreeFloorObjectCell } from "../floorObjectPlacement.js";
import { hasGravityPentacle, isPlayerTeleportCellUnoccupied, pick, randomTeleportDest, MH, MW, T, consumeBarrier, rng } from "../utils.js";
import { interruptPlayerSleep } from "../turnUpkeep.js";
import { isStatusImmune, resolveParalysisHit, statusTurns, applyPlayerConfusion } from "../statusDuration.js";
import { blockLargeMonsterStatus, startLargeMonsterStatusCooldown } from "../largeMonsterStatus.js";
import { wakeIfDormant } from "../monsters.js";
import { trackTrap } from "../DiscoveryTracker.js";
import { applyWandEffect, fireWandBolt, monsterFireLightning } from "../wands.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { createGameBigboxHandlers } from "./gameBigboxHarness.js";

afterEach(() => { vi.restoreAllMocks(); clearPitfallBag(); });

// Game の敵行動コールバックと実際の敵AI・杖・罠処理を実行する。
// React・描画は省略し、階移動先だけを固定する。
function moveEnemiesFor(state) {
  const source = fs.readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
  const start = source.indexOf("  const moveMons = useCallback(");
  const end = source.indexOf("  /* ポータルの魔方陣のプレイヤー転送ヘルパー", start);
  const destination = makeEmptyDg();
  const chgFloor = vi.fn(player => { player.depth++; player.x = 2; player.y = 2; return destination; });
  const deps = { sr: { current: state }, useCallback: fn => fn, monsterAI, fireTrapPlayer,
    runMineExplosion, takeDueActions, findRoom, inMagicSealRoom, applyWandEffect, monsterFireLightning,
    resolveMonsterWandEffect, _resolveMonsterWandBolt, hasGravityPentacle, pickFreeFloorObjectCell,
    isFloorOccupancyBlocked, isPlayerTeleportCellUnoccupied, pick, randomTeleportDest, hasCursedTeleportPentacle, MH, MW, T,
    interruptPlayerSleep, itemDisplayName, killMonster, chgFloor, trackTrap, hasPlayerMagicReflect, playerMagicReflectLabel,
    isStatusImmune, reducePotCapacity, wakeIfDormant, resolveParalysisHit, consumeBarrier, statusTurns,
    blockLargeMonsterStatus, startLargeMonsterStatusCooldown, multiplyCursedMagicDamage, rng, applyPlayerConfusion, breakBigboxContents,
    bbDisplayName: box => box.name, bigboxAddItem: createGameBigboxHandlers(state).bigboxAddItem, lu: () => {}, spawnFlockStalker: () => false };
  const moveMons = new Function(...Object.keys(deps), `${source.slice(start, end)}; return moveMons;`)(...Object.values(deps));
  return { moveMons, chgFloor, destination };
}

describe("杖術師のテレポートの杖と床の道具・罠・大箱", () => {
  const cases = ["trap", "item", "bigbox"].flatMap(hit => [
    { hit, hasFreeCell: true, cursedCircle: false, level: 1 },
    { hit, hasFreeCell: false, cursedCircle: false, level: 1 },
    { hit, hasFreeCell: true, cursedCircle: true, level: 1 },
    { hit, hasFreeCell: true, cursedCircle: true, level: 3 },
  ]);
  it.each(cases)("$hitに命中（空き床: $hasFreeCell、呪いの魔方陣: $cursedCircle、Lv$level）", ({ hit, hasFreeCell, cursedCircle, level }) => {
    vi.spyOn(Math, "random").mockReturnValue(0.65);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "witchdoc"), level, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const player = makePlayer({ x: 9, y: 5, depth: 18, actionTime: 12 });
    const trap = { id: "trap", name: "水鉄砲の罠", effect: "watergun_trap", x: 18, y: 5, revealed: false };
    const food = { id: "food", name: "リンゴ", type: "food", x: 18, y: 5 };
    const box = { id: "box", name: "収納の大箱", kind: "storage", type: "bigbox", x: 7, y: 5, capacity: 3, contents: [] };
    const target = { trap, item: food, bigbox: box }[hit];
    const blocker = hit === "trap" ? food : trap;
    target.x = 7;
    trap.revealed = hit === "trap";
    const dungeon = makeEmptyDg({ monsters: [mage], traps: [trap], items: hit === "bigbox" ? [] : [food],
      bigboxes: hit === "bigbox" ? [box] : [],
      rooms: [{ x: 4, y: 4, w: 7, h: 3 }] });
    dungeon.map.forEach(row => row.fill(T.WALL));
    for (const x of [5, 6, 7, 8, 9, 18]) dungeon.map[5][x] = T.FLOOR;
    // 弾は通るが、魔方陣のマスには着地できない。
    dungeon.pentacles = [{ kind: "light", x: 6, y: 5 }, { kind: "light", x: 8, y: 5 }];
    if (cursedCircle) {
      dungeon.map[4][5] = T.FLOOR;
      dungeon.pentacles.push({ kind: "teleport_trap", cursed: true, x: 5, y: 4 });
    }
    const freeX = hit === "bigbox" ? 19 : 17;
    dungeon.map[5][freeX] = T.FLOOR;
    if (!hasFreeCell) dungeon.dimensionalVaults = [{ x: freeX, y: 5 }];
    const messages = [];

    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");

    const moved = hasFreeCell && !cursedCircle;
    expect(messages).toContain(`${mage.name}が${level === 3 ? "祝福された" : ""}テレポートの杖を振った！`);
    expect([target.x, target.y]).toEqual([moved ? freeX : 7, 5]);
    expect([blocker.x, blocker.y]).toEqual([18, 5]);
    expect(trap.revealed).toBe(hit === "trap" && !moved);
    if (cursedCircle) expect(messages).toContain("呪われたテレポートの魔方陣がテレポートを阻んだ！");
    if (!hasFreeCell) expect(messages).toContain("テレポートに失敗した。");
  });
});

function scenario(effect, movingTrap = false) {
  vi.spyOn(Math, "random").mockReturnValue(0.1);
  const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
  Object.assign(mage, { aware: true, actionTime: 0, _phaseActionCount: 1,
    _movesMadeThisPhase: 0, turnAttacks: 0, alwaysUseSpecial: true });
  const player = makePlayer({ x: movingTrap ? 9 : 8, y: 5, depth: 1, exp: 0, actionTime: 12 });
  const trap = { id: "trap", name: effect === "explode" ? "地雷" : "落とし穴", effect,
    x: movingTrap ? 7 : 11, y: 5, revealed: true, permanent: !movingTrap };
  const dungeon = makeEmptyDg({ monsters: [mage], traps: [trap], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
  dungeon.map[5][12] = T.WALL;
  const state = { player, dungeon, ident: new Set() };
  const messages = [];
  const callbacks = moveEnemiesFor(state);
  callbacks.moveMons(dungeon, player, messages, "attackOnly");
  expect(messages.some(message => message.includes("杖を振った"))).toBe(true);
  return { state, player, dungeon, messages, ...callbacks };
}

describe("敵が使う吹き飛ばしの杖と罠", () => {
  it.each([false, true])("落とし穴で階移動する（罠を飛ばす:%s）", movingTrap => {
    const { state, player, chgFloor, destination } = scenario("pitfall", movingTrap);
    expect(chgFloor).toHaveBeenCalledOnce();
    expect(player.depth).toBe(2);
    expect(state.dungeon).toBe(destination);
  });
  it.each([false, true])("地雷はその敵行動中に爆発する（罠を飛ばす:%s）", movingTrap => {
    const { player, dungeon, messages } = scenario("explode", movingTrap);
    expect(dungeon._pendingMineExplosion).toBeUndefined();
    expect(player.hp).toBe(movingTrap ? 50 : 45);
    expect(messages.filter(message => message === "地雷が発動！")).toHaveLength(1);
  });
});

describe("敵の吹き飛ばしの杖の撃破処理", () => {
  it("途中の敵を倒しても杖の使用者は1回だけレベルアップする", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 7, 5);
    victim.hp = 5;
    victim._phaseActionCount = 0;
    const player = makePlayer({ x: 10, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(mage.monLevel).toBe(2);
    expect(messages.filter(message => message.includes(`${victim.name}は`) && message.includes("倒された"))).toHaveLength(1);
    expect(player.exp).toBe(0);
  });

  it.each(["wall", "player", "monster"])("%sの反射で射手が死んでも撃破を正しい側へ一度だけ帰属する", reflection => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { hp: 5, aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const player = makePlayer({ x: 10, y: 5, depth: 1, exp: 0,
      magicReflectTurns: reflection === "player" ? 10 : 0 });
    const dungeon = makeEmptyDg({ monsters: [mage], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    dungeon.map[5][2] = T.WALL;
    if (reflection === "wall") dungeon.map[5][6] = T.WALL;
    const reflector = reflection === "monster" ? { id: "reflector", name: "反射役", hp: 100,
      maxHp: 100, x: 7, y: 5, subtype: "magicreflect", _phaseActionCount: 0 } : null;
    if (reflector) dungeon.monsters.push(reflector);
    const messages = [];
    const expectedExp = reflection === "monster" ? 0 : mage.exp;
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(dungeon.monsters).not.toContain(mage);
    expect(player.exp).toBe(expectedExp);
    if (reflector) expect(messages.some(message => message.includes("反射役に倒された"))).toBe(true);
    expect(messages.filter(message => message.includes("ウィンドメイジ") &&
      (message.includes("倒した") || message.includes("倒された")))).toHaveLength(1);
  });

  it("25階フロックの部屋雷はプレイヤーだけに当たり、他の敵を巻き込まない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const flock = makeMonsterFromBase(FLOCK_REVENGE_BOSS, 1, 5, 5);
    Object.assign(flock, { aware: true, _phaseActionCount: 1, _movesMadeThisPhase: 0,
      _flockPendingSpell: "lightning_magic", turnAttacks: 0 });
    const player = makePlayer({ x: 8, y: 5, depth: 25, exp: 0, actionTime: 12 });
    const bystander = { id: "bystander", name: "同室の反射敵", x: 7, y: 6, hp: 100, maxHp: 100, def: 0, subtype: "magicreflect" };
    const dungeon = makeEmptyDg({ monsters: [flock, bystander],
      rooms: [{ x: 1, y: 1, w: 20, h: 12 }],
      visible: Array.from({ length: MH }, () => Array(MW).fill(true)) });
    const messages = [];

    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");

    expect(player.hp).toBeLessThan(100);
    expect(bystander.hp).toBe(100);
    expect(messages.some(message => message.includes("同じ部屋に雷の魔法を放った"))).toBe(true);
  });

  it("25階フロックの部屋雷を反射すると術者へ返り、他の敵には当たらない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const flock = makeMonsterFromBase(FLOCK_REVENGE_BOSS, 1, 5, 5);
    Object.assign(flock, { aware: true, hp: 10, _phaseActionCount: 1, _movesMadeThisPhase: 0,
      _flockPendingSpell: "lightning_magic", turnAttacks: 0 });
    const player = makePlayer({ x: 8, y: 5, depth: 25, exp: 0, actionTime: 12, magicReflectTurns: 10 });
    const bystander = { id: "bystander", name: "同室の反射敵", x: 7, y: 6, hp: 100, maxHp: 100, def: 0, subtype: "magicreflect" };
    const dungeon = makeEmptyDg({ monsters: [flock, bystander],
      rooms: [{ x: 1, y: 1, w: 20, h: 12 }],
      visible: Array.from({ length: MH }, () => Array(MW).fill(true)) });
    const messages = [];

    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");

    expect(player.hp).toBe(100);
    expect(dungeon.monsters).not.toContain(flock);
    expect(bystander.hp).toBe(100);
    expect(messages.some(message => message.includes("魔法反射状態が逆襲のフロックの雷の魔法を跳ね返した"))).toBe(true);
  });
});

describe("敵の吹き飛ばしの杖の防御と通常命中", () => {
  it.each([1, 3])("Lv%sの通常命中は壁まで移動して規定のダメージを受ける", level => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), level, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const player = makePlayer({ x: 8, y: 5, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    dungeon.map[5][12] = T.WALL;
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect([player.x, player.y]).toEqual([11, 5]);
    expect(player.hp).toBe(level === 3 ? 80 : 90);
  });

  it.each(["core", "gravity", "sanctuary", "seal", "barrier", "magicImmune"])("%sで防がれた時はプレイヤーを動かさない", defense => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1,
      _movesMadeThisPhase: 0, sealed: defense === "seal" });
    const player = makePlayer({ x: 8, y: 5, exp: 0,
      rings: defense === "core" ? [{ type: "ring", effect: "core_ring" }] : [] });
    const dungeon = makeEmptyDg({ monsters: [mage], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    if (defense === "gravity") dungeon.pentacles.push({ kind: "gravity", x: 8, y: 5 });
    if (defense === "sanctuary") dungeon.pentacles.push({ kind: "sanctuary", blessed: true, x: 8, y: 5 });
    const obstacle = { id: "obstacle", name: "防御役", hp: 100, maxHp: 100, x: 7, y: 5, _phaseActionCount: 0,
      barrier: defense === "barrier" ? 1 : 0, magicImmune: defense === "magicImmune" };
    if (["barrier", "magicImmune"].includes(defense)) dungeon.monsters.push(obstacle);
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect([player.x, player.y]).toEqual([8, 5]);
    expect(player.hp).toBe(100);
    if (defense === "barrier") expect(obstacle.barrier).toBe(0);
  });
});

describe("敵の吹き飛ばしによる衝突撃破", () => {
  it.each([["player", 5], ["monster", 5], ["player", 25], ["monster", 25]])("吹き飛んだ%sとの衝突でHP%sの敵を正しく処理する", (kind, hp) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const player = makePlayer({ x: kind === "player" ? 8 : 10, y: 5, depth: 1, exp: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1,
      kind === "player" ? 10 : 8, 5);
    const stolen = { id: "stolen", name: "命の指輪", type: "ring", effect: "life", plus: 1 };
    Object.assign(victim, { hp, _phaseActionCount: 0, _stealthrowerHeldItem: stolen, heldItems: [stolen] });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    if (kind === "monster") {
      const pushed = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 7, 5);
      Object.assign(pushed, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
      dungeon.monsters.push(pushed);
    }
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(messages.some(message => message.includes("激突"))).toBe(true);
    if (hp === 5) {
      expect(dungeon.monsters).not.toContain(victim);
      expect(dungeon.items.filter(item => item.id === "stolen")).toHaveLength(1);
      expect(mage.monLevel).toBe(2);
    } else {
      expect(dungeon.monsters).toContain(victim);
      expect(victim.hp).toBe(20);
      expect(victim._stealthrowerHeldItem).toBe(stolen);
      expect(dungeon.items).toEqual([]);
      expect(mage.monLevel).toBe(1);
    }
    expect(player.exp).toBe(0);
  });

  it("敵が水へ吹き飛ばして倒した場合も、敵に撃破を帰属させる", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 7, 5);
    Object.assign(victim, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) dungeon.map[5 + dy][10 + dx] = T.WATER;
    }
    dungeon.map[5][11] = T.WALL;
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
  });
});

describe("敵の吹き飛ばしの杖が床の道具に当たる場合", () => {
  it.each([
    ["wand", "explode"], ["pot", "explode"], ["wand", "pitfall"], ["pot", "pitfall"],
  ])("壁で止まった%sと%sの処理後に壺や杖を元の階へ再配置しない", (type, effect) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const moved = type === "wand"
      ? { id: "moved", type, name: "眠りの杖", effect: "sleep", charges: 3, x: 7, y: 5 }
      : { id: "moved", type, name: "保存の壺", potEffect: "none", capacity: 3, x: 7, y: 5,
        contents: [{ id: "stored", type: "ring", name: "命の指輪", effect: "life", plus: 1 }] };
    const trap = { id: "landing-trap", name: effect === "explode" ? "地雷" : "落とし穴",
      effect, x: 8, y: 5, permanent: true };
    const player = makePlayer({ x: 10, y: 5, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage], traps: [trap], items: [moved],
      rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    // 壺は壁で割れてから中身が落ち、杖はそのまま床に落ちる。
    dungeon.map[5][9] = T.WALL;
    const bag = [];
    setPitfallBag(bag);
    try {
      moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    } finally { clearPitfallBag(); }
    expect(dungeon.items).toEqual([]);
    expect(player.hp).toBe(100);
    expect(bag).toHaveLength(effect === "pitfall" ? 1 : 0);
    if (effect === "pitfall") expect(bag[0].entity).toBe(type === "pot" ? moved.contents[0] : moved);
  });
});

describe("敵が飛ばした道具・大箱の撃破者", () => {
  it.each([
    ["weapon", 1], ["potion", 1], ["bigbox", 1],
    ["weapon", 100], ["potion", 100], ["bigbox", 100],
  ])("%sでHP%sの敵を攻撃した時、撃破と成長を正しく処理する", (type, hp) => {
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    const stolen = { id: "stolen", type: "ring", name: "命の指輪", effect: "life", plus: 1 };
    Object.assign(victim, { hp, maxHp: 100, _phaseActionCount: 0, _stealthrowerHeldItem: stolen, heldItems: [stolen] });
    const moved = type === "weapon"
      ? { id: "moved", type, name: "短剣", atk: 3, x: 7, y: 5 }
      : type === "potion"
        ? { id: "moved", type, name: "毒薬", effect: "poison", value: 0, x: 7, y: 5 }
        : { id: "moved", name: "合成の大箱", kind: "synthesis", capacity: 2, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0, atk: 3 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: type === "bigbox" ? [] : [moved],
      bigboxes: type === "bigbox" ? [moved] : [], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(messages.some(message => message.includes("杖を振った"))).toBe(true);
    expect(player.exp).toBe(0);
    if (hp === 1) {
      expect(dungeon.monsters).not.toContain(victim);
      expect(mage.monLevel).toBe(2);
      expect(dungeon.items.filter(item => item.id === "stolen")).toHaveLength(1);
    } else {
      expect(dungeon.monsters).toContain(victim);
      expect(victim.hp).toBeLessThan(100);
      expect(victim.hp).toBeGreaterThan(0);
      expect(mage.monLevel).toBe(1);
      expect(victim._stealthrowerHeldItem).toBe(stolen);
      expect(dungeon.items.filter(item => item.id === "stolen")).toHaveLength(0);
    }
  });

  it.each(["weapon", "potion", "bigbox"])("プレイヤー自身が%sを飛ばして倒した場合は従来どおり経験値が入る", type => {
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    victim.hp = 1;
    const moved = type === "weapon"
      ? { id: "moved", type, name: "短剣", atk: 3, x: 7, y: 5 }
      : type === "potion"
        ? { id: "moved", type, name: "毒薬", effect: "poison", value: 0, x: 7, y: 5 }
        : { id: "moved", name: "合成の大箱", kind: "synthesis", capacity: 2, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 5, y: 5, depth: 1, exp: 0, atk: 3 });
    const dungeon = makeEmptyDg({ monsters: [victim], items: type === "bigbox" ? [] : [moved],
      bigboxes: type === "bigbox" ? [moved] : [] });
    applyWandEffect("knockback", type === "bigbox" ? "bigbox" : "item", moved, 1, 0,
      dungeon, player, [], () => {});
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(42);
  });
});

describe("吹き飛ばされた大箱のプレイヤー命中", () => {
  it("敵の実際の杖処理でも、大箱は着地点の落とし穴から下階への移送へ渡る", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const stored = { id: "stored", type: "potion", name: "炎の薬", effect: "fire", value: 30 };
    const box = { id: "falling-box", name: "合成の大箱", kind: "synthesis", x: 7, y: 5, capacity: 2, contents: [stored] };
    const trap = { id: "landing", name: "落とし穴", effect: "pitfall", x: 8, y: 5, permanent: true };
    const blocker = { id: "blocker", name: "床道具", type: "weapon", x: 9, y: 5 };
    const player = makePlayer({ x: 10, y: 5, depth: 1 });
    const dungeon = makeEmptyDg({ monsters: [mage], bigboxes: [box], items: [blocker], traps: [trap], rooms: [{ x: 1, y: 1, w: 25, h: 10 }] });
    const bag = [];
    setPitfallBag(bag);
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.bigboxes).toEqual([]);
    expect(dungeon.items).toEqual([blocker]);
    expect(bag).toEqual([{ kind: "bigbox", entity: box }]);
    expect(box.contents).toEqual([stored]);
    expect(player.depth).toBe(1);
  });
  function hitPlayer({ level = 1, contents = false, hp = 100, sleepTurns = 0, blocked = false, diagonal = false, random = 0.1 } = {}) {
    vi.spyOn(Math, "random").mockReturnValue(random);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), level, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const stored = { id: "stored", type: "ring", name: "命の指輪", effect: "life", plus: 1 };
    const box = { id: "box", name: "合成の大箱", kind: "synthesis", capacity: 2,
      contents: contents ? [stored] : [], x: 7, y: diagonal ? 7 : 5 };
    const player = makePlayer({ x: 10, y: diagonal ? 10 : 5, depth: 1, exp: 0, hp, sleepTurns });
    const dungeon = makeEmptyDg({ monsters: [mage], bigboxes: [box],
      rooms: [{ x: 1, y: 1, w: 20, h: 20 }] });
    if (blocked) dungeon.traps.push({ id: "blocker", name: "落とし穴", effect: "pitfall", x: 8, y: 5, permanent: true });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(messages.some(message => message.includes("杖を振った"))).toBe(true);
    return { player, dungeon, box, stored, messages };
  }

  it.each([[1, false], [1, true], [3, false], [3, true]])("Lv%sが飛ばした箱に当たると22ダメージを受けて箱が壊れる（中身:%s）", (level, contents) => {
    const { player, dungeon, box, stored, messages } = hitPlayer({ level, contents });
    expect(player.hp).toBe(78);
    expect([player.x, player.y]).toEqual([10, 5]);
    expect(dungeon.bigboxes).not.toContain(box);
    expect(box.contents).toEqual([]);
    expect(dungeon.items.filter(item => item.id === stored.id)).toHaveLength(contents ? 1 : 0);
    if (contents) expect(dungeon.items.find(item => item.id === stored.id)).toMatchObject({ x: 9, y: 5 });
    expect(messages.filter(message => message.includes("激突！22ダメージ"))).toHaveLength(1);
  });
  it("斜めから飛んできた箱にも当たる", () => {
    const { player, dungeon, box, stored } = hitPlayer({ diagonal: true, contents: true });
    expect(player.hp).toBe(78);
    expect(dungeon.bigboxes).not.toContain(box);
    expect(dungeon.items.find(item => item.id === stored.id)).toMatchObject({ x: 9, y: 9 });
  });
  it("衝突でHP0以下になる場合は死因を箱の衝突として記録する", () => {
    const { player, dungeon, box } = hitPlayer({ hp: 10 });
    expect(player.hp).toBeLessThanOrEqual(0);
    expect(player.deathCause).toContain("合成の大箱");
    expect(dungeon.bigboxes).not.toContain(box);
  });
  it("眠っていても当たり、衝撃で目を覚ます", () => {
    const { player } = hitPlayer({ sleepTurns: 5 });
    expect(player.hp).toBe(78);
    expect(player.sleepTurns).toBe(0);
    expect(player.sleepInterruptedTurns).toBe(1);
  });
  it("プレイヤーより手前の罠を通過して箱が命中する", () => {
    const { player, dungeon, box, stored } = hitPlayer({ blocked: true, contents: true });
    expect(player.hp).toBe(78);
    expect(dungeon.bigboxes).not.toContain(box);
    expect(box.contents).toEqual([]);
    expect(dungeon.items.filter(item => item.id === stored.id)).toHaveLength(1);
    expect(dungeon.traps[0].revealed).not.toBe(true);
  });
  it.each([[0, 20], [0.999, 40]])("衝突ダメージの下限・上限を適用する（乱数:%s、ダメージ:%s）", (random, damage) => {
    const { player, dungeon, box } = hitPlayer({ random });
    expect(player.hp).toBe(100 - damage);
    expect(dungeon.bigboxes).not.toContain(box);
  });
});

describe("大箱の激突と破壊の順番", () => {
  it("ニトロ箱で通常敵を倒しても経験値と撃破ログは1回だけ", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 100, maxHp: 100 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 5, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim], bigboxes: [box] });
    const messages = [];
    const levelUp = vi.fn();
    fireWandBolt(player, dungeon, "knockback", 1, 0, messages, levelUp);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(victim.exp);
    expect(levelUp).toHaveBeenCalledOnce();
    expect(messages.filter(message => message.includes(`${victim.name}を倒した`))).toHaveLength(1);
    const collision = messages.findIndex(message => message.includes("激突"));
    const explosion = messages.findIndex(message => message.includes("ニトロ箱が爆発"));
    expect(collision).toBeLessThan(explosion);
  });

  it("敵が飛ばしたニトロ箱の激突で倒れた敵を爆発後に再撃破しない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 1, _phaseActionCount: 0 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], bigboxes: [box], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
    expect(messages.filter(message => message.includes(victim.name) && message.includes("倒され"))).toHaveLength(1);
    expect(messages.filter(message => message.includes(`${victim.name}を倒した`))).toHaveLength(0);
  });

  it("撃破時の盗品が地雷を起動しても衝突済みのニトロ箱を再び爆発させない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    const stolen = { id: "stolen", name: "命の指輪", type: "ring", effect: "life", plus: 1 };
    Object.assign(victim, { hp: 1, _phaseActionCount: 0, heldItems: [stolen], _stealthrowerHeldItem: stolen });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 8, y: 5 };
    const mine = { id: "mine", name: "地雷", effect: "explode", x: 9, y: 5, permanent: true };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], bigboxes: [box], traps: [mine],
      rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(messages.filter(message => message.startsWith("ニトロ箱が爆発した！"))).toHaveLength(1);
    expect(messages.filter(message => message.startsWith("地雷が発動！"))).toHaveLength(1);
    expect(dungeon.bigboxes).not.toContain(box);
    expect(mage.monLevel).toBe(2);
    expect(player.exp).toBe(0);
  });

  it("爆発で復活した敵へ、同じ箱の激突ダメージを後から追加しない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 100, maxHp: 100 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 5, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim], bigboxes: [box],
      pentacles: [{ id: "revival", kind: "revival", name: "復活の魔方陣", x: 9, y: 5 }] });
    const messages = [];
    fireWandBolt(player, dungeon, "knockback", 1, 0, messages, () => {});
    expect(dungeon.monsters).toContain(victim);
    expect(victim.hp).toBe(100);
    expect(player.exp).toBe(0);
    expect(messages.filter(message => message.includes("HP全回復"))).toHaveLength(1);
  });

  it("ボスは激突の後のHPを基準にニトロ箱の割合ダメージを受ける", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = { id: "boss", name: "ボス", x: 9, y: 5, hp: 100, maxHp: 100, isBoss: true, exp: 100 };
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 5, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim], bigboxes: [box] });
    fireWandBolt(player, dungeon, "knockback", 1, 0, [], () => {});
    expect(victim.hp).toBe(45); // 100→激突40で60→爆発15で45
    expect(player.exp).toBe(0);
    expect(dungeon.monsters).toContain(victim);
  });

  it("プレイヤーへ当てたニトロ箱も激突1回・爆発1回の順に処理する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 10, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage], bigboxes: [box], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(player.hp).toBe(15); // 100→激突40で60→爆発45で15
    expect(messages.filter(message => message.includes("激突！40ダメージ"))).toHaveLength(1);
    expect(messages.filter(message => message.startsWith("ニトロ箱が爆発した！"))).toHaveLength(1);
    expect(dungeon.bigboxes).not.toContain(box);
  });
});

describe("敵が飛ばしたニトロ箱の爆風の撃破者", () => {
  it.each(["monster", "player", "wall"])("%sに当てた箱の爆風で倒した敵も使用者の撃破になる", target => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1,
      target === "player" ? 10 : 9, 6);
    const stolen = { id: "stolen", name: "命の指輪", type: "ring", effect: "life", plus: 1 };
    Object.assign(collateral, { hp: 100, maxHp: 100, _phaseActionCount: 0,
      heldItems: [stolen], _stealthrowerHeldItem: stolen });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: target === "player" ? 10 : 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, collateral], bigboxes: [box], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    if (target === "monster") {
      const direct = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
      Object.assign(direct, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
      dungeon.monsters.push(direct);
    } else if (target === "wall") dungeon.map[5][9] = T.WALL;
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(messages.some(message => message.startsWith("ニトロ箱が爆発した！"))).toBe(true);
    expect(dungeon.monsters).not.toContain(collateral);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(target === "monster" ? 3 : 2);
    expect(dungeon.items.filter(item => item.id === stolen.id)).toHaveLength(1);
  });

  it("爆風で使用者自身も倒れた場合、他の敵の経験値をプレイヤーへ振り替えない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 8, 5);
    Object.assign(victim, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 6, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], bigboxes: [box], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(mage);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
  });

  it.each(["nitro", "gunpowder"])("誘爆した%sの爆風にも最初の使用者を引き継ぐ", chainedType => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const direct = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(direct, { hp: 1, _phaseActionCount: 0 });
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 11, 6);
    Object.assign(collateral, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const chained = chainedType === "nitro"
      ? { id: "chained", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 9, y: 6 }
      : { id: "chained", name: "火薬壺", type: "pot", potEffect: "gunpowder", capacity: 3, contents: [], x: 9, y: 6 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, direct, collateral],
      bigboxes: chainedType === "nitro" ? [box, chained] : [box],
      items: chainedType === "gunpowder" ? [chained] : [], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(dungeon.monsters).not.toContain(collateral);
    expect(messages.filter(message => message.includes("が爆発した！5×5"))).toHaveLength(2);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(3);
  });

  it("爆風で倒れたボスも使用者の撃破になる", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const direct = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(direct, { hp: 1, _phaseActionCount: 0 });
    const boss = { id: "boss", name: "ボス", x: 9, y: 6, hp: 1, maxHp: 100, exp: 200,
      isBoss: true, bossTier: 1, _phaseActionCount: 0 };
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, direct, boss], bigboxes: [box], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(boss);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(3);
    expect(dungeon.items.some(item => item.name === "ボスの財宝")).toBe(true);
  });

  it("プレイヤーが飛ばした箱の爆風で倒した場合は従来どおり経験値が入る", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 100, maxHp: 100 });
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 6);
    Object.assign(collateral, { hp: 100, maxHp: 100 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 5, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim, collateral], bigboxes: [box] });
    fireWandBolt(player, dungeon, "knockback", 1, 0, [], () => {});
    expect(dungeon.monsters).toEqual([]);
    expect(player.exp).toBe(52);
  });

  it.each(["fire_wand", "soften"])("敵の%sでニトロ箱を直接壊した場合にも撃破者を渡す", effect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 8, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], bigboxes: [box] });
    applyWandEffect(effect, "bigbox", box, 1, 0, dungeon, player, [], () => {}, null, 1, null, 0, mage, null, false, mage);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
  });
});

describe("敵の実際の行動から大箱へ投入する場合", () => {
  it.each(["nitro", "scatter"].flatMap(kind => ["pitfall", "explode"].map(effect => [kind, effect])))("%sへの投入効果から飛ばされた先の%sも敵用罠処理へ渡す", (kind, effect) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(caster, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    Object.assign(victim, { hp: 1, _phaseActionCount: 0 });
    const item = kind === "nitro"
      ? { id: "flying", name: "短剣", type: "weapon", atk: 3, x: 7, y: 5 }
      : { id: "flying", name: "ふきとばしの杖", type: "wand", effect: "knockback", charges: 0, x: 7, y: 5 };
    const box = { id: "box", name: "大箱", kind, capacity: 3, contents: [], x: 9, y: 5 };
    const wand = { id: "blast-wand", name: "ふきとばしの杖", type: "wand", effect: "knockback", charges: 4, x: 11, y: 5 };
    const trap = { id: "landing", name: effect === "pitfall" ? "落とし穴" : "地雷", effect, x: kind === "nitro" ? 22 : 2, y: 5, permanent: true };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], items: kind === "nitro" ? [item, wand] : [item], bigboxes: [box], traps: [trap], rooms: [{ x: 1, y: 1, w: 26, h: 10 }] });
    dungeon.map[5][23] = T.WALL;
    const state = { player, dungeon, ident: new Set() };
    const callbacks = moveEnemiesFor(state);
    callbacks.moveMons(dungeon, player, [], "attackOnly");
    if (effect === "pitfall") {
      expect(callbacks.chgFloor).toHaveBeenCalledOnce();
      expect(player.depth).toBe(2);
      expect(state.dungeon).toBe(callbacks.destination);
    } else {
      expect(callbacks.chgFloor).not.toHaveBeenCalled();
      expect(player.hp).toBe(48);
      expect(dungeon._pendingMineExplosion).toBeUndefined();
    }
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
    expect(dungeon.items).not.toContain(item);
  });

  it.each(["archer", "potionthrower"])("%sが直接放った道具が拡散箱に入った場合も射手の撃破になる", baseKind => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === baseKind), 1, 5, 5);
    Object.assign(caster, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 8, 6);
    Object.assign(victim, { hp: 1, kind: "undead", _phaseActionCount: 0 });
    const box = { id: "box", name: "拡散の大箱", kind: "scatter", capacity: 3, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 9, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], bigboxes: [box], rooms: [{ x: 1, y: 1, w: 15, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
    expect(box.contents).toEqual([]);
    expect(box.capacity).toBe(2);
  });

  it.each(["nitro", "scatter"])("吹き飛ばした床道具が%sへ入った後も使用者を保持する", kind => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(caster, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    Object.assign(victim, { hp: 1, _phaseActionCount: 0 });
    const item = { id: "flying", name: "短剣", type: "weapon", atk: 3, x: 7, y: 5 };
    const box = { id: "box", name: kind === "nitro" ? "ニトロ箱" : "拡散の大箱", kind, capacity: 3, contents: [], x: 9, y: 5 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], items: [item], bigboxes: [box], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
    expect(dungeon.items).not.toContain(item);
  });
});

describe("敵が飛ばした壺の破壊効果の撃破者", () => {
  it.each(["potion", "explosion"])("敵由来の%sで所持中の火薬壺が割れて爆発が広がる場合も使用者を維持する", route => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 12, 6);
    const pot = { id: "carried-pot", type: "pot", name: "火薬壺", potEffect: "gunpowder", capacity: 3, contents: [] };
    const player = makePlayer({ x: 10, y: 5, hp: 1000, maxHp: 1000, depth: 1, exp: 0, inventory: [pot] });
    const dungeon = makeEmptyDg({ monsters: [caster, victim] });
    if (route === "potion") applyPotionEffect("fire", 10, "player", player, dungeon, player, [], () => {}, false, false, caster);
    else doGunpowderExplosion(8, 5, dungeon, player, [], () => {}, "ニトロ箱", caster);
    expect(player.inventory).not.toContain(pot);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
  });

  it.each(["dragon", "firedemon"])("%sの炎が所持中の火薬壺を割った場合も攻撃した敵に撃破を帰属させる", baseKind => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === baseKind), 1, baseKind === "dragon" ? 5 : 9, 5);
    Object.assign(caster, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 11, 6);
    victim._phaseActionCount = 0;
    const pot = { id: "carried-pot", type: "pot", name: "火薬壺", potEffect: "gunpowder", capacity: 3, contents: [] };
    const player = makePlayer({ x: 10, y: 5, hp: 1000, maxHp: 1000, depth: 1, exp: 0, inventory: [pot], paralyzeTurns: 10 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(player.inventory).not.toContain(pot);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
  });

  it.each(["heal_pot", "gunpowder"])("プレイヤーが飛ばした%sの破壊効果で倒すと従来どおり経験値が入る", potEffect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    Object.assign(victim, { kind: "undead", hp: 100, maxHp: 100 });
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    Object.assign(collateral, { hp: 100, maxHp: 100 });
    const pot = { id: "flying-pot", type: "pot", name: "壺", potEffect, capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 5, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim, collateral], items: [pot] });
    fireWandBolt(player, dungeon, "knockback", 1, 0, [], () => {});
    expect(player.exp).toBe(potEffect === "gunpowder" ? 52 : 42);
  });

  it("敵が飛ばした回復の壺も通常の生きた敵は従来どおり回復する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(caster, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 50, maxHp: 100, _phaseActionCount: 0 });
    const pot = { id: "flying-pot", type: "pot", name: "回復の壺", potEffect: "heal_pot", capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], items: [pot], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(victim.hp).toBe(100);
    expect(caster.monLevel).toBe(1);
    expect(player.exp).toBe(0);
  });

  it.each(["pitfall", "explode"])("飛ばした火薬壺の爆風が杖を壊した先の%sも敵用罠処理へ渡す", effect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(caster, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const pot = { id: "flying-pot", type: "pot", name: "火薬壺", potEffect: "gunpowder", capacity: 3, contents: [], x: 7, y: 5 };
    const wand = { id: "blast-wand", type: "wand", name: "ふきとばしの杖", effect: "knockback", charges: 4, x: 11, y: 5 };
    const remaining = { id: "remaining-scroll", type: "scroll", name: "地図の巻物", effect: "map", x: 11, y: 7 };
    const trap = { id: "landing", name: effect === "pitfall" ? "落とし穴" : "地雷", effect, x: 22, y: 5, permanent: true };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], items: [pot, wand, remaining], traps: [trap], rooms: [{ x: 1, y: 1, w: 26, h: 12 }] });
    dungeon.map[5][23] = T.WALL;
    const state = { player, dungeon, ident: new Set() };
    const callbacks = moveEnemiesFor(state);
    callbacks.moveMons(dungeon, player, [], "attackOnly");
    if (effect === "pitfall") {
      expect(callbacks.chgFloor).toHaveBeenCalledOnce();
      expect(state.dungeon).toBe(callbacks.destination);
      expect(player.depth).toBe(2);
      expect(dungeon.items).toContain(remaining);
    } else {
      expect(player.hp).toBe(48);
      expect(dungeon._pendingMineExplosion).toBeUndefined();
      expect(dungeon.items).not.toContain(remaining);
    }
    expect(player.exp).toBe(0);
    expect(dungeon.items).not.toContain(pot);
    expect(dungeon.items).not.toContain(wand);
  });

  it.each(["lightning", "godsparkwand"])("敵の%sで床の火薬壺を壊した場合も敵に撃破を帰属させる", effect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    const pot = { id: "floor-pot", type: "pot", name: "火薬壺", potEffect: "gunpowder", capacity: 3, contents: [], x: 8, y: 5 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], items: [pot] });
    applyWandEffect(effect, "item", pot, 1, 0, dungeon, player, [], () => {}, null, 1, null, 0, caster, null, false, caster);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
    expect(dungeon.items).not.toContain(pot);
  });

  it.each(["fire_wand", "lightning"])("敵の%sが所持中の火薬壺を割った爆発にも使用者を引き継ぐ", wandEffect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "wizard"), 1, 5, 5);
    Object.assign(caster, { wandEffect, randomElementalWands: false, aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 11, 6);
    victim._phaseActionCount = 0;
    const pot = { id: "carried-pot", type: "pot", name: "火薬壺", potEffect: "gunpowder", capacity: 3, contents: [] };
    const player = makePlayer({ x: 10, y: 5, depth: 1, exp: 0, inventory: [pot] });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(player.inventory).not.toContain(pot);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
  });

  it("敵の雷の杖の実際の弾道が床の火薬壺に命中しても使用者を失わない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "wizard"), 1, 5, 5);
    Object.assign(caster, { wandEffect: "lightning", randomElementalWands: false, aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    victim._phaseActionCount = 0;
    const pot = { id: "floor-pot", type: "pot", name: "火薬壺", potEffect: "gunpowder", capacity: 3, contents: [], x: 8, y: 5 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], items: [pot], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
    expect(dungeon.items).not.toContain(pot);
  });

  it.each(["heal_pot", "gunpowder"])("%sの破壊効果で倒した敵は飛ばした使用者の撃破になる", potEffect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    const stolen = { id: "stolen-pot", name: "命の指輪", type: "ring", effect: "life", plus: 1 };
    Object.assign(victim, { kind: "undead", hp: 100, maxHp: 100, _phaseActionCount: 0, heldItems: [stolen], _stealthrowerHeldItem: stolen });
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    Object.assign(collateral, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const pot = { id: "flying-pot", type: "pot", name: potEffect === "heal_pot" ? "回復の壺" : "火薬壺", potEffect, capacity: 1, contents: [], x: 7, y: 5 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim, collateral], items: [pot], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(potEffect === "gunpowder" ? 3 : 2);
    expect(dungeon.monsters.includes(collateral)).toBe(potEffect !== "gunpowder");
    expect(dungeon.items.filter(item => item.id === stolen.id)).toHaveLength(1);
    expect(dungeon.items).not.toContain(pot);
  });

  it("飛ばした火薬壺の爆発で使用者が自滅しても経験値をプレイヤーに振り替えない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 7, 5);
    Object.assign(victim, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const pot = { id: "flying-pot", type: "pot", name: "火薬壺", potEffect: "gunpowder", capacity: 3, contents: [], x: 6, y: 5 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [pot], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(mage);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
  });
});

describe("ニトロ箱の爆風で壊れる杖", () => {
  it.each(["direct", "nitro", "gunpowder", "dead-caster"].flatMap(route => ["pitfall", "explode"].map(effect => [route, effect])))("%sの爆風で壊れた杖が飛ばした先の%sを敵行動中に処理する", (route, effect) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const centerX = route === "dead-caster" ? 7 : 8;
    const direct = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, centerX + 1, 5);
    Object.assign(direct, { hp: 1, _phaseActionCount: 0 });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: centerX - 1, y: 5 };
    const wandX = route === "direct" || route === "dead-caster" ? centerX + 2 : centerX + 4;
    const wand = { id: "blast-wand", type: "wand", name: "ふきとばしの杖", effect: "knockback", charges: 4, x: wandX, y: 5 };
    const destroyedBefore = { id: "destroyed-before", type: "scroll", name: "地図の巻物", effect: "map", x: wandX, y: 6 };
    const remaining = { id: "remaining-scroll", type: "scroll", name: "地図の巻物", effect: "map", x: wandX, y: 7 };
    const trap = { id: "landing", name: effect === "pitfall" ? "落とし穴" : "地雷", effect, x: wandX + 11, y: 5, permanent: true };
    const player = makePlayer({ x: wandX + 1, y: 5, depth: 1, exp: 0 });
    const childBox = { id: "child-nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: centerX + 2, y: 6 };
    const childPot = { id: "child-pot", name: "火薬壺", type: "pot", potEffect: "gunpowder", capacity: 3, contents: [], x: 10, y: 6 };
    const sibling = route === "gunpowder"
      ? { ...childPot, id: "remaining-pot", y: 7 }
      : { ...childBox, id: "remaining-box", y: 7 };
    const dungeon = makeEmptyDg({ monsters: [mage, direct], bigboxes: route === "nitro" ? [box, childBox] : [box],
      items: route === "gunpowder" ? [childPot, destroyedBefore, wand, remaining] : [destroyedBefore, wand, remaining], traps: [trap], rooms: [{ x: 1, y: 1, w: 27, h: 12 }] });
    if (route === "gunpowder") dungeon.items.push(sibling);
    else dungeon.bigboxes.push(sibling);
    dungeon.map[5][wandX + 12] = T.WALL;
    const state = { player, dungeon, ident: new Set() };
    const callbacks = moveEnemiesFor(state);
    const messages = [];
    callbacks.moveMons(dungeon, player, messages, "attackOnly");
    if (effect === "pitfall") {
      expect(callbacks.chgFloor).toHaveBeenCalledOnce();
      expect(player.depth).toBe(2);
      expect(state.dungeon).toBe(callbacks.destination);
      expect(dungeon.items).toContain(remaining);
      expect(route === "gunpowder" ? dungeon.items : dungeon.bigboxes).toContain(sibling);
    } else {
      expect(callbacks.chgFloor).not.toHaveBeenCalled();
      expect(player.hp).toBe(48);
      expect(dungeon._pendingMineExplosion).toBeUndefined();
      expect(messages.filter(message => message === "地雷が発動！")).toHaveLength(1);
      expect(dungeon.items).not.toContain(remaining);
      expect(route === "gunpowder" ? dungeon.items : dungeon.bigboxes).not.toContain(sibling);
    }
    expect(dungeon.items).not.toContain(wand);
    expect(dungeon.items).not.toContain(destroyedBefore);
    expect(player.exp).toBe(0);
    expect(dungeon.monsters.includes(mage)).toBe(route !== "dead-caster");
  });

  it.each([false, true])("敵の箱の爆風で壊れた杖の撃破者を引き継ぐ（使用者死亡:%s）", casterDies => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const centerX = casterDies ? 7 : 8;
    const direct = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, centerX + 1, 5);
    Object.assign(direct, { hp: 1, _phaseActionCount: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, centerX + 3, 6);
    const stolen = { id: "stolen-blast", name: "命の指輪", type: "ring", effect: "life", plus: 1 };
    Object.assign(victim, { hp: 1, _phaseActionCount: 0, heldItems: [stolen], _stealthrowerHeldItem: stolen });
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: centerX - 1, y: 5 };
    const wand = { id: "blast-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 2, x: centerX + 2, y: 6 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, direct, victim], bigboxes: [box], items: [wand], rooms: [{ x: 1, y: 1, w: 22, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(casterDies ? 2 : 3);
    expect(dungeon.monsters.includes(mage)).toBe(!casterDies);
    expect(dungeon.items.filter(item => item.id === stolen.id)).toHaveLength(1);
    expect(dungeon.items).not.toContain(wand);
  });

  it.each(["gunpowder", "mine", "timebomb"])("%sで壊れた杖がニトロ箱を起爆しても同じ杖を二度壊さない", route => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const wand = { id: "blast-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 2, x: 10, y: 6 };
    const box = { id: "nitro", name: "ニトロ箱", kind: "nitro", capacity: 1, contents: [], x: 11, y: 6 };
    const player = makePlayer({ x: 13, y: 5 });
    const dungeon = makeEmptyDg({ items: [wand], bigboxes: [box] });
    const messages = [];
    if (route === "gunpowder") doGunpowderExplosion(8, 5, dungeon, player, messages, () => {});
    else if (route === "mine") doExplosion(9, 5, dungeon, player, messages, null, "地雷", null, () => {}, true, false, true);
    else doTimeBombExplosion(8, 5, dungeon, player, messages, () => {});
    expect(messages.filter(message => message.startsWith('杖「炎の杖」が爆発で壊れ'))).toHaveLength(1);
    expect(messages.filter(message => message.startsWith("ニトロ箱が爆発した！5×5"))).toHaveLength(1);
    expect(dungeon.items).not.toContain(wand);
    expect(dungeon.bigboxes).toEqual([]);
  });

  it.each([true, false])("爆風で壊れた杖の威力を使用者で区別する（敵由来:%s）", enemySource => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 11, 6);
    Object.assign(victim, { hp: 100, maxHp: 100 });
    const wand = { id: "blast-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 2, x: 10, y: 6 };
    const player = makePlayer({ x: 13, y: 5, weapon: { name: "アサメ", type: "weapon", atk: 2, ability: "magic_power" } });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand] });
    doGunpowderExplosion(8, 5, dungeon, player, [], () => {}, "ニトロ箱", enemySource ? mage : null);
    expect(victim.hp).toBe(enemySource ? 40 : 10);
  });

  it("敵由来の爆風で壊れた杖が倒したボスの報酬も一度だけ出る", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    const boss = { id: "boss", name: "ボス", x: 11, y: 6, hp: 1, maxHp: 100, exp: 200, isBoss: true, bossTier: 1 };
    const wand = { id: "blast-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 2, x: 10, y: 6 };
    const player = makePlayer({ x: 13, y: 5, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, boss], items: [wand] });
    doGunpowderExplosion(8, 5, dungeon, player, [], () => {}, "ニトロ箱", mage);
    expect(dungeon.monsters).not.toContain(boss);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
    expect(dungeon.items.filter(item => item.name === "ボスの財宝")).toHaveLength(1);
  });

  it.each([0, 2])("プレイヤー由来の爆風で残回数%sの杖が壊れる場合の効果を維持する", charges => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 11, 6);
    victim.hp = 1;
    const wand = { id: "blast-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges, x: 10, y: 6 };
    const player = makePlayer({ x: 13, y: 5, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim], items: [wand] });
    doGunpowderExplosion(8, 5, dungeon, player, [], () => {});
    expect(dungeon.items).not.toContain(wand);
    expect(dungeon.monsters.includes(victim)).toBe(charges === 0);
    expect(player.exp).toBe(charges === 0 ? 0 : 42);
  });
});

describe("敵が飛ばして壊した床の杖の使用者", () => {
  it.each([2, 4])("破壊効果で階移動したら元の階の隣接効果と残りの発動を打ち切る（残回数%s）", charges => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 10, 6);
    Object.assign(victim, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const wand = { id: "flying-wand", type: "wand", name: "ふきとばしの杖", effect: "knockback", charges, x: 7, y: 5 };
    const trap = { id: "landing", name: "落とし穴", effect: "pitfall", x: 8, y: 3, permanent: true };
    const remainingItem = { id: "under-player", type: "ring", name: "命の指輪", effect: "life", plus: 1, x: 10, y: 5 };
    const player = makePlayer({ x: 10, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand, remainingItem], traps: [trap], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    dungeon.map[2][7] = T.WALL;
    const state = { player, dungeon, ident: new Set() };
    const callbacks = moveEnemiesFor(state);
    const messages = [];
    callbacks.moveMons(dungeon, player, messages, "attackOnly");
    expect(callbacks.chgFloor).toHaveBeenCalledOnce();
    expect(player.depth).toBe(2);
    expect(state.dungeon).toBe(callbacks.destination);
    expect([victim.x, victim.y, victim.hp]).toEqual([10, 6, 100]);
    expect(dungeon.items).toContain(remainingItem);
    expect([remainingItem.x, remainingItem.y]).toEqual([10, 5]);
    expect(messages.some(message => message.includes(`${victim.name}が吹き飛んだ`))).toBe(false);
    expect(dungeon.items).not.toContain(wand);
  });

  it.each(["none", "explode"])("同じ階で移動した場合は周囲効果と追加発動を継続する（着地罠:%s）", trapEffect => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 10, 6);
    Object.assign(victim, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const wand = { id: "flying-wand", type: "wand", name: "ふきとばしの杖", effect: "knockback", charges: 4, x: 7, y: 5 };
    const remainingItem = { id: "under-player", type: "ring", name: "命の指輪", effect: "life", plus: 1, x: 10, y: 5 };
    const player = makePlayer({ x: 10, y: 5, depth: 1 });
    const traps = trapEffect === "none" ? [] : [{ id: "landing", name: "地雷", effect: "explode", x: 8, y: 3, permanent: true }];
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand, remainingItem], traps, rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    dungeon.map[2][7] = T.WALL;
    const callbacks = moveEnemiesFor({ player, dungeon, ident: new Set() });
    callbacks.moveMons(dungeon, player, [], "attackOnly");
    expect(callbacks.chgFloor).not.toHaveBeenCalled();
    expect(player.depth).toBe(1);
    expect([victim.x, victim.y, victim.hp]).toEqual([10, 16, 95]);
    const landedItem = dungeon.items.find(item => item.id === remainingItem.id);
    expect(landedItem ? [landedItem.x, landedItem.y] : null).not.toEqual([10, 5]);
    expect(dungeon._pendingMineExplosion).toBeUndefined();
  });

  it("軟化で別の杖が壊れ階移動した場合も、元の軟化効果による壁の変化を止める", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const flying = { id: "flying-wand", type: "wand", name: "軟化の杖", effect: "soften", charges: 4, x: 7, y: 5 };
    const chained = { id: "chained-wand", type: "wand", name: "ふきとばしの杖", effect: "knockback", charges: 2, x: 9, y: 4 };
    const trap = { id: "landing", name: "落とし穴", effect: "pitfall", x: 20, y: 15, permanent: true };
    const player = makePlayer({ x: 10, y: 5, depth: 1 });
    const dungeon = makeEmptyDg({ monsters: [mage], items: [flying, chained], traps: [trap], rooms: [{ x: 1, y: 1, w: 25, h: 17 }] });
    dungeon.map[16][21] = T.WALL;
    dungeon.map[4][11] = T.WALL;
    const state = { player, dungeon, ident: new Set() };
    const callbacks = moveEnemiesFor(state);
    callbacks.moveMons(dungeon, player, [], "attackOnly");
    expect(callbacks.chgFloor).toHaveBeenCalledOnce();
    expect(player.depth).toBe(2);
    expect(state.dungeon).toBe(callbacks.destination);
    expect(dungeon.map[4][11]).toBe(T.WALL);
    expect(dungeon.items.some(item => item.x === 11 && item.y === 4)).toBe(false);
    expect(dungeon.items).not.toContain(flying);
    expect(dungeon.items).not.toContain(chained);
  });

  it.each([["fire_wand", 0], ["fire_wand", 2], ["dig", 0], ["dig", 2]])("%sの残回数%sで敵を倒した場合も元の使用者の撃破になる", (effect, charges) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    const stolen = { id: "stolen", name: "命の指輪", type: "ring", effect: "life", plus: 1 };
    Object.assign(victim, { hp: 1, _phaseActionCount: 0, heldItems: [stolen], _stealthrowerHeldItem: stolen });
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    Object.assign(collateral, { hp: 1, _phaseActionCount: 0 });
    const wand = { id: "flying-wand", type: "wand", name: effect === "dig" ? "穴掘りの杖" : "炎の杖", effect, charges, x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim, collateral], items: [wand], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(effect === "fire_wand" && charges > 0 ? 3 : 2);
    expect(dungeon.items.filter(item => item.id === stolen.id)).toHaveLength(1);
    expect(dungeon.items).not.toContain(wand);
    if (effect === "fire_wand" && charges > 0) expect(dungeon.monsters).not.toContain(collateral);
    else expect(dungeon.monsters).toContain(collateral);
  });

  it.each([0, 2].flatMap(charges => ["bless_wand", "curse_wand", "godsparkwand", "vitality_swap"].map(effect => [effect, charges])))("飛ばした%sの残回数%sの特殊ダメージにも撃破者を渡す", (effect, charges) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 1, _phaseActionCount: 0 });
    if (effect === "bless_wand" || effect === "curse_wand") victim.kind = "undead";
    if (effect === "vitality_swap") Object.assign(victim, { isBoss: true, bossTier: 1, y: charges > 0 ? 6 : 5 });
    const center = charges > 0 && effect === "vitality_swap"
      ? Object.assign(makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5), { _phaseActionCount: 0 })
      : null;
    const wand = { id: "flying-wand", type: "wand", name: "杖", effect, charges, cursed: effect === "curse_wand", x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim, ...(center ? [center] : [])], items: [wand], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
  });

  it.each([0, 2].flatMap(charges => ["water", "sanctuary", "boss-sanctuary"].map(terrain => [terrain, charges])))("飛ばした場所替えの杖で%sへ移動した敵の撃破者を保持する（残回数%s）", (terrain, charges) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 1, _phaseActionCount: 0 });
    if (terrain === "boss-sanctuary") Object.assign(victim, { isBoss: true, bossTier: 1 });
    const wand = { id: "flying-wand", type: "wand", name: "場所替えの杖", effect: "swap", charges, x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    if (terrain === "water") {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) dungeon.map[5 + dy][12 + dx] = T.WATER;
      }
    }
    else dungeon.pentacles.push({ kind: "sanctuary", x: 12, y: 5 });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
  });

  it("飛ばした炎の杖がプレイヤーに当たった場合、周囲の敵の撃破も敵の使用者に帰属する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 10, 6);
    Object.assign(victim, { hp: 1, _phaseActionCount: 0 });
    const wand = { id: "flying-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 2, x: 7, y: 5 };
    const player = makePlayer({ x: 10, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(player.hp).toBe(70);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
    expect(dungeon.monsters).not.toContain(victim);
  });

  it.each(["pitfall", "explode"])("飛ばした吹き飛ばしの杖の破壊効果で%sへ着地しても、その場で解決する", effect => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const wand = { id: "flying-wand", type: "wand", name: "ふきとばしの杖", effect: "knockback", charges: 2, x: 7, y: 5 };
    const trap = { id: "landing", name: effect === "pitfall" ? "落とし穴" : "地雷", effect, x: 8, y: 3, permanent: true };
    const player = makePlayer({ x: 10, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage], items: [wand], traps: [trap], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    dungeon.map[2][7] = T.WALL;
    const state = { player, dungeon, ident: new Set() };
    const messages = [];
    const callbacks = moveEnemiesFor(state);
    callbacks.moveMons(dungeon, player, messages, "attackOnly");
    if (effect === "pitfall") {
      expect(callbacks.chgFloor).toHaveBeenCalledOnce();
      expect(player.depth).toBe(2);
      expect(state.dungeon).toBe(callbacks.destination);
    } else {
      expect(player.hp).toBe(45);
      expect(dungeon._pendingMineExplosion).toBeUndefined();
      expect(messages.filter(message => message === "地雷が発動！")).toHaveLength(1);
    }
  });

  it.each([["fire_wand", 40], ["dig", 85]])("敵が飛ばした%sの効果をプレイヤーの武器で増幅しない", (effect, expectedHp) => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(victim, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const wand = { id: "flying-wand", type: "wand", name: "杖", effect, charges: 2, x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0,
      weapon: { name: "アサメ", type: "weapon", atk: 2, ability: "magic_power" } });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(victim.hp).toBe(expectedHp);
  });

  it.each([0, 2])("プレイヤー自身が飛ばした残回数%sの杖の経験値は維持する", charges => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    victim.hp = 1;
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    collateral.hp = 1;
    const wand = { id: "flying-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges, x: 7, y: 5 };
    const player = makePlayer({ x: 5, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim, collateral], items: [wand] });
    fireWandBolt(player, dungeon, "knockback", 1, 0, [], () => {});
    expect(player.exp).toBe(charges === 0 ? 42 : 52);
  });

  it.each(["soften", "dig"])("敵の%sで床の杖を直接壊した場合も破壊効果の撃破者を引き継ぐ", effect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 8, 6);
    victim.hp = 1;
    const wand = { id: "broken-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 2, x: 8, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand] });
    applyWandEffect(effect, "item", wand, 1, 0, dungeon, player, [], () => {}, null, 1, null, 0, mage, null, false, mage);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
    expect(dungeon.items).not.toContain(wand);
  });

  it("飛ばした軟化の杖が隣の炎の杖を壊した場合も元の使用者を引き継ぐ", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const direct = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(direct, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 10, 6);
    Object.assign(victim, { hp: 1, _phaseActionCount: 0 });
    const flying = { id: "flying-wand", type: "wand", name: "軟化の杖", effect: "soften", charges: 2, x: 7, y: 5 };
    const chained = { id: "chained-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 2, x: 9, y: 6 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, direct, victim], items: [flying, chained], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(dungeon.monsters).toContain(direct);
    expect(dungeon.items).not.toContain(flying);
    expect(dungeon.items).not.toContain(chained);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
  });

  it.each(["dig", "soften"])("敵が飛ばした呪われた%sの壁生成ダメージにも撃破者を渡す", effect => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const direct = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 5);
    Object.assign(direct, { hp: 100, maxHp: 100, _phaseActionCount: 0 });
    const collateral = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    Object.assign(collateral, { hp: 1, _phaseActionCount: 0 });
    const wand = { id: "cursed-wand", type: "wand", name: "杖", effect, cursed: true, charges: 2, x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, direct, collateral], items: [wand], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, [], "attackOnly");
    expect(dungeon.monsters).not.toContain(collateral);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
    expect(direct.hp).toBe(100);
  });

  it("残回数4の複数回の破壊効果も元の使用者の撃破として扱う", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const mage = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    Object.assign(mage, { aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "stealthrower"), 1, 9, 5);
    Object.assign(victim, { hp: 45, maxHp: 100, _phaseActionCount: 0 });
    const wand = { id: "flying-wand", type: "wand", name: "炎の杖", effect: "fire_wand", charges: 4, x: 7, y: 5 };
    const player = makePlayer({ x: 12, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [mage, victim], items: [wand], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    const messages = [];
    moveEnemiesFor({ player, dungeon, ident: new Set() }).moveMons(dungeon, player, messages, "attackOnly");
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(mage.monLevel).toBe(2);
    expect(messages.filter(message => message.includes("はぐれ乱波に命中！30ダメージ"))).toHaveLength(2);
  });
});

describe("敵の杖弾・バリア・状態防止・呪いの壺・擬態テレポ同期", () => {
  const makeMage = (wandEffect, x = 5, y = 5) => {
    const base = MONS.find(mon => mon.baseKind === "witchdoc");
    const mage = makeMonsterFromBase(base, 1, x, y);
    Object.assign(mage, { wandEffect, randomStatusWands: false, randomElementalWands: false, aware: true, alwaysUseSpecial: true, _phaseActionCount: 1, _movesMadeThisPhase: 0, turnAttacks: 0 });
    return mage;
  };

  it("状態防止中でも炎の杖・吹き飛ばしの杖・HP吸収の魔法はプレイヤーに命中してダメージを与える", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    // fire_wand
    {
      const mage = makeMage("fire_wand");
      const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100, statusImmune: 10 });
      const dg = makeEmptyDg({ monsters: [mage], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
      moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
      expect(p.hp).toBeLessThan(100);
    }
    // blowback_wand
    {
      const mage = makeMage("blowback_wand");
      const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100, statusImmune: 10 });
      const dg = makeEmptyDg({ monsters: [mage], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
      moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
      expect(p.hp).toBeLessThan(100);
      expect(p.x).toBeGreaterThan(8);
    }
    // drain_hp
    {
      const flock = makeMonsterFromBase(FLOCK_REVENGE_BOSS, 1, 5, 5);
      Object.assign(flock, { aware: true, _phaseActionCount: 1, _movesMadeThisPhase: 0, _flockPendingSpell: "drain_hp", turnAttacks: 0 });
      const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100, statusImmune: 10, sleepTurns: 5 });
      const dg = makeEmptyDg({ monsters: [flock], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
      moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
      expect(p.hp).toBeLessThan(100);
      expect(p.sleepTurns).toBe(0);
    }
  });

  it("プレイヤーのバリアは眠り・混乱・テレポートの杖弾を1回消費して防ぐ", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    for (const eff of ["sleep_wand", "confuse_wand", "teleport_wand"]) {
      const mage = makeMage(eff);
      const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100, barrier: 1 });
      const dg = makeEmptyDg({ monsters: [mage], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
      moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
      expect(p.barrier).toBe(0);
      expect(p.sleepTurns || 0).toBe(0);
      expect(p.confusedTurns || 0).toBe(0);
      expect([p.x, p.y]).toEqual([8, 5]);
    }
  });

  it("吹き飛ばしの杖はプレイヤーの強金縛りを1発で全解除せず弱体化する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const mage = makeMage("blowback_wand");
    const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100, paralyzeTurns: 5, paralyzeHits: 2 });
    const dg = makeEmptyDg({ monsters: [mage], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
    expect(p.paralyzeHits).toBe(1);
    expect(p.paralyzeTurns).toBe(5);
  });

  it("状態防止中のモンスターは眠り・混乱・呪いの杖弾を受けない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    for (const eff of ["sleep_wand", "confuse_wand", "curse_wand"]) {
      const mage = makeMage(eff);
      const target = { id: "t1", name: "耐性敵", x: 7, y: 5, hp: 50, maxHp: 50, speed: 1, statusImmune: 10, _phaseActionCount: 0 };
      const p = makePlayer({ x: 10, y: 5 });
      const dg = makeEmptyDg({ monsters: [mage, target], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
      moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
      expect(target.sleepTurns || 0).toBe(0);
      expect(target.confusedTurns || 0).toBe(0);
      expect(target.speed).toBe(1);
    }
  });

  it("呪いの杖弾が床の壺に当たるとcursedにせず容量を減らし、金塊とキーアイテムは無視する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    // 壺: 容量減少（満杯なら破損）
    {
      const mage = makeMage("curse_wand");
      const pot = { id: "p1", name: "保存の壺", type: "pot", potEffect: "none", capacity: 2, contents: [{ id: "i1", name: "パン", type: "food" }, { id: "i2", name: "薬", type: "potion" }], x: 7, y: 5 };
      const p = makePlayer({ x: 10, y: 5 });
      const dg = makeEmptyDg({ monsters: [mage], items: [pot], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
      moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
      expect(pot.cursed).toBeFalsy();
      expect(dg.items).not.toContain(pot);
      expect(dg.items.length).toBe(2);
    }
    // 金塊・キーアイテムは無変化
    for (const type of ["gold_nugget", "goal"]) {
      const mage = makeMage("curse_wand");
      const it = { id: "k1", name: "品", type, x: 7, y: 5 };
      const p = makePlayer({ x: 10, y: 5 });
      const dg = makeEmptyDg({ monsters: [mage], items: [it], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
      moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
      expect(it.cursed).toBeFalsy();
    }
  });

  it("テレポートの杖弾が擬態アイテムに当たるとアイテムモドキ本体の座標も同期する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const mage = makeMage("teleport_wand");
    const mimicItem = { id: "mi1", name: "アイテムモドキ", type: "potion", x: 7, y: 5, itemMimicId: "mm1" };
    const mimicMon = { id: "mm1", name: "アイテムモドキ", subtype: "itemMimic", disguisedAsItem: true, x: 7, y: 5, hp: 30, maxHp: 30, _phaseActionCount: 0 };
    const p = makePlayer({ x: 12, y: 5 });
    const dg = makeEmptyDg({ monsters: [mage, mimicMon], items: [mimicItem], rooms: [{ x: 1, y: 1, w: 20, h: 10 }] });
    moveEnemiesFor({ player: p, dungeon: dg, ident: new Set() }).moveMons(dg, p, [], "attackOnly");
    expect([mimicItem.x, mimicItem.y]).not.toEqual([7, 5]);
    expect([mimicMon.x, mimicMon.y]).toEqual([mimicItem.x, mimicItem.y]);
  });
});
