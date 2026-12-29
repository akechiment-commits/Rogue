/* ===== MID-DUNGEON SAVE / LOAD =====
   ダンジョン途中のゲーム状態を保存・復元する。
   装備品はインベントリ内のインデックスで参照を保持する。   */

import { installPlayerHpReverseHook, MW, MH, TI, uid } from "./utils.js";
import { normalizeDiscoveryData, getPendingBigboxes } from "./DiscoveryTracker.js";
import { unequipPlayerItem } from "./equipmentEffects.js";
import { installMonsterHpHook } from "./statusDuration.js";
import { ensureFakeNames, shopResaleListPrice } from "./items.js";
import { readStoredGameSave, writeStoredGameSave, discardStoredGameSave } from "./dungeonSaveStorage.js";
import { normalizeRegisteredItem } from "./registeredItem.js";

const GAME_SAVE_VERSION = 2;

function isInternalGravityTrigger(item) {
  return item?.name === '重力の力' && item?.type === 'misc';
}

function withoutInternalGravityTriggers(dungeon) {
  if (!dungeon || !Array.isArray(dungeon.items)) return dungeon;
  return {
    ...dungeon,
    items: dungeon.items.filter(item => !isInternalGravityTrigger(item)),
  };
}

function normalizeSavedFloor(dungeon, depth) {
  const floor = withoutInternalGravityTriggers(dungeon);
  if (!Number.isFinite(depth)) return floor;
  // 前の購入価格が記録されている旧セーブの店頭品を、現在の固定価格へ移す。
  for (const item of floor.items) {
    if (item.type === "gem" && item.shopPrice > 0 && item._gemBuyPrice > 0 && item._shopCharge == null) {
      item.shopPrice = shopResaleListPrice(item, depth);
      delete item._gemBuyPrice;
    }
  }
  return floor;
}

/* 旧セーブの石弾・氷塊も専用タイルへ揃える。 */
function normalizeProjectileTiles(value, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  if (value.type === "arrow" && (value.stone || value.magicStone)) value.tile = TI.STONE_PROJECTILE;
  if (value.type === "arrow" && value.iceChunk) value.tile = TI.ICE_CHUNK;
  for (const child of Object.values(value)) normalizeProjectileTiles(child, seen);
}

/* ---------- serialize ---------- */

function serializePlayer(p) {
  const inventory = p.inventory.filter(item => !isInternalGravityTrigger(item));
  const out = { ...p, inventory };
  /* 旧状態で所持品から消えた装備が残っていても、その補正をセーブへ持ち越さない。 */
  for (const item of [p.weapon, p.armor, p.arrow, ...(p.rings || [])]) {
    if (item && !inventory.includes(item)) unequipPlayerItem(out, item);
  }
  /* 装備品をインデックスに変換（inventory内のオブジェクト参照を保存不可能なため） */
  out._weaponIdx = out.weapon ? inventory.indexOf(out.weapon) : -1;
  out._armorIdx  = out.armor  ? inventory.indexOf(out.armor)  : -1;
  out._arrowIdx  = out.arrow  ? inventory.indexOf(out.arrow)  : -1;
  out._ringIdxs  = (out.rings || []).map(r => inventory.indexOf(r));
  /* シリアライズ用に参照を消す（JSONで循環しないように） */
  /* 登録アイテムは種類キー＋祝呪判明状態で保存する。旧 registeredIdx は廃止。 */
  delete out.registeredIdx;
  const _registered = normalizeRegisteredItem(out.registeredItem);
  if (_registered) out.registeredItem = _registered;
  else delete out.registeredItem;
  delete out.weapon;
  delete out.armor;
  delete out.arrow;
  delete out.rings;
  return out;
}

