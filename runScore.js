import { itemPrice } from "./items.js";

/* ダンジョン総階数。クリアボーナスは階数^2 x 100（案B）。 */
export const DUNGEON_FLOORS = {
  tutorial: 3,
  beginner: 10,
  intermediate: 20,
  advanced: 30,
  legend: 50,
};

/** クリア時のみ加算するボーナス。未クリア・対象外ダンジョンは 0。 */
export function clearBonusFor(dungeonType, cleared) {
  if (!cleared) return 0;
  const floors = DUNGEON_FLOORS[dungeonType];
  return floors ? floors * floors * 100 : 0;
}

/**
 * 到達階ボーナス = 最深到達階 x 1,000。死亡・生還・クリアを問わず入る。
 * @param {number} maxReachedFloor この冒険で到達した最深階（総階数でクランプ済み）
 * @param {string} dungeonType
 */
export function depthBonusFor(maxReachedFloor, dungeonType) {
  void dungeonType;
  const floor = Math.floor(Number(maxReachedFloor) || 0);
  return floor > 0 ? floor * 1000 : 0;
}

/**
 * 探索終了時のスコア（所持金 + 所持品価値 + 到達階ボーナス + クリアボーナス）。
 * @param {object} player
 * @param {{ cleared?: boolean, dungeonType?: string, maxReachedFloor?: number }} [opts]
 */
export function computeRunScore(player, opts = {}) {
  const inv = player?.inventory || [];
  let itemsValue = 0;
  for (const it of inv) {
    try {
      itemsValue += itemPrice(it) || 0;
    } catch {
      /* 壊れたアイテムは 0 */
    }
  }
  const gold = player?.gold || 0;
  const dungeonType = opts?.dungeonType || null;
  const floors = DUNGEON_FLOORS[dungeonType];
  const rawMaxReached = Number(opts?.maxReachedFloor);
  let maxReachedFloor = Number.isFinite(rawMaxReached) && rawMaxReached > 0
    ? Math.floor(rawMaxReached)
    : (player?.depth || 0);
  if (floors) maxReachedFloor = Math.min(maxReachedFloor, floors);
  const clearBonus = clearBonusFor(dungeonType, !!opts?.cleared);
  const depthBonus = depthBonusFor(maxReachedFloor, dungeonType);
  return {
    gold,
    itemsValue,
    clearBonus,
    depthBonus,
    maxReachedFloor,
    score: gold + itemsValue + depthBonus + clearBonus,
    turns: player?.turns || 0,
    depth: player?.depth || 0,
    level: player?.level || 0,
  };
}

/**
 * ランキング詳細のスコア内訳表示。
 * ボーナスが 0 の項目（旧記録等）は表示しない。
 */
export function formatScoreBreakdown(entry) {
  const parts = [
    `所持金 ${(entry?.gold ?? 0).toLocaleString()}G`,
    `所持品価値 ${(entry?.itemsValue ?? 0).toLocaleString()}G`,
  ];
  if ((entry?.depthBonus ?? 0) > 0) parts.push(`到達階ボーナス ${entry.depthBonus.toLocaleString()}G`);
  if ((entry?.clearBonus ?? 0) > 0) parts.push(`クリアボーナス ${entry.clearBonus.toLocaleString()}G`);
  return `スコア ${(entry?.score ?? 0).toLocaleString()}G（${parts.join("＋")}）`;
}

/**
 * ミリ秒を表示用文字列に（例: 1:05 / 1:02:03）。
 * @param {number} ms
 */
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(Number(ms) || 0) / 1000);
  const s = Math.floor(total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }
  return `${m}:${String(sec).padStart(2, "0")}`;
}

/**
 * 帰還／ゲームオーバー payload 用のスコア＋時間フィールド。
 * @param {object} player
 * @param {{ getElapsedMs?: () => number }|null} timer
 * @param {{ cleared?: boolean, dungeonType?: string, maxReachedFloor?: number }} [opts]
 */
export function buildRunResultExtras(player, timer = null, opts = {}) {
  const base = computeRunScore(player, opts);
  const elapsedMs = timer && typeof timer.getElapsedMs === "function"
    ? Math.max(0, Math.floor(timer.getElapsedMs()))
    : 0;
  return { ...base, elapsedMs };
}
