import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { MONS, makeMonsterFromBase, monsterAI } from "../monsters.js";
import { advancePlayerTerrainEffects } from "../playerTerrainEffects.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { T } from "../utils.js";

describe("巨大ウナギ", () => {
  it.each([
    { paralyzed: true }, { sleepTurns: 5 }, { sealed: true },
    { petrifiedTurns: 4 }, { frozenTurns: 4 }, { x: 10 }, { hp: 0 },
  ])("拘束解除条件%sは溺水ダメージより先に処理する", status => {
    const eel = { id: "eel", name: "巨大ウナギ", subtype: "giantEel", x: 5, y: 5, hp: 80, ...status };
    const player = makePlayer({ x: 6, y: 5, hp: 10, capturedBy: eel.id });
    const messages = [];
    advancePlayerTerrainEffects(player, makeEmptyDg({ monsters: [eel] }), messages);
    expect(player.hp).toBe(10);
    expect(player.capturedBy).toBeNull();
    expect(messages).toEqual(["巨大ウナギの拘束が解けた！"]);
  });

  it("拘束者が別階にいれば拘束を解除する", () => {
    const player = makePlayer({ hp: 10, capturedBy: "eel" });
    advancePlayerTerrainEffects(player, makeEmptyDg(), []);
    expect(player.hp).toBe(10);
    expect(player.capturedBy).toBeNull();
  });

  it("水中限定で、Lv2・Lv3の仮名を持つ", () => {
    const base = MONS.find((monster) => monster.baseKind === "giantEel");
    expect(base).toMatchObject({
      name: "巨大ウナギ",
      waterOnly: true,
      subtype: "giantEel",
    });
    expect(base.levels.map((level) => level.name)).toEqual(["大王ウナギ", "深海大王ウナギ"]);
  });

  it("隣接するとプレイヤーを拘束する", () => {
    const base = MONS.find((monster) => monster.baseKind === "giantEel");
    const eel = makeMonsterFromBase(base, 1, 5, 5, { aware: true });
    const player = makePlayer({ x: 6, y: 5 });
    const dg = makeEmptyDg({
      monsters: [eel],
      rooms: [{ x: 1, y: 1, w: 20, h: 12 }],
      visible: Array.from({ length: 30 }, () => Array(60).fill(true)),
    });
    dg.map[5][5] = T.WATER;
    const messages = [];

    monsterAI(eel, dg, player, messages, { moveOnly: true });

    expect(player.capturedBy).toBe(eel.id);
    expect(messages.some((message) => message.includes("締め付けられた"))).toBe(true);
    expect([eel.x, eel.y]).toEqual([5, 5]);
  });

  it("拘束中は水中呼吸の指輪がなければ毎ターン15ダメージ", () => {
    const eel = { id: "eel", name: "巨大ウナギ", subtype: "giantEel" };
    const dungeon = makeEmptyDg({ monsters: [eel] });
    const player = makePlayer({ hp: 100, capturedBy: eel.id, rings: [] });
    const messages = [];

    advancePlayerTerrainEffects(player, dungeon, messages);

    expect(player.hp).toBe(85);
    expect(player._waterSuffocationDamage).toBe(true);
    expect(messages).toEqual(["巨大ウナギに拘束されて溺れて苦しい！15ダメージ！"]);
  });

  it("水中呼吸の指輪を装備していれば拘束中もダメージを受けない", () => {
    const eel = { id: "eel", name: "巨大ウナギ", subtype: "giantEel" };
    const dungeon = makeEmptyDg({ monsters: [eel] });
    const player = makePlayer({ hp: 100, capturedBy: eel.id, rings: [{ effect: "water_breath_ring" }] });
    const messages = [];

    advancePlayerTerrainEffects(player, dungeon, messages);

    expect(player.hp).toBe(100);
    expect(player._waterSuffocationDamage).toBe(false);
    expect(messages).toHaveLength(0);
  });

  it("拘束者が離れるか状態異常になると拘束が解ける", () => {
    const eel = { id: "eel", name: "巨大ウナギ", subtype: "giantEel", x: 5, y: 5, hp: 80, maxHp: 80 };
    const player = makePlayer({ x: 6, y: 5, capturedBy: eel.id });
    const dg = makeEmptyDg({
      monsters: [eel],
      visible: Array.from({ length: 30 }, () => Array(60).fill(true)),
    });
    eel.paralyzed = true;
    const messages = [];

    monsterAI(eel, dg, player, messages, { moveOnly: true });

    expect(player.capturedBy).toBeNull();
    expect(messages.some((message) => message.includes("拘束が解けた"))).toBe(true);
  });

  it("巨大ウナギ・からめ鬼はmoveOnlyでの拘束成立時に行動権を消費し、同ターン追撃しない", () => {
    for (const kind of ["giantEel", "grabber"]) {
      const base = MONS.find((monster) => monster.baseKind === kind || monster.subtype === kind);
      const mon = makeMonsterFromBase(base, 1, 5, 5, { aware: true, turnAttacks: 0 });
      const player = makePlayer({ x: 6, y: 5 });
      const dg = makeEmptyDg({
        monsters: [mon],
        rooms: [{ x: 1, y: 1, w: 20, h: 12 }],
        visible: Array.from({ length: 30 }, () => Array(60).fill(true)),
      });
      if (kind === "giantEel") dg.map[5][5] = T.WATER;
      const consumeMoveAction = vi.fn();
      monsterAI(mon, dg, player, [], { moveOnly: true, consumeMoveAction });
      expect(player.capturedBy).toBe(mon.id);
      expect(consumeMoveAction).toHaveBeenCalledTimes(1);
    }
  });

  it("封印中・状態防止相手・別敵拘束中の巨大ウナギは待機せず通常攻撃する", () => {
    for (const [monExtra, plExtra] of [
      [{ sealed: true }, {}],
      [{}, { statusImmune: 10 }],
      [{}, { capturedBy: "other-mon" }],
    ]) {
      const base = MONS.find((monster) => monster.baseKind === "giantEel");
      const eel = makeMonsterFromBase(base, 1, 5, 5, { aware: true, turnAttacks: 0, ...monExtra });
      const player = makePlayer({ x: 6, y: 5, hp: 100, maxHp: 100, ...plExtra });
      const dg = makeEmptyDg({
        monsters: [eel, ...(plExtra.capturedBy ? [{ id: plExtra.capturedBy, name: "別敵", x: 7, y: 5, hp: 10 }] : [])],
        rooms: [{ x: 1, y: 1, w: 20, h: 12 }],
        visible: Array.from({ length: 30 }, () => Array(60).fill(true)),
      });
      dg.map[5][5] = T.WATER;
      const messages = [];
      monsterAI(eel, dg, player, messages, { attackOnly: true });
      expect(eel.turnAttacks).toBe(1);
      expect(messages.length).toBeGreaterThan(0);
    }
  });

  it("Game.jsx は混乱・飲酒の方向ランダム化後に捕獲移動チェックを行う", () => {
    const src = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    const randIdx = src.indexOf("isAlcoholDirectionRandomized(p)");
    const capIdx = src.indexOf("if (p.capturedBy) {", randIdx);
    expect(randIdx).toBeGreaterThan(0);
    expect(capIdx).toBeGreaterThan(randIdx);
  });
});
