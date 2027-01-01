import { describe, it, expect } from "vitest";
import { bfsNext, monsterAI } from "../monsters.js";
import { applyWandEffect } from "../wands.js";
import { advanceMonsterUpkeep } from "../monsterUpkeep.js";
import { MW, MH, T } from "../utils.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";

function blankFloorMap() {
  return Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR));
}

describe("wall walker pathfinding", () => {
  it("壁タイルを通ってプレイヤーへ向かえる", () => {
    const map = blankFloorMap();
    /* 中央に壁の廊 */
    for (let y = 5; y < 15; y++) map[y][10] = T.WALL;
    const self = { x: 8, y: 10 };
    const mons = [self];
    const wwCan = (x, y) =>
      x > 0 && x < MW - 1 && y > 0 && y < MH - 1;
    const next = bfsNext(map, mons, 8, 10, 12, 10, self, 40, null, false, wwCan, true, null, null);
    expect(next).not.toBeNull();
    /* 壁(10,10)へ入るか、迂回して接近する一歩 */
    const dist0 = Math.max(Math.abs(12 - 8), Math.abs(10 - 10));
    const dist1 = Math.max(Math.abs(12 - next.x), Math.abs(10 - next.y));
    expect(dist1).toBeLessThan(dist0);
  });

  it("前の敵を迂回して接近する", () => {
    const map = blankFloorMap();
    const self = { x: 5, y: 10 };
    const blocker = { x: 6, y: 10 };
    const mons = [self, blocker];
    const wwCan = (x, y) =>
      x > 0 && x < MW - 1 && y > 0 && y < MH - 1;
    const next = bfsNext(map, mons, 5, 10, 8, 10, self, 40, null, false, wwCan, true, null, null);
    expect(next).not.toBeNull();
    /* ブロッカーの上に乗らない */
    expect(!(next.x === 6 && next.y === 10)).toBe(true);
    /* プレイヤー(8,10)へ近づく */
    const dist0 = Math.max(Math.abs(8 - 5), Math.abs(10 - 10));
    const dist1 = Math.max(Math.abs(8 - next.x), Math.abs(10 - next.y));
    expect(dist1).toBeLessThan(dist0);
  });

  it("wallWalker モンスターは壊せる壁(T.BWALL)にも進入して接近する", () => {
    const dg = makeEmptyDg();
    for (let y = 1; y < MH - 1; y++) dg.map[y][6] = T.BWALL;
    const ghost = { id: "g1", name: "ゴースト", x: 5, y: 5, hp: 30, maxHp: 30, atk: 10, def: 2, wallWalker: true, aware: true, turnAttacks: 0 };
    const p = makePlayer({ x: 7, y: 5 });
    dg.monsters = [ghost];
    const ml = [];

    monsterAI(ghost, dg, p, ml, { moveOnly: true });

    expect(ghost.x).toBe(6);
    expect(ghost.y).toBe(5);
  });

  it("場所替えで壊せる壁に入った壁抜け敵・ボスは生存し、非壁抜け敵は即死・ボスは1/4ダメージを受ける", () => {
    const runUpkeep = (dg, p, ml) => advanceMonsterUpkeep(dg, p, ml, {
      hasCursedExplosionPentacle: () => false,
      inMagicSealRoom: () => false,
      onMonsterDefeated: () => {},
      onTrapTriggered: () => {},
      onStomp: () => {},
      onFireDamaged: () => {},
      currentTurn: (p.actionTime || 0) + 1,
    });

    // 1. 壁抜け通常敵 → 生存
    {
      const dg = makeEmptyDg();
      dg.map[5][5] = T.BWALL;
      const p = makePlayer({ x: 5, y: 5, actionTime: 10 });
      const ghost = { id: "g1", name: "ゴースト", x: 6, y: 5, hp: 40, maxHp: 40, wallWalker: true };
      dg.monsters = [ghost];
      const ml = [];
      applyWandEffect("swap", "monster", ghost, 1, 0, dg, p, ml, () => {}, null, 1, null, 0, null, null, true);
      expect(ghost.x).toBe(5);
      expect(ghost.hp).toBe(40);
      expect(dg.monsters).toContain(ghost);
    }

    // 2. 壁抜けボス → 場所替え時・ターン経過時ともにダメージなし
    {
      const dg = makeEmptyDg();
      dg.map[5][5] = T.BWALL;
      const p = makePlayer({ x: 5, y: 5, actionTime: 10 });
      const boss = { id: "gb1", name: "幽霊王", x: 6, y: 5, hp: 100, maxHp: 100, wallWalker: true, isBoss: true };
      dg.monsters = [boss];
      const ml = [];
      applyWandEffect("swap", "monster", boss, 1, 0, dg, p, ml, () => {}, null, 1, null, 0, null, null, true);
      expect(boss.hp).toBe(100);
      runUpkeep(dg, p, ml);
      expect(boss.hp).toBe(100);
    }

    // 3. 非壁抜け通常敵 → 即死
    {
      const dg = makeEmptyDg();
      dg.map[5][5] = T.BWALL;
      const p = makePlayer({ x: 5, y: 5, actionTime: 10 });
      const orc = { id: "o1", name: "オーク", x: 6, y: 5, hp: 40, maxHp: 40, exp: 10 };
      dg.monsters = [orc];
      const ml = [];
      applyWandEffect("swap", "monster", orc, 1, 0, dg, p, ml, () => {}, null, 1, null, 0, null, null, true);
      expect(orc.hp).toBeLessThanOrEqual(40);
      expect(dg.monsters).not.toContain(orc);
    }

    // 4. 非壁抜けボス → 場所替え時に1/4ダメージ、次拍のupkeepでも1/4ダメージ
    {
      const dg = makeEmptyDg();
      dg.map[5][5] = T.BWALL;
      const p = makePlayer({ x: 5, y: 5, actionTime: 10 });
      const boss = { id: "ob1", name: "大王", x: 6, y: 5, hp: 100, maxHp: 100, isBoss: true };
      dg.monsters = [boss];
      const ml = [];
      applyWandEffect("swap", "monster", boss, 1, 0, dg, p, ml, () => {}, null, 1, null, 0, null, null, true);
      expect(boss.hp).toBe(75);
      runUpkeep(dg, p, ml);
      expect(boss.hp).toBe(57);
    }
  });
});
