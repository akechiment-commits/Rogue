import { describe, it, expect } from "vitest";
import { computeRunScore, formatElapsed, buildRunResultExtras, clearBonusFor, depthBonusFor, formatScoreBreakdown } from "../runScore.js";

describe("computeRunScore", () => {
  it("所持金＋到達階ボーナス（最深到達階×1,000）", () => {
    const r = computeRunScore({ gold: 100, inventory: [], turns: 10, depth: 2, level: 3 });
    expect(r.gold).toBe(100);
    expect(r.itemsValue).toBe(0);
    expect(r.maxReachedFloor).toBe(2);
    expect(r.depthBonus).toBe(2000);
    expect(r.clearBonus).toBe(0);
    expect(r.score).toBe(2100);
    expect(r.turns).toBe(10);
  });

  it("死亡でも到達階ボーナスが入り、クリアボーナスは入らない", () => {
    expect(depthBonusFor(7, "beginner")).toBe(7000);
    expect(depthBonusFor(0, "beginner")).toBe(0);
    const r = computeRunScore(
      { gold: 100, inventory: [], turns: 0, depth: 7, level: 3 },
      { cleared: false, dungeonType: "beginner", maxReachedFloor: 7 },
    );
    expect(r.depthBonus).toBe(7000);
    expect(r.clearBonus).toBe(0);
    expect(r.score).toBe(7100);
  });

  it("アイテム価値を加算する", () => {
    const r = computeRunScore({
      gold: 50,
      inventory: [
        { name: "回復薬", type: "potion", effect: "heal", sellPrice: 100 },
        { name: "矢", type: "arrow", count: 3, sellPrice: 10 },
      ],
      turns: 0,
      depth: 1,
      level: 1,
    });
    expect(r.gold).toBe(50);
    expect(r.itemsValue).toBeGreaterThan(0);
    expect(r.depthBonus).toBe(1000);
    expect(r.score).toBe(r.gold + r.itemsValue + r.depthBonus);
    expect(r.clearBonus).toBe(0);
  });

  it.each([
    ["tutorial", 900],
    ["beginner", 10000],
    ["intermediate", 40000],
    ["advanced", 90000],
    ["legend", 250000],
  ])("クリアボーナス案B: %s は %i", (dungeonType, bonus) => {
    expect(clearBonusFor(dungeonType, true)).toBe(bonus);
    const r = computeRunScore(
      { gold: 100, inventory: [], turns: 0, depth: 1, level: 1 },
      { cleared: true, dungeonType, maxReachedFloor: 999 },
    );
    expect(r.clearBonus).toBe(bonus);
    expect(r.depthBonus).toBe(r.maxReachedFloor * 1000);
    expect(r.score).toBe(100 + r.depthBonus + bonus);
    /* 到達最深階は総階数でクランプする（宝部屋等で超えても増えない）。 */
    expect(r.maxReachedFloor).toBeLessThanOrEqual(50);
  });

  it("未クリア・対象外ダンジョンではクリアボーナスなし", () => {
    for (const dungeonType of ["tutorial", "beginner", "intermediate", "advanced", "legend"]) {
      expect(clearBonusFor(dungeonType, false)).toBe(0);
    }
    expect(clearBonusFor("debug", true)).toBe(0);
    expect(clearBonusFor(undefined, true)).toBe(0);
    const r = computeRunScore(
      { gold: 100, inventory: [], turns: 0, depth: 10, level: 1 },
      { cleared: false, dungeonType: "beginner", maxReachedFloor: 10 },
    );
    expect(r.clearBonus).toBe(0);
    expect(r.maxReachedFloor).toBe(10);
    expect(r.depthBonus).toBe(10000);
    expect(r.score).toBe(10100);
  });
});

describe("formatScoreBreakdown", () => {
  it("到達階ボーナスとクリアボーナスを分けて出す", () => {
    expect(formatScoreBreakdown({
      score: 20100, gold: 100, itemsValue: 0, depthBonus: 10000, clearBonus: 10000,
    })).toBe("スコア 20,100G（所持金 100G＋所持品価値 0G＋到達階ボーナス 10,000G＋クリアボーナス 10,000G）");
  });

  it("ボーナス0・旧記録ではその項目を出さない", () => {
    expect(formatScoreBreakdown({ score: 100, gold: 100, itemsValue: 0 }))
      .toBe("スコア 100G（所持金 100G＋所持品価値 0G）");
    expect(formatScoreBreakdown({
      score: 7100, gold: 100, itemsValue: 0, depthBonus: 7000, clearBonus: 0,
    })).toBe("スコア 7,100G（所持金 100G＋所持品価値 0G＋到達階ボーナス 7,000G）");
  });
});

describe("formatElapsed", () => {
  it("分:秒", () => {
    expect(formatElapsed(65_000)).toBe("1:05");
    expect(formatElapsed(5_000)).toBe("0:05");
  });

  it("時:分:秒", () => {
    expect(formatElapsed(3_662_000)).toBe("1:01:02");
  });
});

describe("buildRunResultExtras", () => {
  it("タイマーから elapsedMs を取る", () => {
    const extras = buildRunResultExtras(
      { gold: 10, inventory: [], turns: 5, depth: 1, level: 1 },
      { getElapsedMs: () => 12345.6 },
    );
    expect(extras.depthBonus).toBe(1000);
    expect(extras.score).toBe(1010);
    expect(extras.elapsedMs).toBe(12345);
    expect(extras.turns).toBe(5);
  });

  it("cleared / dungeonType / maxReachedFloor を引き継ぐ", () => {
    const extras = buildRunResultExtras(
      { gold: 10, inventory: [], turns: 5, depth: 1, level: 1 },
      { getElapsedMs: () => 1000 },
      { cleared: true, dungeonType: "beginner", maxReachedFloor: 10 },
    );
    expect(extras.clearBonus).toBe(10000);
    expect(extras.depthBonus).toBe(10000);
    expect(extras.maxReachedFloor).toBe(10);
    expect(extras.score).toBe(20010);
  });
});
