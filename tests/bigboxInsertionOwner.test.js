import { afterEach, describe, expect, it, vi } from "vitest";
import { MONS, makeMonsterFromBase } from "../monsters.js";
import { applyWandEffect } from "../wands.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { createGameBigboxHandlers } from "./gameBigboxHarness.js";

afterEach(() => vi.restoreAllMocks());

it.each([
  { name: "毒矢", type: "arrow", count: 1, atk: 10, poisonArrow: true },
  { name: "眠り薬", type: "potion", effect: "sleep", value: 6 },
  { name: "保存の壺", type: "pot", potEffect: "none", capacity: 1, contents: [] },
])("拡散の大箱から飛んできた$nameをプレイヤーと敵のバリアで防ぐ", item => {
  const box = { kind: "scatter", name: "拡散の大箱", x: 9, y: 5, capacity: 3, contents: [] };
  const player = makePlayer({ x: 8, y: 5, barrier: 1 });
  const target = { id: "target", name: "敵", x: 9, y: 6, hp: 100, maxHp: 100, barrier: 1 };
  const dungeon = makeEmptyDg({ monsters: [target], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
  const { bigboxAddItem } = createGameBigboxHandlers({ player, dungeon, ident: new Set() });

  bigboxAddItem(box, { ...item }, dungeon, []);

  for (const unit of [player, target]) {
    expect(unit).toMatchObject({ hp: 100, barrier: 0 });
    expect(unit.sleepTurns || 0).toBe(0);
    expect(unit.poisonedTurns || 0).toBe(0);
  }
});

function insertByBlowback(kind, item, { enemy = true, targetHp = 1, boss = false, casterInRange = false } = {}) {
  vi.spyOn(Math, "random").mockReturnValue(0.99);
  const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, casterInRange ? 7 : 5, 5);
  const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
  Object.assign(victim, { hp: targetHp, maxHp: Math.max(targetHp, victim.maxHp) });
  if (item.potEffect === "heal_pot") victim.kind = "undead";
  if (boss) Object.assign(victim, { isBoss: true, bossTier: 1, exp: 200, maxHp: 100 });
  const box = { id: "target-box", name: kind === "nitro" ? "ニトロ箱" : "拡散の大箱", kind, capacity: 3, contents: [], x: 9, y: 5, revealed: true };
  Object.assign(item, { id: "flying-item", x: 7, y: 5 });
  const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
  const dungeon = makeEmptyDg({ monsters: [caster, victim], items: [item], bigboxes: [box], rooms: [{ x: casterInRange ? 6 : 8, y: 4, w: casterInRange ? 6 : 4, h: 4 }] });
  const state = { player, dungeon, ident: new Set(), identifiedBigboxes: new Set([kind]) };
  const handlers = createGameBigboxHandlers(state);
  const messages = [];
  applyWandEffect("knockback", "item", item, 1, 0, dungeon, player, messages, () => {}, handlers.bigboxAddItem,
    1, null, 0, enemy ? caster : null, null, !enemy, enemy ? caster : player);
  return { caster, victim, box, item, player, dungeon, messages };
}

const KILLING_INSERTIONS = [
    ["nitro", { name: "短剣", type: "weapon", atk: 3 }],
    ["scatter", { name: "短剣", type: "weapon", atk: 3 }],
    ["scatter", { name: "炎の薬", type: "potion", effect: "fire", value: 30 }],
    ["scatter", { name: "炎の杖", type: "wand", effect: "fire_wand", charges: 0 }],
    ["scatter", { name: "炎の杖", type: "wand", effect: "fire_wand", charges: 4 }],
    ["scatter", { name: "保存の壺", type: "pot", potEffect: "none", capacity: 3, contents: [] }],
    ["scatter", { name: "回復の壺", type: "pot", potEffect: "heal_pot", capacity: 1, contents: [] }],
    ["scatter", { name: "火薬壺", type: "pot", potEffect: "gunpowder", capacity: 3, contents: [] }],
    ["scatter", { name: "爆弾矢", type: "arrow", atk: 6, count: 1, bombArrow: true }],
    ["scatter", { name: "這いずり爆弾", type: "arrow", specialProjectile: "crawling_bomb", count: 1 }],
    ["scatter", { name: "魚雷", type: "arrow", atk: 12, specialProjectile: "torpedo", count: 1 }],
];

describe("大箱へ飛ばして投入した側の撃破", () => {
  it.each(["nitro", "gunpowder"])("投入で起爆したニトロ箱から%sへ誘爆しても投入者を維持する", childKind => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const caster = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "windmage"), 1, 5, 5);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 13, 6);
    const box = { id: "box", name: "ニトロ箱", kind: "nitro", capacity: 3, contents: [], x: 9, y: 5 };
    const child = childKind === "nitro"
      ? { id: "child", name: "ニトロ箱", kind: "nitro", capacity: 3, contents: [], x: 11, y: 6 }
      : { id: "child", name: "火薬壺", type: "pot", potEffect: "gunpowder", capacity: 3, contents: [], x: 11, y: 6 };
    const player = makePlayer({ x: 20, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [caster, victim], items: childKind === "gunpowder" ? [child] : [], bigboxes: childKind === "nitro" ? [box, child] : [box] });
    const { bigboxAddItem } = createGameBigboxHandlers({ player, dungeon, ident: new Set() });
    bigboxAddItem(box, { name: "短剣", type: "weapon", atk: 3 }, dungeon, [], { killerMon: caster, sourceIsPlayer: false });
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
  });

  it.each(["nitro", "scatter"])("プレイヤーが%sへ直接入れた場合も、指定省略時の経験値は一度だけ入る", kind => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    victim.hp = 1;
    const box = { id: "box", name: "大箱", kind, capacity: 3, contents: [], x: 9, y: 5 };
    const item = { name: "炎の薬", type: "potion", effect: "fire", value: 30 };
    const player = makePlayer({ x: 13, y: 5, depth: 1, exp: 0 });
    const dungeon = makeEmptyDg({ monsters: [victim], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
    const { bigboxAddItem } = createGameBigboxHandlers({ player, dungeon, ident: new Set() });
    bigboxAddItem(box, item, dungeon, []);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(10);
  });

  it.each(KILLING_INSERTIONS)("敵が%sへ%sを投入して倒した場合、投入した敵の撃破になる", (kind, item) => {
    const { caster, victim, player, dungeon } = insertByBlowback(kind, { ...item });
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
  });

  it.each(KILLING_INSERTIONS)("プレイヤーが%sへ%sを飛ばして投入した場合、経験値は一度だけ入る", (kind, item) => {
    const { caster, victim, player, dungeon } = insertByBlowback(kind, { ...item }, { enemy: false });
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(10);
    expect(caster.monLevel).toBe(1);
  });

  it.each([
    ["nitro", { name: "短剣", type: "weapon", atk: 3 }],
    ["scatter", { name: "炎の薬", type: "potion", effect: "fire", value: 100 }],
    ["scatter", { name: "炎の杖", type: "wand", effect: "fire_wand", charges: 4 }],
    ["scatter", { name: "火薬壺", type: "pot", potEffect: "gunpowder", capacity: 3, contents: [] }],
    ["scatter", { name: "這いずり爆弾", type: "arrow", specialProjectile: "crawling_bomb", count: 1 }],
  ])("%sの効果で投入者自身が死んでもプレイヤーに経験値を振り替えない", (kind, item) => {
    const { caster, victim, player, dungeon } = insertByBlowback(kind, { ...item }, { casterInRange: true });
    expect(dungeon.monsters).not.toContain(caster);
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(1);
  });

  it.each(["nitro", "scatter"])("敵が%sへ投入してボスを倒しても報酬と撃破は一度だけになる", kind => {
    const item = kind === "nitro" ? { name: "短剣", type: "weapon", atk: 3 } : { name: "炎の薬", type: "potion", effect: "fire", value: 30 };
    const { caster, victim, player, dungeon } = insertByBlowback(kind, item, { boss: true });
    expect(dungeon.monsters).not.toContain(victim);
    expect(player.exp).toBe(0);
    expect(caster.monLevel).toBe(2);
    expect(dungeon.items.filter(item => item.name === "ボスの財宝")).toHaveLength(1);
  });
});

