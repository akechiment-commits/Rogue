import { describe, expect, it } from "vitest";
import { describeLookCell } from "../lookDescription.js";
import { T } from "../utils.js";

function makeDungeon() {
  return {
    map: [[T.FLOOR, T.WALL], [T.SD, T.FLOOR]],
    explored: [[true, true], [false, true]],
    visible: [[true, false], [false, true]],
    monsters: [{ x: 0, y: 0, name: "ゴブリン", hp: 3, maxHp: 5 }],
    items: [{ x: 0, y: 0, name: "回復薬", shopPrice: 80 }],
    traps: [{ x: 0, y: 0, name: "眠りの罠", revealed: true }],
    springs: [{ x: 0, y: 0 }],
    bigboxes: [{ x: 0, y: 0, name: "大箱", revealed: true }],
    gachaMachines: [],
    altars: [{ x: 0, y: 0, name: "祭壇" }],
    dimensionalVaults: [{ x: 0, y: 0, name: "次元宝物庫" }],
    pentacles: [{ x: 0, y: 0, name: "魔方陣" }],
    vents: [{ x: 0, y: 0 }],
    statues: [{ x: 0, y: 0 }],
  };
}

function describeCell(overrides = {}) {
  return describeLookCell({
    x: 0,
    y: 0,
    dungeon: makeDungeon(),
    session: {},
    itemDisplayName: (item) => `表示:${item.name}`,
    bigboxDisplayName: (bigbox, revealed) => `${bigbox.name}:${revealed}`,
    ...overrides,
  });
}

describe("describeLookCell", () => {
  it("未探索のマスは内容を表示しない", () => {
    expect(describeCell({ x: 0, y: 1 })).toBe("未探索");
  });

  it("可視のマスにある対象を表示順どおりまとめる", () => {
    expect(describeCell()).toBe(
      "ゴブリン HP:3/5 / 表示:回復薬(80G) / 罠:眠りの罠 / 泉 / 大箱:true / 祭壇 / 次元宝物庫 / 魔方陣 / 風穴 / 石像",
    );
  });

  it.each([
    [T.WATER, false, "深い水"],
    [T.FLOOR, true, "油床"],
    [T.WATER, true, "深い水 / 油床"],
  ])("マップに描画される地形を表示する（%s, 油床=%s）", (tile, oily, expected) => {
    const dungeon = makeDungeon();
    dungeon.map[1][1] = tile;
    dungeon.oilyTiles = oily ? [{ x: 1, y: 1 }] : [];
    dungeon.visible[1][1] = false;
    expect(describeCell({ x: 1, y: 1, dungeon })).toBe(expected);
  });

  it("未探索の地形は隠し、食料マップで見えている地形は表示する", () => {
    const dungeon = makeDungeon();
    dungeon.map[1][0] = T.WATER;
    dungeon.oilyTiles = [{ x: 0, y: 1 }];
    expect(describeCell({ x: 0, y: 1, dungeon })).toBe("未探索");
    dungeon.foodMapRevealTurns = 1;
    expect(describeCell({ x: 0, y: 1, dungeon })).toBe("深い水 / 油床");
  });

  it("幻惑中も地形は見えるが、アイテムの名前と未発見の罠は表示しない", () => {
    const dungeon = makeDungeon();
    dungeon.map[1][1] = T.WATER;
    dungeon.oilyTiles = [{ x: 1, y: 1 }];
    dungeon.items.push({ x: 1, y: 1, name: "薬草" });
    dungeon.traps.push({ x: 1, y: 1, name: "落とし穴", revealed: false });
    const session = { player: { bewitchedTurns: 1 } };
    expect(describeCell({ x: 1, y: 1, dungeon, session })).toBe("何かが落ちている / 深い水 / 油床");
  });

  it("壁の中のアイテムは reveal 時だけ表示する", () => {
    const dungeon = makeDungeon();
    dungeon.itemsRevealed = true;
    dungeon.items.push({ x: 1, y: 0, name: "短剣", wallEmbedded: true });
    expect(describeCell({ x: 1, y: 0, dungeon })).toBe("壁の中: 表示:短剣");
  });

  it("化けているアイテムモドキは化け先の名前だけを表示する", () => {
    const dungeon = makeDungeon();
    dungeon.monsters = [{ id: "mimic-1", subtype: "itemMimic", disguisedAsItem: true, x: 0, y: 0, name: "アイテムモドキ", hp: 38, maxHp: 38 }];
    dungeon.items = [{ itemMimicId: "mimic-1", type: "item_mimic", name: "アイテムモドキ", disguiseName: "短剣", x: 0, y: 0 }];

    const description = describeCell({ dungeon });
    expect(description).toBe("短剣 / 罠:眠りの罠 / 泉 / 大箱:true / 祭壇 / 次元宝物庫 / 魔方陣 / 風穴 / 石像");
    expect(description).not.toContain("アイテムモドキ");
    expect(description).not.toContain("HP:38/38");
  });
});
