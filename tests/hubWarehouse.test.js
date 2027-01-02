import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  clampCarryGold,
  depositDungeonGold,
  validateHubShopPurchase,
  validateBulkToWarehouse,
  mergeReturnItemsToWarehouse,
  isWarehouseOverCapacity,
  canStartAdventure,
  hubItemDisplayName,
} from "../hubWarehouse.js";
import { sortWarehouseItems } from "../utils.js";

describe("bank gold", () => {
  it("持ち込み額を銀行残高以内に制限する", () => {
    expect(clampCarryGold(1000, 250)).toBe(250);
    expect(clampCarryGold(1000, 1500)).toBe(1000);
    expect(clampCarryGold(1000, -1)).toBe(0);
  });

  it("帰還時に冒険中の所持金を銀行へ預ける", () => {
    expect(depositDungeonGold(1000, 500, 1)).toEqual({ bankGold: 1500, deposited: 500 });
    expect(depositDungeonGold(1000, 501, 0.5)).toEqual({ bankGold: 1250, deposited: 250 });
  });
});

describe("isWarehouseOverCapacity", () => {
  it("上限ちょうどはオーバーではない", () => {
    expect(isWarehouseOverCapacity(100, 100)).toBe(false);
  });

  it("上限を1つ超えたらオーバー", () => {
    expect(isWarehouseOverCapacity(101, 100)).toBe(true);
  });
});

describe("canStartAdventure", () => {
  it("倉庫が上限以内なら出発可能", () => {
    expect(canStartAdventure(100, 100)).toEqual({ ok: true });
  });

  it("倉庫オーバー中は出発不可", () => {
    expect(canStartAdventure(101, 100)).toEqual({
      ok: false,
      reason: "warehouse_over_capacity",
    });
  });
});

describe("validateHubShopPurchase", () => {
  it("条件を満たせば購入可能", () => {
    expect(validateHubShopPurchase(50, 100, 1000, 100)).toEqual({ ok: true });
  });

  it("所持金不足なら拒否", () => {
    expect(validateHubShopPurchase(50, 100, 50, 100)).toEqual({
      ok: false,
      reason: "insufficient_gold",
    });
  });

  it("倉庫満杯なら拒否（代金だけ消費するバグの防止）", () => {
    expect(validateHubShopPurchase(100, 100, 1000, 100)).toEqual({
      ok: false,
      reason: "warehouse_full",
    });
  });
});

describe("validateBulkToWarehouse", () => {
  it("空きがあれば移動可能", () => {
    expect(validateBulkToWarehouse(98, 100, 2)).toEqual({ ok: true });
  });

  it("1個でも溢れるなら拒否", () => {
    expect(validateBulkToWarehouse(99, 100, 2)).toEqual({
      ok: false,
      reason: "insufficient_space",
      freeSlots: 1,
      moveCount: 2,
    });
  });

  it("選択0個なら拒否", () => {
    expect(validateBulkToWarehouse(50, 100, 0)).toEqual({
      ok: false,
      reason: "nothing_selected",
    });
  });
});