describe("拡散の大箱の回復の壺・ヤバイ食料の修正", () => {
  it("拡散された回復の壺の物理命中でHPが0以下になった敵・プレイヤーは回復で蘇生しない", () => {
    const box = { kind: "scatter", name: "拡散の大箱", x: 9, y: 5, capacity: 3, contents: [] };
    const player = makePlayer({ x: 8, y: 5, hp: 1, maxHp: 100 });
    const victim = makeMonsterFromBase(MONS.find(mon => mon.baseKind === "kobold"), 1, 9, 6);
    victim.hp = 1;
    const dungeon = makeEmptyDg({ monsters: [victim], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
    const { bigboxAddItem } = createGameBigboxHandlers({ player, dungeon, ident: new Set() });

    bigboxAddItem(box, { name: "回復の壺", type: "pot", potEffect: "heal_pot", capacity: 3, contents: [] }, dungeon, []);

    expect(player.hp).toBeLessThanOrEqual(0);
    expect(dungeon.monsters).not.toContain(victim);
  });

  it("拡散されたヤバイ食料は耐ヤバイ食料・耐混乱・耐幻惑・耐鈍足を尊重し、無耐性なら幻惑を付与する", () => {
    const box = { kind: "scatter", name: "拡散の大箱", x: 9, y: 5, capacity: 3, contents: [] };
    const yabai = { name: "ヤバイパン", type: "food", value: 20, yabai: true };

    // 無耐性 -> 幻惑・混乱・鈍足
    {
      const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100 });
      const dg = makeEmptyDg({ monsters: [], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
      createGameBigboxHandlers({ player: p, dungeon: dg, ident: new Set() }).bigboxAddItem(box, { ...yabai }, dg, []);
      expect(p.bewitchedTurns || 0).toBeGreaterThan(0);
      expect(p.confusedTurns || 0).toBeGreaterThan(0);
      expect(p.slowTurns || 0).toBeGreaterThan(0);
    }
    // 個別耐性
    {
      const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100, armor: { type: "armor", abilities: ["confuse_proof", "bewitch_proof", "slow_proof"] } });
      const dg = makeEmptyDg({ monsters: [], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
      createGameBigboxHandlers({ player: p, dungeon: dg, ident: new Set() }).bigboxAddItem(box, { ...yabai }, dg, []);
      expect(p.bewitchedTurns || 0).toBe(0);
      expect(p.confusedTurns || 0).toBe(0);
      expect(p.slowTurns || 0).toBe(0);
    }
    // yabai_proof
    {
      const p = makePlayer({ x: 8, y: 5, hp: 100, maxHp: 100, armor: { type: "armor", abilities: ["yabai_proof"] } });
      const dg = makeEmptyDg({ monsters: [], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
      createGameBigboxHandlers({ player: p, dungeon: dg, ident: new Set() }).bigboxAddItem(box, { ...yabai }, dg, []);
      expect(p.poisoned).toBeFalsy();
      expect(p.bewitchedTurns || 0).toBe(0);
      expect(p.confusedTurns || 0).toBe(0);
      expect(p.slowTurns || 0).toBe(0);
    }
  });

  it("分裂の大箱は食料の potionEffects・potFlavors を独立コピーする", () => {
    const box = { kind: "split", name: "分裂の大箱", x: 9, y: 5, capacity: 4, contents: [] };
    const food = { name: "特製パン", type: "food", value: 30, potionEffects: ["heal"], potFlavors: ["spicy"] };
    const p = makePlayer({ x: 8, y: 5 });
    const dg = makeEmptyDg({ monsters: [], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
    createGameBigboxHandlers({ player: p, dungeon: dg, ident: new Set() }).bigboxAddItem(box, food, dg, []);
    expect(box.contents).toHaveLength(2);
    box.contents[1].potionEffects.push("poison");
    box.contents[1].potFlavors.push("miso");
    expect(box.contents[0].potionEffects).toEqual(["heal"]);
    expect(box.contents[0].potFlavors).toEqual(["spicy"]);
  });

  it("呪いの大箱で満杯の壺の容量が不足すると壺を割って中身を床へ出す", () => {
    const box = { kind: "curse", name: "呪いの大箱", x: 9, y: 5, capacity: 4, contents: [] };
    const inner = { id: "in1", name: "リンゴ", type: "food", value: 20 };
    const pot = { id: "p1", name: "保存の壺", type: "pot", potEffect: "none", capacity: 1, contents: [inner] };
    const p = makePlayer({ x: 8, y: 5 });
    const dg = makeEmptyDg({ monsters: [], bigboxes: [box], rooms: [{ x: 8, y: 4, w: 4, h: 4 }] });
    const ml = [];
    createGameBigboxHandlers({ player: p, dungeon: dg, ident: new Set() }).bigboxAddItem(box, pot, dg, ml);
    expect(box.contents).not.toContain(pot);
    expect(dg.items).toContain(inner);
    expect(ml.some(m => m.includes("容量不足で割れた"))).toBe(true);
  });
});
