import { describe, expect, it } from "vitest";
import { validateBody, runsStatsKey } from "../api/ranking.js";

const base = {
  playerId: "p1", playerName: "冒険者", dungeonType: "beginner",
  score: 100, turns: 20, elapsedMs: 1000,
};

describe("ランキングAPIの結果確定チェック", () => {
  it.each([
    {}, { cleared: false }, { survived: true },
    { cleared: "false", survived: "false" }, { cleared: 1 },
  ])("クリア・死亡が確定していない投稿を拒否する %#", flags => {
    expect(validateBody({ ...base, ...flags }).ok).toBe(false);
  });
  it.each([
    { cleared: true, survived: true },
    { cleared: false, survived: false },
  ])("確定した結果を受け入れる %#", flags => {
    expect(validateBody({ ...base, ...flags })).toMatchObject({ ok: true, data: flags });
  });
  it("クリアボーナス・到達階ボーナス・最深階を保持し、負値は0にする", () => {
    expect(validateBody({
      ...base, cleared: true, survived: true,
      clearBonus: 10000, depthBonus: 500, maxReachedFloor: 10,
    })).toMatchObject({ ok: true, data: { clearBonus: 10000, depthBonus: 500, maxReachedFloor: 10 } });
    expect(validateBody({
      ...base, cleared: false, survived: false,
      clearBonus: -1, depthBonus: -2, maxReachedFloor: -3,
    })).toMatchObject({ ok: true, data: { clearBonus: 0, depthBonus: 0, maxReachedFloor: 0 } });
  });
});

describe("ダンジョン別挑戦回数の集計キー", () => {
  it("ダンジョンと持ち込み区分でキーを分ける", () => {
    expect(runsStatsKey("beginner", false)).toBe("stats:runs:beginner:0");
    expect(runsStatsKey("beginner", true)).toBe("stats:runs:beginner:1");
    expect(runsStatsKey("legend")).toBe("stats:runs:legend:0");
  });
});