function deserializePlayer(data) {
  const p = { ...data };
  /* インデックスから装備品参照を復元 */
  p.weapon = data._weaponIdx >= 0 ? p.inventory[data._weaponIdx] : null;
  p.armor  = data._armorIdx  >= 0 ? p.inventory[data._armorIdx]  : null;
  p.arrow  = data._arrowIdx  >= 0 ? p.inventory[data._arrowIdx]  : null;
  p.rings  = (data._ringIdxs || []).map(i => i >= 0 ? p.inventory[i] : null).filter(Boolean);
  delete p._weaponIdx;
  delete p._armorIdx;
  delete p._arrowIdx;
  delete p._ringIdxs;
  delete p.registeredIdx; /* 旧形式は廃止 */
  const _registered = normalizeRegisteredItem(p.registeredItem);
  if (_registered) p.registeredItem = _registered;
  else delete p.registeredItem;
  delete p._hpReverseHook; /* フックは再インストール */
  installPlayerHpReverseHook(p);
  return p;
}

/* ---------- migration / validation ---------- */

function migrateV1ToV2(data) {
  return {
    ...data,
    version: GAME_SAVE_VERSION,
    floors: data.floors || {},
    ident: data.ident || [],
    nicknames: data.nicknames || {},
    floorTurns: data.floorTurns || 0,
    runActiveMs: data.runActiveMs || 0,
    penSpriteMap: data.penSpriteMap || {},
    potionSpriteMap: data.potionSpriteMap || {},
    msgs: data.msgs || [],
  };
}

function isSavedDungeon(dungeon) {
  if (!dungeon || typeof dungeon !== 'object') return false;
  for (const key of ['map', 'visible', 'explored']) {
    if (!Array.isArray(dungeon[key]) || dungeon[key].length !== MH ||
        !dungeon[key].every(row => Array.isArray(row) && row.length === MW)) return false;
  }
  return ['monsters', 'items', 'traps'].every(key =>
    Array.isArray(dungeon[key]) && dungeon[key].every(entry => entry && typeof entry === 'object'));
}

function isValidSaveData(data) {
  if (!data || (data.version !== 1 && data.version !== GAME_SAVE_VERSION)) return false;
  if (!Array.isArray(data.player?.inventory)) return false;
  if (!isSavedDungeon(data.dungeon) || !Object.values(data.floors || {}).every(isSavedDungeon)) return false;
  const player = data.player;
  if (!Number.isFinite(player.hp) || !Number.isFinite(player.maxHp) || player.maxHp <= 0 ||
      !Number.isInteger(player.x) || !Number.isInteger(player.y) ||
      player.x < 0 || player.x >= MW || player.y < 0 || player.y >= MH ||
      !player.inventory.every(item => item && typeof item === 'object')) return false;
  return [player._ringIdxs, data.ident, data.identifiedBigboxes, data.msgs]
    .every(value => value == null || Array.isArray(value));
}

function normalizeSaveData(data) {
  if (!isValidSaveData(data)) return null;
  const migrated = data.version === 1 ? migrateV1ToV2(data) : data;
  const oldInventory = migrated.player.inventory;
  const remapIndex = (index) => {
    if (!Number.isInteger(index) || index < 0 || isInternalGravityTrigger(oldInventory[index])) return -1;
    return index - oldInventory.slice(0, index).filter(isInternalGravityTrigger).length;
  };
  migrated.player.inventory = oldInventory.filter(item => !isInternalGravityTrigger(item));
  migrated.player._weaponIdx = remapIndex(migrated.player._weaponIdx);
  migrated.player._armorIdx = remapIndex(migrated.player._armorIdx);
  migrated.player._arrowIdx = remapIndex(migrated.player._arrowIdx);
  migrated.player._ringIdxs = (migrated.player._ringIdxs || []).map(remapIndex);
  migrated.dungeon = normalizeSavedFloor(migrated.dungeon, migrated.player.depth);
  migrated.floors = Object.fromEntries(
    Object.entries(migrated.floors || {}).map(([depth, dungeon]) => [
      depth,
      normalizeSavedFloor(dungeon, Number(depth)),
    ]),
  );
  normalizeProjectileTiles(migrated);
  return migrated;
}

/* ---------- public API ---------- */

