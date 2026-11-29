import { describe, it, expect } from "vitest";
import { T, playerFloorTeleportDest, pickPitfallLandingCell, resolveBlessedTeleportSelection, clearDimensionalVaultItemCounter, createSeededRng, getShops, hasAbility, installPlayerHpReverseHook, isEvasionDisabledByStatus, pick, rng, shuffle, sortWarehouseItems } from "../utils.js";

describe("プレイヤーのテレポート先", () => {
  it.each([[2, 2], [undefined, undefined]])("祝福巻物の指定先が塞がっているかキャンセルなら空き床へ飛ぶ (%s, %s)", (x, y) => {
    const dungeon = {
      map: [[T.FLOOR, T.WALL, T.FLOOR], [], [T.WALL, T.WALL, T.FLOOR]],
      monsters: [{ x: 1, y: 1, bodySize: 2 }],
    };
    const player = { x: 0, y: 0, immobileTurns: 3 };
    expect(resolveBlessedTeleportSelection(dungeon, player, [], x, y)).toBe(true);
    expect(player).toEqual({ x: 2, y: 0, immobileTurns: 0 });
  });

  it("別階への転送では空いている上り階段に着地でき、塞がっていれば失敗する", () => {
    const stairs = { x: 1, y: 0 };
    const dungeon = { map: [[T.FLOOR, T.SU]], stairUp: stairs, monsters: [{ x: 0, y: 0 }] };
    expect(playerFloorTeleportDest(dungeon)).toEqual(stairs);
    dungeon.monsters.push({ x: 1, y: 0 });
    expect(playerFloorTeleportDest(dungeon)).toBeNull();
  });

  it("落とし穴着地は水・壁・石像・敵・呪い聖域を避け、部屋なしフロアでも安全に着地する", () => {
    const dungeon = {
      map: [
        [T.WATER, T.FLOOR, T.FLOOR],
        [T.WALL, T.FLOOR, T.FLOOR],
      ],
      rooms: [{ x: 0, y: 0, w: 3, h: 2 }],
      monsters: [{ x: 1, y: 0, bodySize: 1 }],
      statues: [{ x: 2, y: 0 }],
      pentacles: [{ kind: "sanctuary", cursed: true, x: 1, y: 1 }],
    };
    expect(pickPitfallLandingCell(dungeon)).toEqual({ x: 2, y: 1 });

    const roomless = {
      map: [[T.WALL, T.FLOOR]],
      rooms: [],
      monsters: [],
    };
    expect(pickPitfallLandingCell(roomless)).toEqual({ x: 1, y: 0 });
  });
});

describe("sortWarehouseItems", () => {
  it("種別順→名前順でソートする", () => {
    const items = [
      { name: "回復薬", type: "potion" },
      { name: "短剣", type: "weapon" },
      { name: "革の鎧", type: "armor" },
    ];
    const sorted = sortWarehouseItems(items);
    expect(sorted.map(i => i.type)).toEqual(["weapon", "armor", "potion"]);
  });
});

describe("hasAbility", () => {
  it("単体 ability と abilities 配列の両方を判定する", () => {
    expect(hasAbility({ ability: "fire_resist" }, "fire_resist")).toBe(true);
    expect(hasAbility({ abilities: ["thorn", "dodge"] }, "dodge")).toBe(true);
    expect(hasAbility({ ability: "thorn" }, "dodge")).toBe(false);
    expect(hasAbility(null, "thorn")).toBe(false);
  });
});

describe("isEvasionDisabledByStatus", () => {
  it("移動封じ・鈍足・金縛り・眠り・凍結では通常回避を無効にする", () => {
    for (const target of [
      { immobileTurns: 1 }, { slowTurns: 1 }, { paralyzeTurns: 1 },
      { paralyzed: true }, { sleepTurns: 1 }, { frozenTurns: 1 },
    ]) expect(isEvasionDisabledByStatus(target)).toBe(true);
    expect(isEvasionDisabledByStatus({})).toBe(false);
  });
});

describe("installPlayerHpReverseHook", () => {
  it("HPが0になった瞬間に行動阻害状態を解除する", () => {
    const player = {
      hp: 9,
      maxHp: 10,
      sleepTurns: 4,
      slowTurns: 5,
      slowSkip: true,
      confusedTurns: 3,
      poisoned: true,
      poisonedTurns: 2,
      atk: 4,
      poisonAtkLoss: 1,
    };
    installPlayerHpReverseHook(player);

    player.hp -= 9;

    expect(player.hp).toBe(0);
    expect(player.sleepTurns).toBe(0);
    expect(player.slowTurns).toBe(0);
    expect(player.slowSkip).toBe(false);
    expect(player.confusedTurns).toBe(0);
    expect(player.poisoned).toBe(false);
    expect(player.atk).toBe(5);
  });
});

describe("clearDimensionalVaultItemCounter", () => {
  it("拾った宝物から消滅カウントと宝物庫紐付けを消す", () => {
    const item = { name: "薬", dimensionalVaultId: "vault", vaultTurnsLeft: 7, rarity: "A" };
    expect(clearDimensionalVaultItemCounter(item)).toBe(item);
    expect(item).toEqual({ name: "薬", rarity: "A" });
  });
});

describe("getShops", () => {
  it("shops / shop / 空の順で正規化する", () => {
    const a = { shops: [{ x: 1 }, { x: 2 }] };
    const b = { shop: { x: 3 } };
    const c = {};
    expect(getShops(a)).toHaveLength(2);
    expect(getShops(b)).toEqual([{ x: 3 }]);
    expect(getShops(c)).toEqual([]);
  });
});

describe("seeded random helpers", () => {
  it("同じ seed なら同じ乱数列と抽選結果になる", () => {
    const first = createSeededRng("dungeon-42");
    const second = createSeededRng("dungeon-42");
    expect(Array.from({ length: 6 }, () => first())).toEqual(
      Array.from({ length: 6 }, () => second()),
    );

    const a = createSeededRng(42);
    const b = createSeededRng(42);
    expect(Array.from({ length: 8 }, () => pick(["a", "b", "c"], a))).toEqual(
      Array.from({ length: 8 }, () => pick(["a", "b", "c"], b)),
    );
  });

  it("rng と shuffle は注入された乱数関数を使える", () => {
    expect(rng(3, 8, () => 0)).toBe(3);
    expect(rng(3, 8, () => 0.9999)).toBe(8);
    const a = shuffle([1, 2, 3, 4], createSeededRng("shuffle"));
    const b = shuffle([1, 2, 3, 4], createSeededRng("shuffle"));
    expect(a).toEqual(b);
  });

  it("pickPitfallLandingCell は罠や大箱・泉などを避けた部屋床を優先する", async () => {
    const { pickPitfallLandingCell } = await import("../utils.js");
    const map = Array.from({ length: 8 }, () => Array(8).fill(T.WALL));
    for (let y = 2; y <= 3; y++) for (let x = 2; x <= 4; x++) map[y][x] = T.FLOOR;
    const dg = {
      map,
      rooms: [{ x: 2, y: 2, w: 3, h: 2 }],
      traps: [{ x: 2, y: 2 }],
      bigboxes: [{ x: 3, y: 2 }],
      altars: [{ x: 4, y: 2 }],
      gachaMachines: [{ x: 2, y: 3 }],
      springs: [{ x: 3, y: 3 }],
      monsters: [],
    };
    expect(pickPitfallLandingCell(dg)).toEqual({ x: 4, y: 3 });
  });
});
