import { BB_TYPES } from "./dungeonCatalog.js";

/* ===== RUN DISCOVERY TRACKER =====
   Module-level singleton so any game code can track discoveries
   without threading refs through deeply nested callbacks.         */

/* 敵名変更前の図鑑キーを、現行名へ一度だけ移行する。 */
export const MONSTER_DISCOVERY_MIGRATION_VERSION = 2;
const MONSTER_DISCOVERY_NAME_ALIASES_V1 = Object.freeze({
  "大ムカデ": "巨大ムカデ",
  "覇ムカデ": "重装甲ムカデ",
  "盗投士": "ひったくり",
  "大盗投士": "分捕り",
  "覇盗投士": "根刮ぎ",
  "強スケルトン": "骸骨戦士",
  "アンデッドナイト": "アンデッドナイ",
  "強水晶スライム": "プラチナスライム",
  "覇水晶スライム": "ダマスカスライム",
  "強ゼラチンキューブ": "大ゼラチンキューブ",
  "覇ゼラチンキューブ": "暴食ゼラチンキューブ",
  "術師": "杖術師",
  "強術師": "杖魔人",
  "大術師": "杖ゴミ",
  "解装士": "強引タヌキ",
  "強解装士": "無理矢理タヌキ",
  "覇解装士": "すっぽんタヌキ",
  "シールド蟹": "どこにも居場所がカニ",
  "強引きダコ": "ひっぱりダコ",
  "覇引きダコ": "吸い込みダコ",
  "催眠術使い": "土下座鈴木右衛門",
  "強催眠術使い": "飛翔土下座鈴木右衛門",
  "大催眠術使い": "焼き土下座鈴木右衛門",
  "強ゴーレム": "ゴーレムLv2",
  "覇ゴーレム": "ゴーレムーガ",
  "強からめ鬼": "がんじがらめ鬼",
  "覇からめ鬼": "こんがらマッチョ",
  "強突進角獣": "激突角獣",
  "覇突進角獣": "猪突角獣",
  "むちちむち": "モチチモチ",
  "強ハンマーオーガ": "ボンバーオーガ",
  "覇ハンマーオーガ": "オーガキング",
  "魔法反射師": "ミラーマン",
  "強魔法反射師": "全反射マン",
  "覇魔法反射師": "ペルセウスマン",
  "ラプラス": "ナンチュウ",
  "キラープラスター": "ラプラス",
});
const MONSTER_DISCOVERY_NAME_ALIASES_V2 = Object.freeze({
  "むちちむち": "モチチモチ？",
  "モチチモチ": "モチチモチ？",
});

let _disc = { items: {}, monsters: {}, traps: {}, bigboxes: {}, monsterNameMigrationVersion: MONSTER_DISCOVERY_MIGRATION_VERSION };
let _pendingBigboxes = []; /* 今回の冒険で壊した大箱（ゲームオーバー/帰還時に確定） */
let _trackedEntities = new WeakSet();
let _pendingBigboxEntities = new WeakSet();

function countOf(entry) {
  const count = Number(entry?.count);
  return Number.isFinite(count) ? count : 1;
}

function renameMonsterDiscoveryEntries(entries, aliases) {
  const result = {};
  for (const [key, rawEntry] of Object.entries(entries || {})) {
    const entry = rawEntry && typeof rawEntry === "object"
      ? rawEntry
      : { name: key, count: 1 };
    const sourceName = entry.name || key;
    const targetName = aliases[sourceName]
      || aliases[key]
      || sourceName;
    const existing = result[targetName];
    const incomingIsCanonical = sourceName === targetName && key === targetName;
    const merged = existing
      ? (incomingIsCanonical ? { ...existing, ...entry } : { ...entry, ...existing })
      : { ...entry };
    result[targetName] = {
      ...merged,
      name: targetName,
      count: (existing ? countOf(existing) : 0) + countOf(entry),
    };
  }
  return result;
}

export function migrateMonsterDiscoveries(entries, version = 0) {
  const fromVersion = Number.isInteger(version) ? version : 0;
  let migrated = { ...(entries || {}) };
  if (fromVersion < 1) migrated = renameMonsterDiscoveryEntries(migrated, MONSTER_DISCOVERY_NAME_ALIASES_V1);
  if (fromVersion < 2) migrated = renameMonsterDiscoveryEntries(migrated, MONSTER_DISCOVERY_NAME_ALIASES_V2);
  return migrated;
}

export function normalizeDiscoveryData(data) {
  if (!data) return null;
  return {
    ...data,
    monsters: migrateMonsterDiscoveries(data.monsters, data.monsterNameMigrationVersion),
    monsterNameMigrationVersion: MONSTER_DISCOVERY_MIGRATION_VERSION,
  };
}

export function resetDiscoveries() {
  _disc = { items: {}, monsters: {}, traps: {}, bigboxes: {}, monsterNameMigrationVersion: MONSTER_DISCOVERY_MIGRATION_VERSION };
  _pendingBigboxes = [];
  _trackedEntities = new WeakSet();
  _pendingBigboxEntities = new WeakSet();
}

/* 図鑑の回数は個体単位。セーブ後も維持できるよう印をエンティティに残し、
   凍結されたテスト用オブジェクトなどには WeakSet だけで対応する。 */
function markEntityTracked(entity) {
  if (!entity || typeof entity !== "object") return false;
  if (entity._encyclopediaTracked || _trackedEntities.has(entity)) return false;
  _trackedEntities.add(entity);
  try { entity._encyclopediaTracked = true; } catch { /* frozen object */ }
  return true;
}

