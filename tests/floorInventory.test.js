import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  listFloorInventoryEntries,
  floorEntryRole,
  floorEntryLabel,
  floorEntryActionCount,
  floorUseLabel,
  isPentacleIdentified,
  PENTACLE_UNKNOWN_DESC,
  PENTACLE_FLOOR_DESCS,
  FLOOR_INFO_ROLES,
  FLOOR_USABLE_ROLES,
} from "../floorInventory.js";

describe("pentacle identification / desc", () => {
  it("未識別ペンで描いた魔方陣は説明が不詳", () => {
    const dg = {
      items: [], traps: [], vents: [], springs: [], bigboxes: [],
      pentacles: [{
        id: "p1", x: 0, y: 0, kind: "explosion", name: "琥珀の魔方陣",
        penIK: "n:explosion",
      }],
    };
    const fl = listFloorInventoryEntries(dg, 0, 0, { ident: new Set() });
    expect(fl.all[0].desc).toBe(PENTACLE_UNKNOWN_DESC);
    expect(fl.all[0]._pentacleIdentified).toBe(false);
  });

  it("識別後は魔方陣用の書き下ろし説明", () => {
    const dg = {
      items: [], traps: [], vents: [], springs: [], bigboxes: [],
      pentacles: [{
        id: "p1", x: 0, y: 0, kind: "explosion", name: "琥珀の魔方陣",
        penIK: "n:explosion",
      }],
    };
    const fl = listFloorInventoryEntries(dg, 0, 0, { ident: new Set(["n:explosion"]) });
    expect(fl.all[0].desc).toBe(PENTACLE_FLOOR_DESCS.explosion);
    expect(fl.all[0].desc).not.toMatch(/足元に/);
    expect(fl.all[0]._pentacleIdentified).toBe(true);
  });

  it("描画時識別済み（penIKなし）は常に詳細説明", () => {
    const dg = {
      items: [], traps: [], vents: [], springs: [], bigboxes: [],
      pentacles: [{
        id: "p1", x: 0, y: 0, kind: "sanctuary", name: "聖域の魔方陣",
      }],
    };
    const fl = listFloorInventoryEntries(dg, 0, 0, { ident: new Set() });
    expect(fl.all[0].desc).toBe(PENTACLE_FLOOR_DESCS.sanctuary);
  });

  it("固定転送は常に識別済み", () => {
    expect(isPentacleIdentified({ kind: "fixed_portal" }, new Set())).toBe(true);
  });

  it("書き下ろしはペン説明の「描く」文面ではない", () => {
    for (const [k, d] of Object.entries(PENTACLE_FLOOR_DESCS)) {
      if (k === "fixed_portal") continue;
      expect(d).not.toMatch(/足元に.+を描く/);
    }
  });
});

describe("listFloorInventoryEntries fixtures", () => {
  it("風穴・泉・大箱・魔方陣・階段を含める", () => {
    const map = Array.from({ length: 5 }, () => Array(5).fill("."));
    map[2][1] = ">";
    const dg = {
      map,
      items: [], traps: [],
      vents: [{ id: "v1", x: 1, y: 2, type: "vent" }],
      pentacles: [{ id: "p1", x: 1, y: 2, kind: "light", name: "明かりの魔方陣" }],
      springs: [{ id: "s1", x: 1, y: 2, contents: [] }],
      bigboxes: [{ id: "b1", x: 1, y: 2, kind: "identify", name: "鑑定の大箱", revealed: true }],
    };
    const fl = listFloorInventoryEntries(dg, 1, 2, { ident: new Set(["n:light"]) });
    expect(fl.fixtures.some((f) => f._floorRole === "stair")).toBe(true);
    expect(fl.fixtures.length).toBeGreaterThanOrEqual(5);
  });
});

describe("labels and action counts", () => {
  it("ラベルと説明のみアクション", () => {
    const pent = { _floorRole: "pentacle", name: "聖域の魔方陣" };
    expect(floorEntryLabel(pent, [], [])).toBe("【魔方陣】聖域の魔方陣");
    expect(floorEntryActionCount(pent, [], [])).toBe(1);
    expect(FLOOR_INFO_ROLES.has("pentacle")).toBe(true);
    expect(FLOOR_INFO_ROLES.has("stair")).toBe(false);
    expect(floorEntryRole(pent, [], [])).toBe("pentacle");
  });

  it("階段・大箱・泉は使用+説明の2アクション", () => {
    expect(FLOOR_USABLE_ROLES.has("stair")).toBe(true);
    expect(FLOOR_USABLE_ROLES.has("bigbox")).toBe(true);
    expect(FLOOR_USABLE_ROLES.has("spring")).toBe(true);
    expect(floorEntryActionCount({ _floorRole: "stair", stairDir: "down" }, [], [])).toBe(2);
    expect(floorEntryActionCount({ _floorRole: "bigbox" }, [], [])).toBe(2);
    expect(floorEntryActionCount({ _floorRole: "spring" }, [], [])).toBe(2);
    expect(floorUseLabel({ _floorRole: "stair", stairDir: "down" })).toBe("降りる");
    expect(floorUseLabel({ _floorRole: "stair", stairDir: "up" }, { depth: 1 })).toBe("出る");
    expect(floorUseLabel({ _floorRole: "stair", stairDir: "up" }, { depth: 3 })).toBe("上る");
    expect(floorUseLabel({ _floorRole: "bigbox" })).toBe("調べる");
    expect(floorUseLabel({ _floorRole: "spring" })).toBe("使う");
  });

  it("useKeyHandlerの足元一覧は壁抜け中の埋め込みアイテムを許可し、モバイルパッドは大箱descと登録モードに対応する", () => {
    const khSrc = readFileSync(new URL("../useKeyHandler.js", import.meta.url), "utf8");
    const gSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(khSrc).toContain("allowEmbeddedItems: (_p2.wallWalkTurns || 0) > 0 && [T.WALL, T.BWALL].includes(_dg2.map?.[_p2.y]?.[_p2.x]),");
    expect(gSrc.split('if (bigboxMode === "desc") { setBigboxMode("menu"); setBigboxMenuSel(0); return; }').length - 1).toBeGreaterThanOrEqual(2);
    expect(gSrc).toContain("const _isFlPg3 = !registerModeRef.current && _flAll3.length > 0 && invPage === _invOnlyPg3;");
    expect(gSrc).toContain("if (registerModeRef.current && _it) {");
  });
});
