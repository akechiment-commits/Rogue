import {
  clearStatusEffectsOnHpZero,
  applyDamageParalysisStep,
  installMonsterHpHook,
  registerPendingDamageStatusEntity,
  clearPendingDamageStatusEntities,
  flushPendingDamageStatusMessages,
} from "./statusDuration.js";

import { monsterOccupiesCell } from "./monsterGeometry.js";

export const MW = 60,
  MH = 30;
/* 遠投は固定50マスで打ち切らず、少なくともマップ全幅を横断できる距離にする。 */
export const FARCAST_RANGE = Math.max(MW, MH);

export const T = { WALL: "#", FLOOR: ".", DOOR: "+", SD: ">", SU: "<", BWALL: "B", WATER: "~" };

/* 敵の攻撃中だけHPの根性判定を除外するための一時コンテキスト。 */
const _enemyDamagePlayers = new WeakSet();

export function withEnemyDamageContext(player, fn) {
  if (!player || typeof fn !== "function") return fn?.();
  _enemyDamagePlayers.add(player);
  try { return fn(); }
  finally { _enemyDamagePlayers.delete(player); }
}

export function isEnemyDamageContext(player) {
  return !!player && _enemyDamagePlayers.has(player);
}

/* Tile indices in spritesheet (8 cols x 4 rows, 16x16 each) */
export const TI = {
  WALL: 0,
  FLOOR: 1,
  SD: 2,
  SU: 3,
  CORR: 4,
  PLAYER: 5,
  SPRING: 31,
  POT: 32,
  PLAYER_DOWN: 33,
  PLAYER_UP: 34,
  PLAYER_LEFT: 35,
  PLAYER_RIGHT: 36,
  SHOPKEEPER: 37,
  ALTAR_PRIEST: 260,
  BIGBOX: 38,
  GACHA: 118,
  PLAYER_DOWN_LEFT: 62,
  PLAYER_DOWN_RIGHT: 63,
  PLAYER_UP_LEFT: 64,
  PLAYER_UP_RIGHT: 65,
  FOOD_COOKED: 66,
  SIGN: 110,
  BREAKABLE_WALL: 134,
  OUTER_WALL: 135,
  WATER: 136,
  PENTACLE: 74,
  BONES: 107,
  STATUE: 129,
  FIXED_PORTAL: 130,
  /* 202〜206 are reserved for additional monster sprites. */
  ALTAR: 207,
  DIMENSIONAL_VAULT: 208,
  STONE_PROJECTILE: 232,
  ICE_CHUNK: 233,
  ITEM_POTION: 4001,
  ITEM_BOTTLE: 4002,
  ITEM_PEN: 4003,
};

/**
 * シードから再現可能な 0 以上 1 未満の乱数関数を作る。
 * 乱数を受け取れるドメイン関数に渡して、生成・抽選のテストを固定できる。
 */
