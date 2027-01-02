import { describe, expect, it, vi } from "vitest";
import { resolveTurnHazards } from "../turnHazards.js";
import { doExplosion, doTimeBombExplosion } from "../items.js";
import "../monsters.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";

function dependencies(overrides = {}) {
  return {
    doExplosion: () => {},
    runMineExplosion: () => {},
    doTimeBombExplosion: () => {},
    fireTrapPlayer: () => {},
    getItemName: (item) => item.name,
    lu: {},
    ident: new Set(),
    ...overrides,
  };
}

describe("resolveTurnHazards", () => {
  it.each([[[0.04, 0.03], 2, 7], [[0.05, 0.03], 1, 25], [[0.05, 0.9], 0, 100]])(
    "爆発の指輪2個を同じターンに独立判定する（乱数%j）", (rolls, blasts, hp) => {
      const dungeon = makeEmptyDg();
      const player = makePlayer({ rings: [{ effect: "explode_ring" }, { effect: "explode_ring" }] });
      const random = vi.fn().mockReturnValueOnce(rolls[0]).mockReturnValueOnce(rolls[1]);
      const messages = [];
      resolveTurnHazards({ dungeon }, player, messages, dependencies({ doExplosion, random }));
      expect(random).toHaveBeenCalledTimes(2);
      expect(messages.filter(message => message === "指輪が爆発した！")).toHaveLength(blasts);
      expect(player.hp).toBe(hp);
    },
  );
  it("期限到達の爆弾と誘爆した爆弾を、それぞれ1回だけ爆発させる", () => {
    const first = { x: 5, y: 5, turnsLeft: 1 };
    const second = { x: 6, y: 5, turnsLeft: 1 };
    const dungeon = makeEmptyDg({ pendingBombs: [first, second] });
    const messages = [];
    resolveTurnHazards({ dungeon }, makePlayer({ x: 20, y: 20 }), messages, dependencies({ doTimeBombExplosion }));
    expect(messages.filter(message => message.includes("5×5マスに爆風"))).toHaveLength(2);
    expect(dungeon.pendingBombs).toEqual([]);
  });

  it("遅延地雷と時限爆弾を解決し、残りターンを記録する", () => {
    const mine = { name: "地雷" };
    const explodingBomb = { x: 2, y: 3, turnsLeft: 1 };
    const pendingBomb = { x: 4, y: 5, turnsLeft: 2 };
    const state = { dungeon: { _pendingMineExplosion: mine, pendingBombs: [explodingBomb, pendingBomb] } };
    const player = { x: 1, y: 1, hp: 20 };
    const messages = [];
    const calls = [];

    const result = resolveTurnHazards(state, player, messages, dependencies({
      runMineExplosion: (_dungeon, pending) => calls.push(["mine", pending]),
      doTimeBombExplosion: (x, y) => calls.push(["bomb", x, y]),
    }));

    expect(result).toEqual({ spinFired: false });
    expect(calls).toEqual([["mine", mine], ["bomb", 2, 3]]);
    expect(state.dungeon.pendingBombs).toEqual([{ x: 4, y: 5, turnsLeft: 1 }]);
    expect(messages).toEqual(["地雷が発動！", "時限爆弾の罠が大爆発した！", "時限爆弾の罠：あと1ターンで爆発！"]);
  });

  it("遅延回転板は敵攻撃を止めるための印を返す", () => {
    const spin = { name: "回転板" };
    const state = { _pendingSpin: spin, dungeon: {} };
    const calls = [];

    const result = resolveTurnHazards(state, { x: 1, y: 1, hp: 20 }, [], dependencies({
      fireTrapPlayer: (trap) => calls.push(trap),
    }));

    expect(result).toEqual({ spinFired: true, spinPitfall: false });
    expect(calls).toEqual([spin]);
    expect(state._pendingSpin).toBeUndefined();
  });

  it("倍速の追加拍では時限爆弾を進めず、遅延地雷は発火する", () => {
    const mine = { name: "地雷" };
    const bomb = { x: 2, y: 3, turnsLeft: 2 };
    const state = { dungeon: { _pendingMineExplosion: mine, pendingBombs: [bomb] } };
    const calls = [];
    resolveTurnHazards(state, { x: 1, y: 1, hp: 20 }, [], dependencies({
      runMineExplosion: (_dungeon, pending) => calls.push(["mine", pending]),
      doTimeBombExplosion: () => calls.push("bomb"),
      tickTimedEffects: false,
    }));
    expect(calls).toEqual([["mine", mine]]);
    expect(state.dungeon.pendingBombs).toEqual([{ x: 2, y: 3, turnsLeft: 2 }]);
  });

  it("鈍足で2拍経過したときは時限爆弾もworldTicks分進み、マスタードボムは専用名で爆発する", () => {
    const bomb = {
      x: 4, y: 4, turnsLeft: 2,
      sourceName: "オメガ", killerMonId: "omega", suppressCountdownMessage: true,
    };
    const dungeon = makeEmptyDg({ pendingBombs: [bomb] });
    const messages = [];
    resolveTurnHazards({ dungeon }, makePlayer({ x: 20, y: 20 }), messages, dependencies({
      doTimeBombExplosion,
      worldTicks: 2,
    }));
    expect(dungeon.pendingBombs).toEqual([]);
    expect(messages).toContain("オメガのマスタードボムが大爆発した！");
    expect(messages).toContain("オメガのマスタードボムが大爆発した！5×5マスに爆風が吹き荒れる！");
    expect(messages.some(message => message.includes("時限爆弾の罠"))).toBe(false);
  });
});
