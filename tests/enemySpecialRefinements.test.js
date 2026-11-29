import { describe, expect, it } from "vitest";
import { MONS, makeMonsterFromBase, monsterAI } from "../monsters.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { T, MW, MH } from "../utils.js";

describe("敵特技の細部修正", () => {
  it("盗賊は罠の周囲に空きがなければ別モンスターに重ならず別マスへ飛ぶ", () => {
    const thiefBase = MONS.find((m) => m.subtype === "thief");
    const thief = makeMonsterFromBase(thiefBase, 1, 5, 5, { aware: true });
    thief.alwaysUseSpecial = true;
    const blocker = { id: "b1", name: "壁役", x: 10, y: 5, hp: 20, maxHp: 20 };
    const player = makePlayer({
      x: 4, y: 5,
      inventory: [{ id: "i1", name: "薬草", type: "herb" }],
    });
    const dg = makeEmptyDg({
      monsters: [thief, blocker],
      traps: [{ id: "tr1", name: "罠", effect: "slow_trap", x: 10, y: 5 }],
      rooms: [{ x: 1, y: 1, w: 20, h: 12 }],
    });
    for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]) {
      dg.map[5 + dy][10 + dx] = T.WATER;
    }

    monsterAI(thief, dg, player, [], { attackOnly: true });

    expect([thief.x, thief.y]).not.toEqual([10, 5]);
    expect(dg.map[thief.y][thief.x]).toBe(T.FLOOR);
  });

  it("敵投げは水マスに着地したあと周囲1マスの陸地へ弾き出される", () => {
    const throwerBase = MONS.find((m) => m.subtype === "monsterthrow");
    const thrower = makeMonsterFromBase(throwerBase, 1, 5, 5, { aware: true });
    thrower.alwaysUseSpecial = true;
    const ally = { id: "al1", name: "ゴブリン", x: 5, y: 6, hp: 30, maxHp: 30 };
    const player = makePlayer({ x: 8, y: 5 });
    const dg = makeEmptyDg({
      monsters: [thrower, ally],
      rooms: [{ x: 1, y: 1, w: 20, h: 12 }],
      visible: Array.from({ length: MH }, () => Array(MW).fill(true)),
    });
    // プレイヤーの周囲8マスのうち(7,5)だけ水、他は壁にして弾き出し先を1箇所(6,5)だけにする
    for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]) {
      dg.map[5 + dy][8 + dx] = T.WALL;
    }
    dg.map[5][7] = T.WATER;
    dg.map[5][6] = T.FLOOR;

    const ml = [];
    monsterAI(thrower, dg, player, ml, { attackOnly: true });

    expect(dg.monsters).toContain(ally);
    expect([ally.x, ally.y]).toEqual([6, 5]);
    expect(ml.some((m) => m.includes("水から弾き出された"))).toBe(true);
  });

  it("ゼラチンキューブLv2は看板や壁内アイテムを追わず、火ダルマは壁内・偽アイテムを燃やさない", () => {
    const gelBase = MONS.find((m) => m.baseKind === "gelcube");
    const gel = makeMonsterFromBase(gelBase, 2, 5, 5, { aware: true });
    const fireBase = MONS.find((m) => m.baseKind === "firedemon");
    const fire = makeMonsterFromBase(fireBase, 1, 8, 5, { aware: true });
    const player = makePlayer({ x: 20, y: 10 });
    const embedded = { id: "em1", name: "炎の巻物", type: "scroll", x: 9, y: 5, wallEmbedded: true };
    const mimicItem = { id: "mm1", name: "薬草", type: "potion", x: 9, y: 5, itemMimicId: "mim1" };
    const sign = { id: "sg1", name: "看板", type: "sign", x: 6, y: 5 };
    const dg = makeEmptyDg({
      monsters: [gel, fire],
      items: [embedded, mimicItem, sign],
      rooms: [{ x: 1, y: 1, w: 25, h: 12 }],
    });

    monsterAI(gel, dg, player, [], { moveOnly: true });
    expect([gel.x, gel.y]).not.toEqual([6, 5]);

    fire.x = 9;
    fire.y = 5;
    dg.items.push({ id: "sc2", name: "普通の巻物", type: "scroll", x: 9, y: 5 });
    monsterAI(fire, dg, player, [], { moveOnly: true });
    expect(dg.items).toContain(embedded);
    expect(dg.items).toContain(mimicItem);
  });
});