export function createSeededRng(seed) {
  let state = 2166136261;
  for (const char of String(seed)) {
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  }
  state = (state >>> 0) || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rng = (a, b, randomFn = Math.random) => Math.floor(randomFn() * (b - a + 1)) + a;

/**
 * 攻撃 vs 防御のダメージ計算（トルネコ3式）。
 * ダメージ = 攻撃 × (35/36)^防御。防御1点ごとに被ダメージが約2.8%ずつ減る指数軽減のみで、
 * 攻撃の大小によらず軽減率は一定。ブレは ±12.5% の比例乱数（×0.875〜×1.125）。最低1。
 */
export const DEF_SOFT_K = 80;
export const DEF_SOFT_MAX_RED = 0.40;

export function calcAtkDefDmg(atk, def, {
  defWeight = 1,
  softK = DEF_SOFT_K,
  maxRed = DEF_SOFT_MAX_RED,
  variance = true,
  rngFn = rng,
} = {}) {
  const ap = Math.max(1, Math.floor(Number(atk) || 0));
  const df = Math.max(0, Math.floor(Number(def) || 0));
  /* トルネコ3式: 防御1点ごとに被ダメージが ×35/36 になる指数軽減のみ。defWeight/softK/maxRed は旧式互換のため受けるが使わない。 */
  let base = Math.max(1, Math.floor(ap * Math.pow(35 / 36, df)));
  if (variance) base = Math.max(1, Math.floor(base * (0.875 + rngFn(0, 250) / 1000)));
  return base;
}

/** ドーピングコンソメの実効攻撃力・防御力倍率。攻防の計算箇所で共通利用する。 */
export function playerDopingMultiplier(player) {
  if ((player?.dopingTurns || 0) > 0) return 2;
  if ((player?.dopingAftereffectTurns || 0) > 0) return 0.5;
  return 1;
}

export function countEquippedRings(player, effect) {
  return (player?.rings || []).filter(ring => ring?.effect === effect).length;
}

/** プレイヤーの実効防御力。敵の通常攻撃・防御参照型範囲攻撃で共有する。 */
export function calcPlayerDefense(player) {
  const misoDef = (player?.misoDefTurns || 0) > 0 ? 8 : 0;
  const base = (player?.def || 0) + (player?.armor?.def || 0) + (player?.armor?.plus || 0)
    + (player?.rings || []).reduce((sum, ring) => (ring.effect === "defense_ring" || ring.effect === "niebelung_ring") ? sum + (ring.plus || 0) : sum, 0)
    + (hasAbility(player?.weapon, "def_bonus") ? 5 : 0) + misoDef;
  const slowTurtleMult = 2 ** countEquippedRings(player, "slow_ring");
  return Math.floor(base * slowTurtleMult
    * ((player?.defSoftenedTurns || 0) > 0 ? 0.5 : 1)
    * ((player?.defDebuffTurns || 0) > 0 ? 0.5 : 1)
    * playerDopingMultiplier(player));
}

/** 敵に付与されたドーピングの実効攻防値を更新する。元値は効果終了時に復元する。 */
export function applyMonsterDopingStats(monster, multiplier) {
  if (!monster) return;
  if (monster._dopingBaseAtk === undefined) monster._dopingBaseAtk = Number(monster.atk) || 0;
  if (monster._dopingBaseDef === undefined) monster._dopingBaseDef = Number(monster.def) || 0;
  monster.atk = Math.max(1, Math.floor(monster._dopingBaseAtk * multiplier));
  monster.def = Math.max(0, Math.floor(monster._dopingBaseDef * multiplier));
}

/** 敵のドーピング終了時に、付与前の攻防値へ戻す。 */
export function restoreMonsterDopingStats(monster) {
  if (!monster) return;
  if (monster._dopingBaseAtk !== undefined) monster.atk = monster._dopingBaseAtk;
  if (monster._dopingBaseDef !== undefined) monster.def = monster._dopingBaseDef;
  delete monster._dopingBaseAtk;
  delete monster._dopingBaseDef;
}

/** 薬・食料による恒久増減を基礎値へ記録し、現在のドーピング倍率を掛け直す。 */
export function adjustMonsterPermanentStat(monster, stat, delta) {
  const minimum = stat === "atk" ? 1 : 0;
  const baseKey = stat === "atk" ? "_dopingBaseAtk" : "_dopingBaseDef";
  if (monster[baseKey] !== undefined) {
    monster[baseKey] = Math.max(minimum, monster[baseKey] + delta);
    const multiplier = (monster.dopingTurns || 0) > 0 ? 2 : (monster.dopingAftereffectTurns || 0) > 0 ? 0.5 : 1;
    monster[stat] = Math.max(minimum, Math.floor(monster[baseKey] * multiplier));
  } else {
    monster[stat] = Math.max(minimum, (monster[stat] || 0) + delta);
  }
}

/** 風穴 5x5 内なら風向き、なければ null（dg.vents 依存・循環 import 回避のため utils に置く） */
export const WIND_AURA_DIRS = Object.freeze([
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
]);

/** シルフ系（windAura）の風域半径（チェビシェフ距離）。Lv1=1(3x3), Lv2=2(5x5), Lv3=3(7x7)。封印・死亡・擬態中は0 */
export function monsterWindAuraRadius(mon) {
  if (!mon) return 0;
  if ((mon.hp ?? 1) <= 0) return 0;
  if (mon.sealed || (mon.sealedTurns || 0) > 0) return 0;
  if (mon.subtype === "itemMimic" && mon.disguisedAsItem !== false) return 0;
  if (mon.subtype !== "windAura" && mon.baseKind !== "sylph") return 0;
  const lv = Math.max(1, Number(mon.monLevel) || 1);
  return lv >= 3 ? 3 : lv === 2 ? 2 : 1;
}

/** シルフ系にランダムな8方向の風向きを保証して返す */
export function ensureMonsterWindDir(mon, randomFn = Math.random) {
  if (!mon) return { dx: 0, dy: 1 };
  const dx = Math.sign(Number(mon.windDx) || 0);
  const dy = Math.sign(Number(mon.windDy) || 0);
  if (dx !== 0 || dy !== 0) {
    mon.windDx = dx;
    mon.windDy = dy;
    return { dx, dy };
  }
  const idx = Math.max(0, Math.min(WIND_AURA_DIRS.length - 1, Math.floor(randomFn() * WIND_AURA_DIRS.length)));
  const [ndx, ndy] = WIND_AURA_DIRS[idx];
  mon.windDx = ndx;
  mon.windDy = ndy;
  return { dx: ndx, dy: ndy };
}

/** 風穴 5x5 内またはシルフ系の風域内なら風向き、なければ null（dg.vents / dg.monsters 依存・循環 import 回避のため utils に置く） */
export function getWindAt(dg, x, y) {
  for (const v of dg?.vents || []) {
    if (Math.abs(x - v.x) <= 2 && Math.abs(y - v.y) <= 2) {
      return { dx: v.dx, dy: v.dy, vent: v };
    }
  }
  for (const m of dg?.monsters || []) {
    const r = monsterWindAuraRadius(m);
    if (r <= 0) continue;
    if (Math.abs(x - m.x) <= r && Math.abs(y - m.y) <= r) {
      const dir = ensureMonsterWindDir(m);
      return { dx: dir.dx, dy: dir.dy, monster: m, radius: r };
    }
  }
  return null;
}

/** 飛び道具の進行方向を風で上書き */
export function applyWindDir(dg, x, y, dx, dy) {
  const w = getWindAt(dg, x, y);
  if (!w) return { dx, dy, bent: false };
  if (w.dx === dx && w.dy === dy) return { dx, dy, bent: false };
  return { dx: w.dx, dy: w.dy, bent: true };
}

/**
 * 飛び道具を1マス進める。
 * wind:true のとき風穴で方向上書き（物理弾・ブレス・石）。
 * wind:false は魔法弾・杖（曲がらない）。
 * @returns {{ x: number, y: number, dx: number, dy: number, bent: boolean }}
 */
export function stepProjectile(dg, cx, cy, dx, dy, { wind = true } = {}) {
  let fdx = Math.sign(dx || 0), fdy = Math.sign(dy || 0);
  if (fdx === 0 && fdy === 0) fdy = 1;
  const origDx = fdx, origDy = fdy;
  if (wind) {
    let w = applyWindDir(dg, cx, cy, fdx, fdy);
    if (w.bent) { fdx = w.dx; fdy = w.dy; }
    /* 進入先が風域なら、入る瞬間に曲がる */
    let nx = cx + fdx, ny = cy + fdy;
    w = applyWindDir(dg, nx, ny, fdx, fdy);
    if (w.bent) {
      fdx = w.dx; fdy = w.dy;
      nx = cx + fdx; ny = cy + fdy;
    }
    return {
      x: nx, y: ny, dx: fdx, dy: fdy,
      bent: fdx !== origDx || fdy !== origDy,
    };
  }
  return { x: cx + fdx, y: cy + fdy, dx: fdx, dy: fdy, bent: false };
}

/**
 * 飛び道具の経路をトレース。
 * @returns {{ path: {x,y}[], hitSelf: boolean, bent: boolean, endX: number, endY: number, dx: number, dy: number }}
 * path[0] は発射点。
 */
export function traceProjectilePath(dg, sx, sy, dx, dy, maxRange, {
  stopAtWall = true,
  stopAtMon = true,
  stopAtPlayer = null, /* {x,y} を渡すと自分ヒット検出（発射点は無視） */
  stopAtContainers = false,
  passWall = false,
  wind = true,
} = {}) {
  const path = [{ x: sx, y: sy }];
  let fdx = Math.sign(dx || 0), fdy = Math.sign(dy || 0);
  if (fdx === 0 && fdy === 0) fdy = 1;
  let cx = sx, cy = sy, bent = false, hitSelf = false;
  for (let d = 1; d <= maxRange; d++) {
    const st = stepProjectile(dg, cx, cy, fdx, fdy, { wind });
    if (st.bent) bent = true;
    fdx = st.dx; fdy = st.dy;
    const tx = st.x, ty = st.y;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH) break;
    if (stopAtWall && !passWall && (dg.map[ty]?.[tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL)) break;
    path.push({ x: tx, y: ty });
    cx = tx; cy = ty;
    if (stopAtPlayer && (tx !== sx || ty !== sy) && tx === stopAtPlayer.x && ty === stopAtPlayer.y) {
      hitSelf = true;
      break;
    }
    if (stopAtMon && monsterAt(dg, tx, ty)) break;
    if (stopAtContainers) {
      if (dg.springs?.some(s => s.x === tx && s.y === ty)) break;
      if (dg.bigboxes?.some(b => b.x === tx && b.y === ty)) break;
    }
  }
  const end = path[path.length - 1];
  return { path, hitSelf, bent, endX: end.x, endY: end.y, dx: fdx, dy: fdy };
}

/** 折れ線 path 上の progress(0..1) におけるピクセル/マス座標 */
export function pointOnPath(path, t) {
  if (!path?.length) return { x: 0, y: 0 };
  if (path.length === 1) return { x: path[0].x, y: path[0].y };
  const segs = path.length - 1;
  const u = Math.max(0, Math.min(1, t)) * segs;
  const i = Math.min(segs - 1, Math.floor(u));
  const f = u - i;
  const a = path[i], b = path[i + 1];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}
export const pick = (arr, randomFn = Math.random) => arr[rng(0, arr.length - 1, randomFn)];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Fisher-Yates シャッフル（in-place）。配列自体を返す */
export function shuffle(arr, randomFn = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
/* アイテムモドキは、化けている間だけ「床アイテム」として存在する。
 * 通常の床アイテム処理から消された時は本体も消滅するが、杖の
 * 吹き飛ばし・引き寄せで一時的に床から外す場合だけ保持できる。 */
export const ITEM_MIMIC_ITEM_TYPE = "item_mimic";

/* 偽アイテムに使う、実際に床で見かけるアイテムのタイル群。
 * 画像だけを借りるため、正体を現すまでは元アイテムの効果や種別は持たせない。 */
const ITEM_MIMIC_DISGUISE_TILES = [
  16, 17, 18, 19, 20, 21, 22, 23, 24,
  32, 41, 42, 43, 60, 66,
  87, 88, 89, 90, 91, 92, 101, 102,
  184, 185, 186, 187, 188, 189, 190, 191, 192, 193,
];

const ITEM_MIMIC_FALLBACK_NAMES = Object.freeze({
  16: "回復薬", 17: "大回復薬", 18: "巻物", 19: "食料", 20: "短剣", 21: "革の鎧",
  22: "金貨", 23: "矢", 24: "杖", 32: "壺", 41: "魔法の筆", 42: "ペン", 43: "魔法書",
  60: "指輪", 66: "料理", 87: "アクアマリン", 88: "ルビー", 89: "サファイア",
  90: "エメラルド", 91: "トパーズ", 92: "アメジスト", 101: "ダイヤモンド", 102: "オパール",
  184: "ガーネット", 185: "ラピスラズリ", 186: "ターコイズ", 187: "ムーンストーン",
  188: "ブラックオニキス", 189: "アレキサンドライト", 190: "キーアイテム", 191: "キーアイテム",
  192: "キーアイテム", 193: "キーアイテム",
});

let _itemMimicDisguiseCatalog = [];

/** ゲーム側から、化け先名を選ぶためのアイテムカタログを登録する。 */
export function setItemMimicDisguiseCatalog(catalog) {
  _itemMimicDisguiseCatalog = Array.isArray(catalog)
    ? catalog
      .filter((item) => item?.name && Number.isFinite(Number(item.tile)))
      .map((item) => ({ name: String(item.name), tile: Number(item.tile) }))
    : [];
}

function pickItemMimicDisguise(preferredTile = null) {
  const parsedTile = preferredTile == null || preferredTile === "" ? null : Number(preferredTile);
  const tile = Number.isFinite(parsedTile) && ITEM_MIMIC_DISGUISE_TILES.includes(parsedTile)
    ? parsedTile
    : null;
  const catalog = _itemMimicDisguiseCatalog.filter((item) =>
    ITEM_MIMIC_DISGUISE_TILES.includes(item.tile) && (tile === null || item.tile === tile));
  if (catalog.length > 0) {
    return catalog[Math.floor(Math.random() * catalog.length)];
  }
  const fallbackTile = tile ?? ITEM_MIMIC_DISGUISE_TILES[
    Math.floor(Math.random() * ITEM_MIMIC_DISGUISE_TILES.length)
  ];
  return { tile: fallbackTile, name: ITEM_MIMIC_FALLBACK_NAMES[fallbackTile] || "アイテム" };
}

export function destroyItemMimicFloorItem(dg, item) {
  if (!dg || !item?.itemMimicId) return;
  const mimic = dg.monsters?.find(m => m.id === item.itemMimicId);
  if (mimic) {
    mimic._itemMimicDestroyed = true;
    mimic.disguisedAsItem = false;
    dg.monsters = dg.monsters.filter(m => m !== mimic);
  }
}

/** 化けているアイテムモドキの床アイテムを必ず生成・同期する。 */
export function ensureItemMimicFloorItems(dg) {
  if (!dg || !Array.isArray(dg.monsters)) return;
  for (const mon of dg.monsters) installMonsterHpHook(mon);
  if (!Array.isArray(dg.items)) return;
  const activeIds = new Set();
  for (const mimic of dg.monsters) {
    if (mimic.subtype !== "itemMimic" || mimic._itemMimicDestroyed || mimic.disguisedAsItem === false) continue;
    mimic.disguisedAsItem = true;
    const itemId = mimic.disguiseItemId || `item-mimic-${mimic.id}`;
    let item = dg.items.find(i => i.itemMimicId === mimic.id || i.id === itemId);
    const storedTiles = [item?.disguiseTile, item?.tile, mimic.disguiseTile];
    const preferredTile = storedTiles.find((candidate) =>
      candidate != null && ITEM_MIMIC_DISGUISE_TILES.includes(Number(candidate)));
    const disguise = pickItemMimicDisguise(preferredTile);
    if (!item) {
      const disguiseTile = preferredTile == null ? disguise.tile : Number(preferredTile);
      item = {
        id: itemId,
        name: "アイテムモドキ",
        type: ITEM_MIMIC_ITEM_TYPE,
        tile: disguiseTile,
        disguiseTile,
        disguiseName: preferredTile == null ? disguise.name : mimic.disguiseName || disguise.name,
        x: mimic.x,
        y: mimic.y,
        discovered: true,
        itemMimicId: mimic.id,
      };
      dg.items.unshift(item);
    } else {
      const storedItemTile = Number(item.disguiseTile ?? item.tile);
      if (!ITEM_MIMIC_DISGUISE_TILES.includes(storedItemTile)) {
        item.disguiseTile = disguise.tile;
        item.disguiseName = disguise.name;
      } else {
        if (!item.disguiseTile) item.disguiseTile = storedItemTile;
        if (!item.disguiseName) item.disguiseName = mimic.disguiseName || disguise.name;
      }
      item.itemMimicId = mimic.id;
      item.type = ITEM_MIMIC_ITEM_TYPE;
      item.name = "アイテムモドキ";
      item.tile = item.disguiseTile;
      /* 杖などで床アイテムが移動した場合はアイテム側を正とする。 */
      mimic.x = item.x;
      mimic.y = item.y;
    }
    mimic.disguiseTile = item.disguiseTile;
    mimic.disguiseName = item.disguiseName || disguise.name;
    mimic.disguiseItemId = item.id;
    activeIds.add(item.id);
  }
  /* 正体を現した／破壊された後に残った偽アイテムは掃除する。 */
  dg.items = dg.items.filter(i => !i.itemMimicId || activeIds.has(i.id));
}

export function revealDisguisedItemMimic(dg, mon, ml = null) {
  if (dg) ensureItemMimicFloorItems(dg);
  if (!mon || (!mon.disguisedAsItem && !(mon.subtype === "itemMimic" && mon.disguisedAsItem !== false))) return false;
  mon.disguisedAsItem = false;
  delete mon.disguiseItemId;
  mon.aware = true;
  if (dg) ensureItemMimicFloorItems(dg);
  if (ml) ml.push(`${mon.name}が正体を現した！`);
  return true;
}

export const removeFloorItem = (dg, item, { preserveItemMimic = false } = {}) => {
  dg.items = dg.items.filter(i => i !== item);
  if (item?.itemMimicId && !preserveItemMimic) destroyItemMimicFloorItem(dg, item);
};
/* 次元宝物庫の残りターン表示は、アイテムを一度拾った時点で終了する。 */
export function clearDimensionalVaultItemCounter(item) {
  if (!item) return item;
  delete item.vaultTurnsLeft;
  delete item.dimensionalVaultId;
  return item;
}
export const monsterAt = (dg, x, y, exclude = null, excludedTargets = null) => {
  ensureItemMimicFloorItems(dg);
  return dg.monsters.find(m => m !== exclude && !m.disguisedAsItem && monsterOccupiesCell(m, x, y) && !excludedTargets?.has(m));
};
export const itemAt = (dg, x, y, excludedTargets = null) => {
  ensureItemMimicFloorItems(dg);
  return dg.items.find(i => i.x === x && i.y === y && !excludedTargets?.has(i));
};
export const removeMonster = (dg, mon) => {
  dg.monsters = dg.monsters.filter(m => m !== mon);
  ensureItemMimicFloorItems(dg);
};

/**
 * ランダムテレポート先を返す。
 * 現在いる部屋以外のフロアタイルを優先する。
 * 部屋が1つしかない（または廊下にいる）場合はチェビシェフ距離8以上を優先。
 * @param {object} dg - ダンジョン (dg.map, dg.rooms)
 * @param {number} cx - 現在x
 * @param {number} cy - 現在y
 * @param {function} [filter] - 追加フィルタ (x, y) => bool
 * @returns {{x, y}|null}
 */
export function randomTeleportDest(dg, cx, cy, filter = null) {
  const rooms = dg.rooms || [];
  const curRoom = rooms.find(r => cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h);
  const inCur = (x, y) => curRoom
    ? (x >= curRoom.x && x < curRoom.x + curRoom.w && y >= curRoom.y && y < curRoom.y + curRoom.h)
    : false;
  const ok = (x, y) => dg.map[y]?.[x] === T.FLOOR && (!filter || filter(x, y));

  // 別の部屋・廊下へ優先テレポート
  const others = [];
  for (let fy = 0; fy < MH; fy++)
    for (let fx = 0; fx < MW; fx++)
      if (ok(fx, fy) && !inCur(fx, fy)) others.push({ x: fx, y: fy });
  if (others.length > 0) return pick(others);

  // 部屋が1つ → チェビシェフ距離8以上を優先
  const far = [];
  for (let fy = 0; fy < MH; fy++)
    for (let fx = 0; fx < MW; fx++)
      if (ok(fx, fy) && Math.max(Math.abs(fx - cx), Math.abs(fy - cy)) >= 8) far.push({ x: fx, y: fy });
  if (far.length > 0) return pick(far);

  // 最終フォールバック
  const any = [];
  for (let fy = 0; fy < MH; fy++)
    for (let fx = 0; fx < MW; fx++)
      if (ok(fx, fy)) any.push({ x: fx, y: fy });
  return any.length > 0 ? pick(any) : null;
}

export function isPlayerTeleportCellUnoccupied(dungeon, x, y) {
  if (dungeon.monsters?.some(monster => !monster.disguisedAsItem && (monster.hp ?? 1) > 0 && monsterOccupiesCell(monster, x, y))) return false;
  if (dungeon.statues?.some(statue => statue.x === x && statue.y === y)) return false;
  if (dungeon.dimensionalVaults?.some(vault => vault.x === x && vault.y === y)) return false;
  if (dungeon.pentacles?.some(pc => pc.kind === "sanctuary" && pc.cursed && pc.x === x && pc.y === y)) return false;
  return true;
}

export function randomPlayerTeleportDest(dungeon, x, y) {
  return randomTeleportDest(dungeon, x, y, (tx, ty) =>
    (tx !== x || ty !== y) && isPlayerTeleportCellUnoccupied(dungeon, tx, ty));
}

export function playerFloorTeleportDest(dungeon) {
  const destination = randomPlayerTeleportDest(dungeon, -999, -999);
  if (destination) return destination;
  const stairs = dungeon.stairUp || dungeon.stairDown;
  return stairs && isPlayerTeleportCellUnoccupied(dungeon, stairs.x, stairs.y) ? stairs : null;
}

function isPitfallSafeFloorCell(dungeon, x, y) {
  if (dungeon.map?.[y]?.[x] !== T.FLOOR || !isPlayerTeleportCellUnoccupied(dungeon, x, y)) return false;
  if (dungeon.traps?.some(t => t.x === x && t.y === y)) return false;
  if (dungeon.bigboxes?.some(b => b.x === x && b.y === y)) return false;
  if (dungeon.altars?.some(a => a.x === x && a.y === y)) return false;
  if (dungeon.gachaMachines?.some(g => g.x === x && g.y === y)) return false;
  if (dungeon.springs?.some(s => s.x === x && s.y === y)) return false;
  if (dungeon.pendingBombs?.some(b => b.x === x && b.y === y)) return false;
  return true;
}

export function pickPitfallLandingCell(dungeon) {
  const safeRoomCells = [];
  const roomCells = [];
  const seen = new Set();
  for (const room of (dungeon.rooms || [])) {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        const key = `${x},${y}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (dungeon.map?.[y]?.[x] === T.FLOOR && isPlayerTeleportCellUnoccupied(dungeon, x, y)) {
          roomCells.push({ x, y });
          if (isPitfallSafeFloorCell(dungeon, x, y)) safeRoomCells.push({ x, y });
        }
      }
    }
  }
  if (safeRoomCells.length > 0) return pick(safeRoomCells);
  if (roomCells.length > 0) return pick(roomCells);
  return playerFloorTeleportDest(dungeon) || dungeon.stairUp || dungeon.stairDown || null;
}

export function resolveBlessedTeleportSelection(dungeon, player, messages, x, y) {
  const tile = dungeon.map[y]?.[x];
  const directed = tile != null && tile !== T.WALL && tile !== T.BWALL &&
    isPlayerTeleportCellUnoccupied(dungeon, x, y);
  const destination = directed ? { x, y } : randomPlayerTeleportDest(dungeon, player.x, player.y);
  if (!destination) {
    messages.push("テレポート先がなかった！【祝】");
    return false;
  }
  player.x = destination.x;
  player.y = destination.y;
  if ((player.immobileTurns || 0) > 0) {
    player.immobileTurns = 0;
    messages.push("テレポートして移動封じが解けた！");
  }
  if (directed) messages.push("テレポートした！（目的地指定）【祝】");
  else if (x != null) messages.push("指定先に入れず、ランダムにテレポートした。");
  else messages.push("テレポートした！");
  return true;
}

let _u = 0;
export const uid = () => `u${++_u}_${Date.now()}`;

/* Drop/search offsets: centre first, then expanding ring */
export const DRO = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
  [-2, -1],
  [-2, 1],
  [2, -1],
  [2, 1],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
  [-2, -2],
  [2, -2],
  [-2, 2],
  [2, 2],
];

const _WH_ORDER = ["weapon","armor","ring","arrow","potion","scroll","food","wand","marker","pen","pot","bottle","gold"];
export function sortWarehouseItems(items) {
  return [...items].sort((a, b) => {
    const aMimic = !!a?._hitokuibako;
    const bMimic = !!b?._hitokuibako;
    const ca = aMimic ? _WH_ORDER.length + 1 : (() => { const oa = _WH_ORDER.indexOf(a.type); return oa >= 0 ? oa : _WH_ORDER.length; })();
    const cb = bMimic ? _WH_ORDER.length + 1 : (() => { const ob = _WH_ORDER.indexOf(b.type); return ob >= 0 ? ob : _WH_ORDER.length; })();
    if (ca !== cb) return ca - cb;
    const na = aMimic ? (a._hitokuibako.name || "ひとくいばこ") : (a.name || "");
    const nb = bMimic ? (b._hitokuibako.name || "ひとくいばこ") : (b.name || "");
    return na.localeCompare(nb, "ja");
  });
}

/* ショップ配列の正規化: shops || [shop] || [] */
export const getShops = (dg) => dg.shops || (dg.shop ? [dg.shop] : []);

/* アビリティ判定: ability(単体) or abilities(配列) のどちらかにあるか */
export const hasAbility = (item, id) => item?.ability === id || !!item?.abilities?.includes(id);

/* 1マス通路判定：上下左右の床隣接数が2以下 */
export const isNarrowPassage = (map, x, y) => {
  let n = 0;
  for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    const t = map[y+dy]?.[x+dx]; if (t === T.FLOOR || t === T.SU || t === T.SD) n++;
  }
  return n <= 2;
};

/* 魔封じの魔方陣アクティブ判定（循環インポート回避のためutils.js内インライン実装） */
function _isMagicSealActive(dg, x, y) {
  if (!dg.pentacles?.length || !dg.rooms) return false;
  if (dg.pentacles.some(pc => pc.kind === "magic_seal" && pc.blessed && !pc.cursed)) return true;
  const room = dg.rooms.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  if (!room) return false;
  return dg.pentacles.some(pc => pc.kind === "magic_seal" && !pc.cursed &&
    pc.x >= room.x && pc.x < room.x + room.w && pc.y >= room.y && pc.y < room.y + room.h);
}

/* 脆弱の魔方陣チェック: 指定座標が属する部屋内に vulnerability pentacle があるか */
export function findVulnPentacle(dg, x, y) {
  if (_isMagicSealActive(dg, x, y)) return null;
  const room = [...(dg.rooms || []), ...(dg.hiddenRooms || [])].find(
    r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
  );
  if (!room) return null;
  return dg.pentacles?.find(pc => pc.kind === "vulnerability" &&
    pc.x >= room.x && pc.x < room.x + room.w && pc.y >= room.y && pc.y < room.y + room.h) || null;
}

/* 部屋に座標が含まれるか（インライン版）。posRoom 既知の場合にpc座標が同部屋か判定 */
const _inRoom = (room, x, y) => x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;

/* 重力の魔方陣チェック（通常/祝福）: 座標が非呪い重力ペンタクルの影響下か */
export function hasGravityPentacle(dg, x, y) {
  if (!dg.pentacles?.length) return false;
  if (_isMagicSealActive(dg, x, y)) return false;
  /* 1パス目：フロア全体祝福を早期判定。通常があれば後で部屋判定 */
  let _hasNormal = false;
  for (const pc of dg.pentacles) {
    if (pc.kind !== "gravity" || pc.cursed) continue;
    if (pc.blessed) return true;
    _hasNormal = true;
  }
  if (!_hasNormal) return false;
  /* 2パス目：通常ペンタクルの同部屋判定（posRoomを1度だけ計算） */
  const allRooms = [...(dg.rooms || []), ...(dg.hiddenRooms || [])];
  const posRoom = allRooms.find(r => _inRoom(r, x, y));
  if (!posRoom) return false;
  for (const pc of dg.pentacles) {
    if (pc.kind !== "gravity" || pc.cursed || pc.blessed) continue;
    if (_inRoom(posRoom, pc.x, pc.y)) return true;
  }
  return false;
}

/* 呪われた重力の魔方陣チェック: 座標が呪い重力ペンタクルの影響下か */
export function hasCursedGravityPentacle(dg, x, y) {
  if (!dg.pentacles?.length) return false;
  if (_isMagicSealActive(dg, x, y)) return false;
  /* 呪い重力は同部屋判定のみ。posRoomを1度だけ計算 */
  let _hasCursed = false;
  for (const pc of dg.pentacles) {
    if (pc.kind === "gravity" && pc.cursed) { _hasCursed = true; break; }
  }
  if (!_hasCursed) return false;
  const allRooms = [...(dg.rooms || []), ...(dg.hiddenRooms || [])];
  const posRoom = allRooms.find(r => _inRoom(r, x, y));
  if (!posRoom) return false;
  for (const pc of dg.pentacles) {
    if (pc.kind !== "gravity" || !pc.cursed) continue;
    if (_inRoom(posRoom, pc.x, pc.y)) return true;
  }
  return false;
}

/* みかわしの魔方陣チェック: ターゲット座標(x,y)に対するdodgeペンタクル効果。
 * 祝福: フロア全体でdodge、呪い: フロア全体でsure-hit、通常: 同部屋でdodge
 * 戻り値: "dodge" | "sure" | null */
export function getDodgePentacleMode(dg, x, y) {
  if (!dg.pentacles?.length) return null;
  if (_isMagicSealActive(dg, x, y)) return null;
  /* 1パス目：フロア全体祝福/呪い早期判定。通常があれば後で部屋判定 */
  let _hasNormal = false;
  for (const pc of dg.pentacles) {
    if (pc.kind !== "dodge") continue;
    if (pc.blessed) return "dodge";
    if (pc.cursed) return "sure";
    _hasNormal = true;
  }
  if (!_hasNormal) return null;
  const allRooms = [...(dg.rooms || []), ...(dg.hiddenRooms || [])];
  const posRoom = allRooms.find(r => _inRoom(r, x, y));
  if (!posRoom) return null;
  for (const pc of dg.pentacles) {
    if (pc.kind !== "dodge" || pc.blessed || pc.cursed) continue;
    if (_inRoom(posRoom, pc.x, pc.y)) return "dodge";
  }
  return null;
}

/* 通常の回避判定を行えない状態。みかわしの魔方陣などの絶対回避は別途優先する。 */
export function isEvasionDisabledByStatus(target) {
  return (target?.immobileTurns || 0) > 0 ||
    (target?.slowTurns || 0) > 0 ||
    !!target?.paralyzed ||
    (target?.paralyzeTurns || 0) > 0 ||
    (target?.sleepTurns || 0) > 0 ||
    (target?.frozenTurns || 0) > 0;
}

/**
 * 敵の回避判定。必中フラグが真、または対象が回避不能な状態異常（眠り・金縛り・凍結・移動封じ・鈍足）のときは回避不可。
 * Absolute Virtue は絶対回避中、必中でない攻撃をすべて回避する。
 * ミレウ（boss_mireu）は必中でない攻撃を50%で回避する。
 * それ以外の通常モンスターは baseMissRate（近接5%、飛び道具10%など）で判定。
 */
export function checkMonsterEvasion(target, { sureHit = false, baseMissRate = 0.05, random = Math.random } = {}) {
  if (!target) return false;
  if (sureHit) return false;
  if (isEvasionDisabledByStatus(target)) return false;
  if (!target.sealed && (target.absoluteEvasionTurns || 0) > 0) return true;
  const missChance = target.baseKind === "boss_mireu" && !target.sealed ? 0.50 : baseMissRate;
  return random() < missChance;
}

/**
 * モンスターの物理攻撃に対するプレイヤーの回避判定。
 * 見切りの盾（25%）、オリーブオイル（15%）、基礎ミス率（10%）を判定する。
 * 対象が回避不能な状態異常（睡眠・金縛り・凍結・移動封じ・鈍足）のときは回避不可。
 * @param {Object} attacker 攻撃モンスター
 * @param {Object} player プレイヤー
 * @param {string[]} messages メッセージ配列
 * @param {Object} [opts] オプション（attackName, onMiss, random）
 * @returns {boolean} 回避・ミスした場合は true、命中した場合は false
 */
export function playerArmorDodgeChance(armor) {
  return (hasAbility(armor, "dodge") ? 0.125 : 0) + (hasAbility(armor, "divine_shield") ? 0.125 : 0);
}

export function rollArmorDodge(player, random = Math.random) {
  const chance = playerArmorDodgeChance(player?.armor);
  return chance > 0 && random() < chance;
}

export function playerThornRatio(armor) {
  const hasThorn = hasAbility(armor, "thorn");
  const hasDivine = hasAbility(armor, "divine_shield");
  if (hasThorn && hasDivine) return 0.5;
  if (hasThorn || hasDivine) return 1 / 3;
  return 0;
}

export function playerAntiStealChance(armor) {
  return Math.min(1, (hasAbility(armor, "anti_steal") ? 0.5 : 0) + (hasAbility(armor, "divine_shield") ? 0.5 : 0));
}

export function rollAntiSteal(player, random = Math.random) {
  const chance = playerAntiStealChance(player?.armor);
  return chance > 0 && random() < chance;
}

export function checkPlayerPhysicalAttackEvasion(attacker, player, messages, { attackName = "攻撃", onMiss = null, random = Math.random } = {}) {
  if (!player) return false;
  if (isEvasionDisabledByStatus(player)) return false;

  const attackerName = attacker?.name || "敵";

  // 1. 見切りの盾 / 神盾の鎧: 単体12.5%、併用25% 完全回避
  if (rollArmorDodge(player, random)) {
    messages?.push(`${attackerName}の${attackName}をひらりとかわした！`);
    onMiss?.(attacker);
    return true;
  }

  // 2. オリーブオイル (oliveEvasionTurns): 15% 完全回避
  if ((player.oliveEvasionTurns || 0) > 0 && random() < 0.15) {
    messages?.push(`オリーブオイルの力で${attackerName}の${attackName}をするりとかわした！`);
    onMiss?.(attacker);
    return true;
  }

  // 3. 通常ミス率: 10% (random >= 0.90)
  if (random() >= 0.90) {
    messages?.push(`${attackerName}の${attackName}は外れた！`);
    onMiss?.(attacker);
    return true;
  }

  return false;
}

export function corridorRange(depth) {
  return depth >= 2 ? 2 : 6;
}

/**
 * この冒険で既に訪れた階層一覧（昇順）。
 * 現在階 + floors キャッシュに残っている階。
 * @param {{ floors?: Record<string|number, unknown>, player?: { depth?: number } }|null} session
 * @param {number} [currentDepth] 省略時は session.player.depth
 */
export function getVisitedFloors(session, currentDepth) {
  const set = new Set();
  const d = currentDepth ?? session?.player?.depth;
  if (d != null && Number(d) > 0) set.add(Number(d));
  for (const [k, floor] of Object.entries(session?.floors || {})) {
    if (floor?._preGenerated) continue;
    const n = Number(k);
    if (Number.isFinite(n) && n > 0) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * この冒険で到達した最深階（1-based）。
 * session.maxReachedFloor があれば visited と併用し、maxFloors でクランプする。
 * 注意: session.maxDepth は総階層数であり、到達深度ではない。
 */
export function getMaxReachedFloor(session, { maxFloors } = {}) {
  const visited = getVisitedFloors(session);
  let maxR = visited.length ? Math.max(...visited) : 0;
  const persisted = Number(session?.maxReachedFloor);
  if (Number.isFinite(persisted) && persisted > 0) maxR = Math.max(maxR, persisted);
  if (!(maxR > 0)) maxR = 1;
  if (maxFloors != null && Number.isFinite(Number(maxFloors))) {
    maxR = Math.min(maxR, Math.max(1, Number(maxFloors)));
  }
  return maxR;
}

/**
 * 上級/超上級の再訪時、自然発生・変化・召喚などのプール選択用フロア（1-based）。
 * beginner/intermediate は常に currentFloor。
 */
export function pickSpawnPoolFloor({ dungeonType, currentFloor, maxReachedFloor, maxFloors }) {
  if (dungeonType !== "advanced" && dungeonType !== "legend") return currentFloor;
  const hiRaw = maxReachedFloor;
  const hi = Math.min(
    Number.isFinite(Number(hiRaw)) ? Number(hiRaw) : currentFloor,
    Number.isFinite(Number(maxFloors)) ? Number(maxFloors) : (Number.isFinite(Number(hiRaw)) ? Number(hiRaw) : currentFloor),
  );
  const lo = Math.max(1, Math.min(currentFloor, hi));
  if (hi <= lo) return lo;
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

/** dg に載せた maxReachedFloor/maxFloors から実行時プール階を決める（session 無しの杖/罠用）。 */
export function resolveRuntimeSpawnPoolFloor(dg, currentFloor) {
  const dungeonType = dg?.dungeonType ?? null;
  const maxFloorsRaw = dg?.maxFloors ?? dg?.spawnFloor ?? null;
  const maxFloors = maxFloorsRaw != null ? Number(maxFloorsRaw) : null;
  /* 宝部屋など maxFloors 超の depth では、最下層の敵プールを基準にする */
  let floor = Number(currentFloor);
  if (dg?.isTreasureRoom && dg?.spawnFloor != null) floor = Number(dg.spawnFloor);
  else if (maxFloors != null && Number.isFinite(maxFloors) && floor > maxFloors) floor = maxFloors;
  const maxReachedFloor = dg?.maxReachedFloor ?? floor;
  return pickSpawnPoolFloor({
    dungeonType,
    currentFloor: floor,
    maxReachedFloor,
    maxFloors: maxFloors != null ? maxFloors : maxReachedFloor,
  });
}

/** session の到達階を更新し、現在ダンジョンへメタを同期する。 */
export function syncSpawnFloorMeta(session, dg = session?.dungeon) {
  if (!session) return null;
  const maxFloors = session.maxDepth ?? null;
  const maxReached = getMaxReachedFloor(session, {
    maxFloors: maxFloors != null ? maxFloors : undefined,
  });
  session.maxReachedFloor = Math.max(
    Number(session.maxReachedFloor) || 0,
    maxReached,
    Number(session.player?.depth) || 0,
  );
  if (dg) {
    dg.maxReachedFloor = session.maxReachedFloor;
    if (maxFloors != null) dg.maxFloors = maxFloors;
  }
  return session.maxReachedFloor;
}

/**
 * @param {number} rad 廊下レイキャスト半径（マス単位。斜めも同じ2マス扱い）
 * @param {{ roomVision?: boolean }} [opts] roomVision 未指定時は rad>1 で部屋全体表示
 */
export function computeFOV(map, px, py, rad, vis, exp, rooms = [], opts = {}) {
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) vis[y][x] = false;

  // 部屋内なら同じ部屋全体（+ 隣接壁）を表示（暗闇の薬など roomVision=false のとき無効）
  // 暗闇の指輪は廊下半径のみ減らし、部屋視界は維持する
  const roomVision = opts.roomVision !== undefined ? opts.roomVision : rad > 1;
  if (roomVision) {
    const playerRoom = rooms.find(r => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
    if (playerRoom) {
      for (let ry = playerRoom.y - 1; ry <= playerRoom.y + playerRoom.h; ry++) {
        for (let rx = playerRoom.x - 1; rx <= playerRoom.x + playerRoom.w; rx++) {
          if (rx >= 0 && rx < MW && ry >= 0 && ry < MH) {
            vis[ry][rx] = true;
            exp[ry][rx] = true;
          }
        }
      }
    }
  }

  // 通路視界（レイキャスト）。
  // rad はゲーム上のマス距離。セルの中心から角へ届くぶんだけ余白を足し、
  // 斜め2マス先は含めつつ、軸方向の3マス先までは含めない。
  const rayLength = Math.max(0, rad) + 0.49;
  const rayStep = 0.25;
  for (let a = 0; a < 360; a++) {
    const r = (a * Math.PI) / 180,
      ddx = Math.cos(r),
      ddy = Math.sin(r);
    /* レイの進行度をチェビシェフ距離にそろえる（斜めでも1マス分）。 */
    const rayScale = 1 / Math.max(Math.abs(ddx), Math.abs(ddy));
    let x = px + 0.5,
      y = py + 0.5;
    for (let d = 0; d <= rayLength; d += rayStep) {
      const ix = Math.floor(x),
        iy = Math.floor(y);
      if (ix < 0 || ix >= MW || iy < 0 || iy >= MH) break;
      vis[iy][ix] = true;
      exp[iy][ix] = true;
      if ((map[iy][ix] === T.WALL || map[iy][ix] === T.BWALL) && !(ix === px && iy === py)) break;
      x += ddx * rayScale * rayStep;
      y += ddy * rayScale * rayStep;
    }
  }
}

/* FOV再計算 + アイテム発見マーキングを一括実行するラッパー */
export function refreshFOV(dg, p) {
  const torchBonus = (p.visionBonus || 0);
  const darknessTurns = (p.darknessTurns || 0) > 0;
  const darkRingPen = (p.rings || []).filter(r => r && r.effect === "darkness_ring").length;
  const base = darknessTurns ? 1 : corridorRange(p.depth);
  /* 暗闇の指輪は廊下視界のみ-1（部屋全体表示は維持）。下限1 */
  const corridorRad = Math.max(1, base + torchBonus - darkRingPen);
  const roomVision = !darknessTurns && (base + torchBonus) > 1;
  computeFOV(dg.map, p.x, p.y, corridorRad, dg.visible, dg.explored, [...(dg.rooms || []), ...(dg.hiddenRooms || [])], { roomVision });
  for (const it of dg.items) { if (dg.visible[it.y]?.[it.x]) it.discovered = true; }
}

/* ===== バリア判定：非近接攻撃を一定回数無効化する ===== */
/* 近接以外の攻撃（杖・矢・爆発・状態異常など）が命中した時に呼ぶ。
   バリアがあれば1回分消費してtrueを返す（呼び出し側はダメージをスキップ）。
   barrier は数値（残り回数）。0 またはfalsy なら無効。 */
export function consumeBarrier(m, ml) {
  if (Array.isArray(ml)) installPlayerHpMessageHook(ml);
  /* 封印中はバリア特性も無効 */
  if (!m.barrier || m.sealed) return false;
  m.barrier -= 1;
  const barrierLabel = m.name ? `${m.name}のバリア` : "バリア";
  if (m.barrier > 0) {
    ml.push(`${barrierLabel}が攻撃を弾いた！残り${m.barrier}回！`);
  } else {
    ml.push(`${barrierLabel}が攻撃を弾いた！バリアが砕けた！`);
  }
  return true;
}

/* ===== 水晶スライム：物理攻撃ダメージを1に丸める ===== */
/* fixedDamageOnlyを持つモンスターへの物理攻撃に適用する。
   近接・矢・投擲など物理扱いにはisPhysical=trueを渡す。
   杖・魔法・爆発はisPhysical=false（デフォルト）でスキップ。 */
export function clampDmgFixed(m, damage, isPhysical = false) {
  /* 封印中は固定ダメ特性を無効化 */
  if (m.fixedDamageOnly && !m.sealed && isPhysical) return Math.min(damage, 1);
  return damage;
}

/**
 * 最終被ダメ軽減（防具 ability: dmg_reduce）。
 * HP代入フックがHP確定前に1回だけ適用する。
 */
export function reduceFinalPlayerDamage(p, dmg) {
  if (!p || !Number.isFinite(dmg) || dmg <= 0) return dmg;
  let finalDmg = dmg;
  if (hasAbility(p?.weapon, "muramasa")) {
    finalDmg = Math.max(1, Math.floor(finalDmg * 1.5));
  }
  if (hasAbility(p?.armor, "dmg_reduce")) {
    finalDmg = Math.max(1, Math.floor(finalDmg * 0.9));
  }
  return finalDmg;
}

/**
 * プレイヤーに対するHP効果の表示ラベルを返す。
 * 実際のHP変化と同じく、逆転状態ではダメージと回復を入れ替える。
 * amount は表示したい効果量（ダメージ軽減など適用後）を渡す。
 */
export function playerHpEffectLabel(p, amount, intent = "damage") {
  const reversed = (p?.reverseTurns || 0) > 0;
  const isDamage = reversed ? intent !== "damage" : intent === "damage";
  return `${amount}${isDamage ? "ダメージ" : "回復"}`;
}

function setPendingPlayerHpEffectMessage(player, effect) {
  if (Object.prototype.hasOwnProperty.call(player, "_lastHpEffectForMessage")) {
    player._lastHpEffectForMessage = effect;
  } else {
    Object.defineProperty(player, "_lastHpEffectForMessage", {
      configurable: true,
      enumerable: false,
      writable: true,
      value: effect,
    });
  }
}

function rewritePlayerHpMessage(message, p, effect) {
  if (!effect) return message;
  const text = typeof message === "string" ? message : message?.text;
  if (typeof text !== "string") return message;
  if (effect.nullified) {
    let next = text
      .replace(/\d+\/\d+ダメージ/, "ダメージを無効化")
      .replace(/\d+ダメージ/, "ダメージを無効化")
      .replace(/HPが1になった/g, "HPの減少を防いだ")
      .replace(/即死した/g, "即死を防いだ");
    next += `${next ? " " : ""}スリヴァーザの力で被ダメージを無効化した！`;
    return typeof message === "string" ? next : { ...message, text: next };
  }
  if ((p?.reverseTurns || 0) <= 0) return message;
  const amount = String(effect.amount);
  let next = text;
  if (effect.intent === "damage") {
    const mutual = `お互いに${amount}ダメージ`;
    if (next.includes(mutual)) {
      next = next.replace(mutual, `自分は${amount}回復、相手は${amount}ダメージ`);
    } else {
      next = next.replaceAll(`${amount}ダメージを受けた`, `${amount}回復した`);
      next = next.replaceAll(`${amount}ダメージ！`, `${amount}回復！`);
      next = next.replaceAll(`${amount}ダメージ`, `${amount}回復`);
      next = next.replaceAll(`${amount}HP吸収`, `${amount}回復`);
      next = next.replaceAll(`HP-${amount}`, `HPが${amount}回復`);
    }
  } else {
    next = next.replaceAll(`${amount}回復した`, `${amount}ダメージを受けた`);
    next = next.replaceAll(`${amount}回復！`, `${amount}ダメージ！`);
    next = next.replaceAll(`${amount}回復`, `${amount}ダメージ`);
    next = next.replaceAll(`HP+${amount}`, `HPが${amount}ダメージ`);
  }
  if (next === text) return message;
  return typeof message === "string" ? next : { ...message, text: next };
}

function isNullifiedPlayerDamageMessage(message, effect) {
  const text = typeof message === "string" ? message : message?.text;
  if (typeof text !== "string") return false;
  return text.includes(`${effect.amount}ダメージ`) || /HPが1になった|即死した|HP.{0,6}(?:減った|減少)/.test(text);
}

/**
 * プレイヤーHPの直後に追加されるログを、逆転状態の実際の効果に合わせる。
 * ゲーム側の各HP処理を個別に書き換えなくても、既存のログ形式を保ったまま補正できる。
 */
export function installPlayerHpMessageHook(messages, p = null) {
  if (!Array.isArray(messages)) return messages;
  if (p) {
    Object.defineProperty(messages, "_hookPlayer", {
      value: p,
      writable: true,
      configurable: true,
      enumerable: false,
    });
  }
  if (messages._playerHpMessageHook) return messages;
  const rawPush = messages.push.bind(messages);
  Object.defineProperty(messages, "_playerHpMessageHook", { value: true, enumerable: false });
  Object.defineProperty(messages, "push", {
    configurable: true,
    enumerable: false,
    writable: true,
    value: (...items) => {
      const player = messages._hookPlayer;
      const effect = player?._lastHpEffectForMessage;
      if (player) delete player._lastHpEffectForMessage;
      const guts = player?._lastHpGutsTriggered;
      if (player) delete player._lastHpGutsTriggered;
      let nullificationMessageHandled = false;
      const nextItems = effect
        ? items.map((message) => {
            if (effect.nullified) {
              if (nullificationMessageHandled || !isNullifiedPlayerDamageMessage(message, effect)) return message;
              nullificationMessageHandled = true;
            }
            return rewritePlayerHpMessage(message, player, effect);
          })
        : [...items];
      if (effect?.nullified && !nullificationMessageHandled) {
        nextItems.push("スリヴァーザの力で被ダメージを無効化した！");
      }
      if (guts) {
        nextItems.push("しかし根性でHP1で踏みとどまった！");
      }
      const res = rawPush(...nextItems);
      flushPendingDamageStatusMessages(messages, rawPush);
      return res;
    },
  });
  return messages;
}

export function flushPlayerGutsMessage(messages, p) {
  if (!p?._lastHpGutsTriggered || !Array.isArray(messages)) return;
  delete p._lastHpGutsTriggered;
  messages.push("しかし根性でHP1で踏みとどまった！");
}

const playerCapacityHpSetters = new WeakMap();
const playerFixedHpEffects = new WeakSet();

/* 即死・HP1固定・体力交換は通常ダメージではない。逆転は従来どおり適用する。 */
export function setPlayerHpForFixedEffect(p, hp) {
  const nested = playerFixedHpEffects.has(p);
  playerFixedHpEffects.add(p);
  try { p.hp = hp; }
  finally { if (!nested) playerFixedHpEffects.delete(p); }
}

/* 最大HP補正に伴う現HPの調整は、回復・被ダメージの効果として扱わない。 */
export function setPlayerHpForCapacityChange(p, hp) {
  const setter = playerCapacityHpSetters.get(p);
  if (setter) setter(hp);
  else p.hp = hp;
}

/**
 * プレイヤーの hp 代入をフックし、
 * - reverseTurns 中は増減を反転する（ダメージ→回復、回復→ダメージ）
 * - 防具 dmg_reduce 時は減少分を1割軽減する（最終被ダメ）
 * 回復意図が逆転して HP0 以下になった場合は死因を設定する。
 * セーブ後の復元時も呼ぶこと。
 */
export function installPlayerHpReverseHook(p) {
  clearPendingDamageStatusEntities();
  if (!p || p._hpReverseHook) return p;
  let raw = Number(p.hp) || 0;
  Object.defineProperty(p, "hp", {
    configurable: true,
    enumerable: true,
    get() { return raw; },
    set(v) {
      const n = Number(v);
      if (!Number.isFinite(n)) { raw = v; return; }
      const prevRaw = raw;
      if ((this.reverseTurns || 0) > 0) {
        const delta = n - raw;
        if (delta !== 0) {
          const effect = {
            amount: Math.abs(delta),
            intent: delta < 0 ? "damage" : "heal",
          };
          setPendingPlayerHpEffectMessage(this, effect);
          let next = raw - delta;
          /* ダメージ意図（delta<0）→回復：maxHp を超えない */
          if (delta < 0) next = Math.min(this.maxHp ?? next, next);
          /* 回復意図（delta>0）→ダメージ：致死ならクライン逆転の死因 */
          if (delta > 0 && next <= 0) {
            this.deathCause = "逆転状態での回復により";
          }
          raw = next;
          if (raw <= 0) {
            clearStatusEffectsOnHpZero(this);
          } else if (raw < prevRaw) {
            delete this._autoWakeMsgRef;
            delete this._autoParalysisResolvedHp;
            if ((this.sleepTurns || 0) > 0) {
              this.sleepTurns = 0;
              this.sleepInterruptedTurns = Math.max(this.sleepInterruptedTurns || 0, 1);
              this._pendingSleepWake = true;
              registerPendingDamageStatusEntity(this);
            }
            applyDamageParalysisStep(this);
          }
          return;
        }
      }
      const fixedEffect = playerFixedHpEffects.has(this);
      if (n < raw && !fixedEffect && hasAbility(this.armor, "damage_nullify_10") && Math.random() < 0.1) {
        setPendingPlayerHpEffectMessage(this, {
          amount: raw - n,
          intent: "damage",
          nullified: true,
        });
        delete this.deathCause;
        return;
      }
      /* HPを確定する前に被ダメージを軽減する。残HPでは通常ダメージと固定効果を判別しない。 */
      const next = n < raw && !fixedEffect
        ? raw - reduceFinalPlayerDamage(this, raw - n)
        : n;
      /* 最大HP満タン時の根性は軽減後に判定する。即死・HP固定には適用しない。 */
      if (!fixedEffect && next < raw && raw >= (Number(this.maxHp) || raw) && next <= 0 && !isEnemyDamageContext(this)) {
        raw = 1;
        this._lastHpGutsTriggered = true;
        delete this._autoWakeMsgRef;
        delete this._autoParalysisResolvedHp;
        if ((this.sleepTurns || 0) > 0) {
          this.sleepTurns = 0;
          this.sleepInterruptedTurns = Math.max(this.sleepInterruptedTurns || 0, 1);
          this._pendingSleepWake = true;
          registerPendingDamageStatusEntity(this);
        }
        applyDamageParalysisStep(this);
        return;
      }
      raw = next;
      /* HP0になった瞬間に状態異常を解除する。祭壇の罰など、ダメージ後に
         後続処理が走る場合も、自動ターンの残り物が状態を延長しないようにする。 */
      if (raw <= 0) {
        clearStatusEffectsOnHpZero(this);
      } else if (raw < prevRaw) {
        delete this._autoWakeMsgRef;
        delete this._autoParalysisResolvedHp;
        if ((this.sleepTurns || 0) > 0) {
          this.sleepTurns = 0;
          this.sleepInterruptedTurns = Math.max(this.sleepInterruptedTurns || 0, 1);
          this._pendingSleepWake = true;
          registerPendingDamageStatusEntity(this);
        }
        applyDamageParalysisStep(this);
      }
    },
  });
  playerCapacityHpSetters.set(p, hp => {
    raw = hp;
    if (raw <= 0) clearStatusEffectsOnHpZero(p);
  });
  p._hpReverseHook = true;
  return p;
}

/** 逆転状態を付与（ターン加算） */
export function applyReverseStatus(p, turns = 20) {
  if (!p || turns <= 0) return;
  installPlayerHpReverseHook(p);
  p.reverseTurns = (p.reverseTurns || 0) + turns;
}

/** 到達レベルごとの必要経験値倍率（Lv1〜10は1.5倍、その後は緩やかに減衰） */
export function expMultiplierForNewLevel(newLevel) {
  if (newLevel <= 10) return 1.5;
  if (newLevel <= 18) return 1.38;
  if (newLevel <= 26) return 1.26;
  return 1.16;
}

/** レベルアップ後の次レベル必要経験値を算出する */
export function advanceNextExp(currentNextExp, newLevel) {
  return Math.max(1, Math.floor((Number(currentNextExp) || 10) * expMultiplierForNewLevel(newLevel)));
}

/** レベルダウン時に直前のレベルの必要経験値へ戻す */
export function rewindNextExp(currentNextExp, previousLevel) {
  return Math.max(1, Math.floor((Number(currentNextExp) || 10) / expMultiplierForNewLevel(previousLevel)));
}

/** 指定レベル到達時に設定される次レベル必要経験値を算出する */
export function nextExpForLevel(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  let req = 10;
  for (let l = 2; l <= lv; l++) req = advanceNextExp(req, l);
  return req;
}

/** プレイヤーの累計経験値（過去レベル分の合計 + 現在レベル内の蓄積値）を算出する */
export function playerTotalExp(player) {
  if (!player) return 0;
  const level = Math.max(1, Math.floor(Number(player.level) || 1));
  let total = Math.max(0, Math.floor(Number(player.exp) || 0));
  let req = 10;
  for (let lv = 1; lv < level; lv++) {
    total += req;
    req = advanceNextExp(req, lv + 1);
  }
  return total;
}