function _bumpEntry(bucket, key, entry) {
  if (!bucket[key]) {
    bucket[key] = { ...entry, count: 1 };
  } else {
    bucket[key].count = (bucket[key].count || 0) + 1;
  }
}

const BIGBOX_TYPE_BY_KIND = new Map(BB_TYPES.map((entry) => [entry.kind, entry]));

function isDiscoverableBigbox(bb) {
  const definition = BIGBOX_TYPE_BY_KIND.get(bb?.kind);
  return !!definition && !bb.internalMonsterSynthesis && bb.name === definition.name;
}

export function trackItem(item) {
  if (!markEntityTracked(item)) return;
  const key = item.type === "food"
    ? `food_${item._foodBase || item.name}`
    : item.effect || (item.type + '_' + item.name);
  const entry = { name: item.name, tile: item.tile, type: item.type };
  if (item.type === "food") {
    entry.effect = item.effect;
    entry._foodBase = item._foodBase;
  }
  _bumpEntry(_disc.items, key, entry);
}

export function trackMonster(mon) {
  if (!markEntityTracked(mon)) return;
  const key = mon.name;
  _bumpEntry(_disc.monsters, key, { name: mon.name, tile: mon.tile });
}

export function trackTrap(trap) {
  if (trap) delete trap._foodTemporaryReveal;
  if (!markEntityTracked(trap)) return;
  const key = trap.effect || trap.name;
  _bumpEntry(_disc.traps, key, { name: trap.name, tile: trap.tile });
}

export function trackBigbox(bb) {
  if (!isDiscoverableBigbox(bb) || !markEntityTracked(bb)) return;
  const key = bb.kind;
  _bumpEntry(_disc.bigboxes, key, { name: bb.name, tile: 38, kind: bb.kind });
}

/* 今回の冒険で壊した大箱を一時ステージ（ゲームオーバー/帰還時に確定） */
export function stageBigbox(bb) {
  if (!isDiscoverableBigbox(bb) || typeof bb !== "object") return;
  if (_trackedEntities.has(bb) || _pendingBigboxEntities.has(bb)) return;
  _pendingBigboxEntities.add(bb);
  _pendingBigboxes.push({
    entity: bb,
    entry: { name: bb.name, tile: 38, kind: bb.kind },
  });
}

/* セーブ用：ステージ中の大箱の図鑑エントリ一覧を返す */
export function getPendingBigboxes() {
  return _pendingBigboxes.map(({ entry }) => ({ ...entry }));
}

/* ステージ中の大箱を図鑑に確定する */
export function commitPendingBigboxes() {
  for (const { entity, entry } of _pendingBigboxes) {
    if (!entity || markEntityTracked(entity)) _bumpEntry(_disc.bigboxes, entry.kind, entry);
  }
  _pendingBigboxes = [];
  _pendingBigboxEntities = new WeakSet();
}

export function restoreDiscoveries(data) {
  if (!data) return;
  const normalized = normalizeDiscoveryData(data);
  _disc = {
    items:    { ...(normalized.items || {}) },
    monsters: { ...(normalized.monsters || {}) },
    traps:    { ...(normalized.traps || {}) },
    bigboxes: { ...(normalized.bigboxes || {}) },
    monsterNameMigrationVersion: normalized.monsterNameMigrationVersion,
  };
  /* セーブに含まれていたステージ中の大箱を復元する（実体はフロアに残っていないのでエントリのみ） */
  _pendingBigboxes = Array.isArray(data.pendingBigboxes)
    ? data.pendingBigboxes
        .filter((entry) => entry && typeof entry === "object" && entry.kind)
        .map((entry) => ({ entity: null, entry: { name: entry.name, tile: 38, kind: entry.kind } }))
    : [];
  _pendingBigboxEntities = new WeakSet();
}

/* ラン中の発見記録のうち、未識別のものは名付け候補・願いカタログ等の表示に出さない。
   内部記録と死亡/帰還時の永続図鑑反映は従来通り（持っていなくても載る）。
   resolveIdentKey(entry) は識別対象なら identKey、対象外なら null を返す。 */
export function filterIdentifiedRunDiscoveries(runDisc, identState, resolveIdentKey) {
  const ident = identState?.ident instanceof Set ? identState.ident : new Set(identState?.ident || []);
  const allKnown = !!identState?.allBcKnown;
  const items = {};
  for (const [key, entry] of Object.entries(runDisc?.items || {})) {
    const identKey = resolveIdentKey ? resolveIdentKey(entry) : null;
    if (identKey && !allKnown && !ident.has(identKey)) continue;
    items[key] = entry;
  }
  const knownBb = identState?.identifiedBigboxes;
  const bigboxes = {};
  for (const [kind, entry] of Object.entries(runDisc?.bigboxes || {})) {
    const bbKind = entry?.kind || kind;
    const known = allKnown || (knownBb instanceof Set ? knownBb.has(bbKind) : Array.isArray(knownBb) ? knownBb.includes(bbKind) : false);
    if (!known) continue;
    bigboxes[kind] = entry;
  }
  return { ...(runDisc || {}), items, bigboxes };
}

export function getDiscoveries() {
  return {
    items:    { ..._disc.items },
    monsters: { ..._disc.monsters },
    traps:    { ..._disc.traps },
    bigboxes: { ..._disc.bigboxes },
    monsterNameMigrationVersion: _disc.monsterNameMigrationVersion,
  };
}
