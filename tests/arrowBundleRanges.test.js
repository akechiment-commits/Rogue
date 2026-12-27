import { describe, it, expect } from "vitest";
import { ARROW_BUNDLE_RANGES, rollArrowBundleCount } from "../items.js";

describe("arrow bundle ranges", () => {
  it("種別×経路の範囲表が承認値と一致する", () => {
    expect(ARROW_BUNDLE_RANGES).toEqual({
      "這いずり爆弾": { shop: [1, 3], loot: [1, 2], floor: [1, 2] },
      "誘導弾": { shop: [2, 6], loot: [2, 4], floor: [2, 3] },
      "魚雷": { shop: [2, 5], loot: [1, 3], floor: [1, 3] },
      "爆弾矢": { shop: [2, 6], loot: [2, 4], floor: [2, 3] },
      "強矢": { shop: [3, 8], loot: [2, 6], floor: [2, 4] },
      "貫きの矢": { shop: [3, 10], loot: [3, 8], floor: [2, 5] },
      "毒矢": { shop: [3, 10], loot: [2, 6], floor: [2, 4] },
      "矢": { shop: [5, 20], loot: [3, 15], floor: [3, 15] },
    });
  });

  it("ロール結果は常に範囲内、対象外は null", () => {
    for (const [name, contexts] of Object.entries(ARROW_BUNDLE_RANGES)) {
      for (const [context, [min, max]] of Object.entries(contexts)) {
        for (let i = 0; i < 200; i++) {
          const c = rollArrowBundleCount(name, context);
          expect(c).toBeGreaterThanOrEqual(min);
          expect(c).toBeLessThanOrEqual(max);
        }
      }
    }
    expect(rollArrowBundleCount("石", "shop")).toBeNull();
    expect(rollArrowBundleCount("氷塊", "loot")).toBeNull();
  });
});
