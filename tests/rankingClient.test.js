import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { fetchRanking, fetchRankingStats, isCarryInRun, isRankableRun, submitRunResult, validateSubmitPayload, RANKING_DUNGEON_IDS, rankingApiUrl, RANKING_API_ABSOLUTE_URL } from "../rankingClient.js";

function makeStorage() {
  return {
    _data: {},
    getItem(key) { return this._data[key] ?? null; },
    setItem(key, value) { this._data[key] = value; },
    removeItem(key) { delete this._data[key]; },
  };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", makeStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("validateSubmitPayload", () => {
  const base = {
    playerId: "pid-1",
    playerName: "テスト",
    dungeonType: "beginner",
    score: 100,
    turns: 50,
    elapsedMs: 12000,
    depth: 3,
    level: 2,
    cleared: false,
    survived: false,
  };

  it("正常系", () => {
    const r = validateSubmitPayload(base);
    expect(r.ok).toBe(true);
    expect(r.body.score).toBe(100);
    expect(r.body.playerName).toBe("テスト");
    expect(r.body.clearBonus).toBe(0);
    expect(r.body.depthBonus).toBe(0);
  });

  it("クリアボーナス・到達階ボーナス・最深階を保持する", () => {
    const r = validateSubmitPayload({
      ...base, cleared: true, survived: true,
      score: 20100, gold: 100, itemsValue: 0, clearBonus: 10000, depthBonus: 10000, maxReachedFloor: 10,
    });
    expect(r.ok).toBe(true);
    expect(r.body.clearBonus).toBe(10000);
    expect(r.body.depthBonus).toBe(10000);
    expect(r.body.maxReachedFloor).toBe(10);
  });

  it("クリアまたは死亡だけをランキング対象にする", () => {
    expect(isRankableRun({ cleared: true, survived: true })).toBe(true);
    expect(isRankableRun({ cleared: false, survived: false })).toBe(true);
    expect(isRankableRun({ cleared: false, survived: true })).toBe(false);
    expect(validateSubmitPayload({ ...base, survived: true }).ok).toBe(false);
  });

  it("持ち込み金または持ち込みアイテムの有無を判定する", () => {
    expect(isCarryInRun({ startGold: 1, startInventory: [] })).toBe(true);
    expect(isCarryInRun({ startGold: 0, startInventory: [{ name: "短剣" }] })).toBe(true);
    expect(isCarryInRun({ startGold: 0, startInventory: [] })).toBe(false);
  });

  it("debug は拒否", () => {
    expect(validateSubmitPayload({ ...base, dungeonType: "debug" }).ok).toBe(false);
  });

  it("tutorial は拒否", () => {
    expect(validateSubmitPayload({ ...base, dungeonType: "tutorial" }).ok).toBe(false);
  });

  it("許可ダンジョンのみ", () => {
    for (const id of RANKING_DUNGEON_IDS) {
      expect(validateSubmitPayload({ ...base, dungeonType: id }).ok).toBe(true);
    }
  });

  it("名前必須", () => {
    expect(validateSubmitPayload({ ...base, playerName: "" }).ok).toBe(false);
  });

  it("負のスコアは拒否", () => {
    expect(validateSubmitPayload({ ...base, score: -1 }).ok).toBe(false);
  });

  it("オフラインでも自分のスコアランキングへ保存する", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const result = await submitRunResult(base);
    expect(result.offline).toBe(true);

    const ranking = await fetchRanking({
      board: "score", dungeon: "beginner", mine: true, playerId: "pid-1",
    });
    expect(ranking.ok).toBe(true);
    expect(ranking.offline).toBe(true);
    expect(ranking.entries).toHaveLength(1);
    expect(ranking.entries[0]).toMatchObject({ playerName: "テスト", score: 100, cleared: false });
  });

  it("自分のクリアタイムランキングはクリア結果だけを表示する", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await submitRunResult({ ...base, cleared: false, score: 500 });
    await submitRunResult({ ...base, cleared: true, score: 700, elapsedMs: 9000 });

    const ranking = await fetchRanking({
      board: "clear", dungeon: "beginner", mine: true, playerId: "pid-1",
    });
    expect(ranking.entries).toHaveLength(1);
    expect(ranking.entries[0]).toMatchObject({ cleared: true, elapsedMs: 9000 });
  });

  it("既存のローカル生還記録も一覧から除外する", async () => {
    localStorage.setItem("roguelike_ranking_local_v1", JSON.stringify([
      { playerId: "pid-1", dungeonType: "beginner", cleared: false, survived: true, score: 999 },
      { ...base, localId: "death", runId: "death" },
    ]));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const ranking = await fetchRanking({ board: "score", dungeon: "beginner", mine: true, playerId: "pid-1" });
    expect(ranking.entries).toHaveLength(1);
    expect(ranking.entries[0].runId).toBe("death");
  });

  it("持ち込みあり・なしのローカル記録を分ける", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await submitRunResult({ ...base, score: 100, carryIn: false });
    await submitRunResult({ ...base, score: 200, carryIn: true });

    const noCarry = await fetchRanking({ board: "score", dungeon: "beginner", carryIn: false, mine: true, playerId: "pid-1" });
    const withCarry = await fetchRanking({ board: "score", dungeon: "beginner", carryIn: true, mine: true, playerId: "pid-1" });
    expect(noCarry.entries).toHaveLength(1);
    expect(noCarry.entries[0].score).toBe(100);
    expect(withCarry.entries).toHaveLength(1);
    expect(withCarry.entries[0].score).toBe(200);
  });

  it("配信先ホスト名でランキングAPI送信先を切り替える", () => {
    expect(rankingApiUrl("rogue-olive.vercel.app")).toBe("/api/ranking");
    expect(rankingApiUrl("localhost")).toBe("/api/ranking");
    expect(rankingApiUrl("127.0.0.1")).toBe("/api/ranking");
    expect(rankingApiUrl("html5.plicy.net")).toBe(RANKING_API_ABSOLUTE_URL);
    expect(rankingApiUrl("akechiment-commits.github.io")).toBe(RANKING_API_ABSOLUTE_URL);
    expect(rankingApiUrl("")).toBe(RANKING_API_ABSOLUTE_URL);
    expect(rankingApiUrl(undefined)).toBe(RANKING_API_ABSOLUTE_URL);
  });

  it("ダンジョン別挑戦回数を受け取り、旧API応答でも壊れない", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ offline: false, totalRuns: 6, clears: {}, runs: { beginner: 2 } }),
    }));
    const st = await fetchRankingStats({ dungeon: "beginner", carryIn: false });
    expect(st.runs).toEqual({ beginner: 2 });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ offline: false, totalRuns: 6, clears: {} }),
    }));
    const old = await fetchRankingStats({ dungeon: "beginner", carryIn: false });
    expect(old.runs).toEqual({});
    expect(old.totalRuns).toBe(6);
  });
});