export async function saveGameState(session, msgs, dungeonConfig, discoveries) {
  try {
    const data = {
      version: GAME_SAVE_VERSION,
      timestamp: Date.now(),
      player: serializePlayer(session.player),
      dungeon: withoutInternalGravityTriggers(session.dungeon),
      floors: Object.fromEntries(
        Object.entries(session.floors || {}).map(([depth, dungeon]) => [
          depth,
          withoutInternalGravityTriggers(dungeon),
        ]),
      ),
      ident: [...(session.ident || [])],       /* Set → Array */
      identifiedBigboxes: [...(session.identifiedBigboxes || [])], /* Set → Array */
      fakeNames: session.fakeNames,
      bbFakeNames: session.bbFakeNames,
      nicknames: session.nicknames || {},
      isDebugRun: session.isDebugRun,
      dungeonType: session.dungeonType,
      maxDepth: session.maxDepth,
      maxReachedFloor: session.maxReachedFloor ?? null,
      allBcKnown: session.allBcKnown,
      relicGuardianSpawnCount: session.relicGuardianSpawnCount || 0,
      floorTurns: session.floorTurns || 0,
      runActiveMs: session.runActiveMs || 0,
      penSpriteMap: session.penSpriteMap || {},
      potionSpriteMap: session.potionSpriteMap || {},
      msgs: (msgs || []).slice(-80),
      _flockStalkerActive: !!session._flockStalkerActive,
      _flockStalkerSnapshot: session._flockStalkerSnapshot || null,
      _abyssTomeAcquired: !!session._abyssTomeAcquired,
      _portalDrawCount: session._portalDrawCount || 0,
      dungeonConfig: dungeonConfig || null,
      discoveries: discoveries ? { ...discoveries, pendingBigboxes: getPendingBigboxes() } : null,
    };
    return await writeStoredGameSave(data);
  } catch (e) {
    console.warn('GameSave: save failed', e);
    return false;
  }
}

export async function loadGameState() {
  try {
    const stored = await readStoredGameSave(isValidSaveData, { migrateLegacy: true });
    const data = normalizeSaveData(stored);
    if (!data) return null;
    for (const dungeon of [data.dungeon, ...Object.values(data.floors || {})]) {
      for (const monster of dungeon.monsters || []) installMonsterHpHook(monster);
      for (const bb of dungeon.bigboxes || []) {
        if (bb && bb.id == null) bb.id = uid();
      }
    }
    const identifiedBigboxes = new Set(data.identifiedBigboxes || []);
    /* 変更前のセーブには共有識別状態がないため、既に revealed だった種類を引き継ぐ。 */
    if (!Object.prototype.hasOwnProperty.call(data, "identifiedBigboxes")) {
      for (const bb of [
        ...(data.dungeon?.bigboxes || []),
        ...Object.values(data.floors || {}).flatMap((floor) => floor.bigboxes || []),
      ]) {
        if (bb.revealed === true && bb.kind) identifiedBigboxes.add(bb.kind);
      }
    }
    return {
      player: deserializePlayer(data.player),
      dungeon: data.dungeon,
      floors: data.floors || {},
      ident: new Set(data.ident || []),         /* Array → Set */
      identifiedBigboxes,                         /* Array → Set */
      fakeNames: ensureFakeNames(data.fakeNames),
      bbFakeNames: data.bbFakeNames,
      nicknames: data.nicknames || {},
      isDebugRun: data.isDebugRun,
      dungeonType: data.dungeonType,
      maxDepth: data.maxDepth,
      maxReachedFloor: data.maxReachedFloor ?? null,
      allBcKnown: data.allBcKnown,
      relicGuardianSpawnCount: data.relicGuardianSpawnCount ?? null,
      floorTurns: data.floorTurns || 0,
      runActiveMs: data.runActiveMs || 0,
      penSpriteMap: data.penSpriteMap || {},
      potionSpriteMap: data.potionSpriteMap || {},
      msgs: data.msgs || [],
      _flockStalkerActive: !!data._flockStalkerActive,
      _flockStalkerSnapshot: data._flockStalkerSnapshot || null,
      _abyssTomeAcquired: !!data._abyssTomeAcquired,
      _portalDrawCount: data._portalDrawCount || 0,
      dungeonConfig: data.dungeonConfig || null,
      discoveries: normalizeDiscoveryData(data.discoveries),
    };
  } catch (e) {
    console.warn('GameSave: load failed', e);
    return null;
  }
}

export function clearGameSave() {
  return discardStoredGameSave();
}

export async function hasGameSave() {
  const stored = await readStoredGameSave(isValidSaveData);
  return isValidSaveData(stored);
}