describe("mergeReturnItemsToWarehouse", () => {
  it("帰還時は容量を超えてもすべて追加する", () => {
    const wh = Array.from({ length: 98 }, (_, i) => ({ name: `item${i}`, type: "potion" }));
    const returns = [
      { name: "薬A", type: "potion" },
      { name: "薬B", type: "potion" },
      { name: "薬C", type: "potion" },
    ];
    const result = mergeReturnItemsToWarehouse(wh, 100, returns);
    expect(result.warehouse).toHaveLength(101);
    expect(result.added).toBe(3);
    expect(result.overCapacity).toBe(true);
  });

  it("ゴールアイテムは倉庫に入れない", () => {
    const result = mergeReturnItemsToWarehouse([], 100, [
      { name: "輝く宝玉", type: "goal" },
      { name: "回復薬", type: "potion" },
    ]);
    expect(result.warehouse).toHaveLength(1);
    expect(result.warehouse[0].name).toBe("回復薬");
    expect(result.overCapacity).toBe(false);
  });

  it("倉庫満杯でも帰還品はすべて追加する", () => {
    const wh = Array.from({ length: 100 }, (_, i) => ({ name: `item${i}`, type: "food" }));
    const result = mergeReturnItemsToWarehouse(wh, 100, [{ name: "パン", type: "food" }]);
    expect(result.warehouse).toHaveLength(101);
    expect(result.added).toBe(1);
    expect(result.overCapacity).toBe(true);
  });

  it("ひとくいばこは擬態を維持したまま正体判明済みになり、壺の中身にも再帰適用され、入力を変更しない", () => {
    const topMimic = {
      name: "回復薬",
      type: "potion",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const innerMimic = {
      name: "強い剣",
      type: "weapon",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 2, name: "ミミック", identified: false },
    };
    const pot = {
      name: "保存の壺",
      type: "pot",
      capacity: 3,
      contents: [innerMimic],
    };

    const result = mergeReturnItemsToWarehouse([], 100, [topMimic, pot]);
    const savedMimic = result.warehouse.find((it) => it.type === "potion");
    const savedPot = result.warehouse.find((it) => it.type === "pot");

    expect(savedMimic._hitokuibako).toMatchObject({ name: "ひとくいばこ", identified: true });
    expect(savedMimic.fullIdent).toBe(true);
    expect(savedMimic.bcKnown).toBe(true);
    expect(savedPot.contents[0]._hitokuibako).toMatchObject({ name: "ミミック", identified: true });
    expect(savedPot.contents[0].fullIdent).toBe(true);
    expect(savedPot.contents[0].bcKnown).toBe(true);
    expect(hubItemDisplayName(savedMimic)).toBe("ひとくいばこ");
    expect(hubItemDisplayName(savedPot.contents[0])).toBe("ミミック");

    // 入力オブジェクトは変更されない
    expect(topMimic._hitokuibako.identified).toBe(false);
    expect(innerMimic._hitokuibako.identified).toBe(false);
  });
});

describe("sortWarehouseItems", () => {
  it("ひとくいばこは偽装先の種別で散らばらず末尾にまとめて並ぶ", () => {
    const w = { name: "短剣", type: "weapon" };
    const p = { name: "回復薬", type: "potion" };
    const m1 = { name: "短剣", type: "weapon", _hitokuibako: { name: "ミミック", identified: true } };
    const m2 = { name: "回復薬", type: "potion", _hitokuibako: { name: "ひとくいばこ", identified: true } };
    const sorted = sortWarehouseItems([m1, p, m2, w]);
    expect(sorted.map((it) => hubItemDisplayName(it))).toEqual(["短剣", "回復薬", "ひとくいばこ", "ミミック"]);
  });

  it("ダンジョン入口は切替後のmaxStartで開始階をクランプして出発する", () => {
    const hubSrc = readFileSync(new URL("../HubScreen.jsx", import.meta.url), "utf8");
    expect(hubSrc).toContain("const effectiveStartDepth = (isDebug || isTutorial) ? 1 : Math.min(Math.max(1, startDepth), maxStart);");
    expect(hubSrc).toContain("startDepth:  effectiveStartDepth,");
    expect(hubSrc).toContain("開始階: B{effectiveStartDepth}F");
  });

  it("HubScreenはniebelung_ringの+値表示・原子的な倉庫移動/購入ガード・ranking border focusArea===3を持つ", () => {
    const hubSrc = readFileSync(new URL("../HubScreen.jsx", import.meta.url), "utf8");
    expect(hubSrc).toContain('["power_ring","defense_ring","life_ring","niebelung_ring"].includes(it.effect)');
    expect(hubSrc).toContain("if (idx < 0 || idx >= inv.length || curWh.length >= maxWh) return prev;");
    expect(hubSrc).not.toContain(".slice(0, prev.warehouseMax || 100)");
    expect(hubSrc).toContain("if (!stock.includes(item)) return prev;");
    expect(hubSrc).toContain("if (!validateHubShopPurchase(curWh.length, maxWh, curGold, price).ok) return prev;");
    expect(hubSrc).toContain('border: focusArea === 3 ? "1px solid #2a4a6a" : "1px solid transparent",');
  });
});
