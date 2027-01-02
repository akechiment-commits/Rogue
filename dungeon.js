import { monsterOccupiesCell, monsterBodyCells, monsterBodySize } from "./monsterGeometry.js";
import { settleLargeMonsterSpawns, canSpawnLargeMonsterAt } from './largeMonsterPlacement.js';
import { rng, pick, uid, clamp, MW, MH, T, TI, getShops, isNarrowPassage, shuffle } from './utils.js';
import { MONS, MON_LEVELS, BOSSES, INTERMEDIATE_BOSSES, KING_BEHINMOS, BATTERING_RAM, CHIRANIKUTSUNNOKU, TAISAIJIN, OHPLENTY, MIREU, KORGON_BOSS, GWEN_BOSS, GWEN_VETERAN_BOSS, FLOCK_BOSS, FLOCK_REVENGE_BOSS, PYROBOLOS_BOSS, KRAKEN_BIO_BOSS, OMEGA_BOSS, SHINRYU_BOSS, ABSOLUTE_VIRTUE_BOSS, makeMonster, makeMonsterFromBase, pickMonsterDef, pickFloodedWaterMonsterDef, pickWaterOnlyMonsterDef, monLevelUp } from './monsters.js';
import {
  ITEMS, POTS, TRAPS, BB_TYPES, WANDS, maybeAttachRandomEquipmentAbility, createTrapInstance,
  SPELLBOOKS, MAGIC_MARKER, ARROW_T, STONE_T, MAGIC_STONE_T, makeStone, makeMagicStone, genFood, makePot, makePiercingArrow, randPotCapacity, itemPrice, pickLootFromPool, pickTrap, RINGS,
  GEM_TYPES, RAW_FOODS, COOKED_FOODS, penInitialCharges, rollGeneratedWandCharges, markItemIdentifiedForDungeon, applyGeneratedRingPlus,
  maybeApplyInitialNegativeEquipmentPlus, rollArrowBundleCount, maybeDisguiseAsHitokuibako, uncoverWallEmbeddedItem,
} from './items.js';
import { scatterFloorGimmicks, makeAltar, makeStatue, placeAltarPriest, ensureAltarPriests } from './fixtures.js';
import { trapPoolForDungeon, bbPoolForDungeon, lootPoolForDungeon, lootAllowedInDungeon } from "./dungeonContent.js";
import { HEXACHROMATIC_BOSS } from './monsters.js';
import {
  legendMonsterKindsAtFloor,
  legendMonsterSpawnLevel,
  legendMonsterSpawnWeight,
  legendMonsterSynergyGroupsAtFloor,
  LEGEND_ACTIVE_SPECIAL_KINDS,
} from "./legendMonsterRules.js";
import { createSpring, ordinaryFloorGoldRange } from "./springRules.js";
import { pushPlayerTeleportAnim } from './animEvents.js';
import { monSubmergesProjectiles } from './monTraits.js';
import { GACHA_SPAWN_RATE, createGachaBox } from './gachaRules.js';
import { specialFixtureRate } from './specialFixtures.js';
import { assignWanderingAdventurerKnowledge, assignWanderingAdventurerPersonality, createWanderingAdventurerIdentity, rollWanderingAdventurerStats } from './wanderingAdventurer.js';

function mkOcc(...lists) {
  return (x, y) => lists.some(l => l.some(e => e.x === x && e.y === y));
}

const STRONG_MONSTER_HOUSE_DUNGEONS = new Set(["advanced", "legend"]);
const STRONG_MONSTER_HOUSE_CHANCE = 0.10;
export const MONSTER_HOUSE_FLOOR_CHANCE = Object.freeze({
  normal: 0.05,
  bigRoom: 0.55,
  gridRoom: 0.55,
  middleRoom: 0.20,
  miniRoom: 0.20,
  spinFloor: 0.25,
});

function tryGenerateFloorMonsterHouse({
  rooms, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType,
  chance, shopRoomIdx = -1, randomFn = Math.random,
}) {
  if (depth <= 0 || randomFn() >= chance || !rooms?.length) return null;
  const cands = rooms.filter((_, i) => i !== shopRoomIdx);
  if (!cands.length) return null;
  const room = pick(cands);
  genMonsterHouseContent(
    room, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType,
    getMonsterHouseGenerationOptions(dungeonType),
  );
  return room;
}

/** 自動生成・巻物発動のモンスターハウスに上級者向け強化抽選を加える。 */
export function getMonsterHouseGenerationOptions(dungeonType, opts = {}, randomFn = Math.random) {
  if ((opts.levelBoost || 0) > 0) return { ...opts };
  const levelBoost = STRONG_MONSTER_HOUSE_DUNGEONS.has(dungeonType) && randomFn() < STRONG_MONSTER_HOUSE_CHANCE ? 1 : 0;
  return { ...opts, levelBoost };
}

/** 生成時の祝福・呪い抽選。壺だけは祝呪フラグではなく容量へ変換する。 */
export function applyGeneratedBlessCurse(item, blessedThreshold, cursedThreshold, randomFn = Math.random) {
  if (!item || item.type === "gold" || item.type === "arrow") return item;
  const roll = randomFn();
  if (item.type === "pot") {
    delete item.blessed;
    delete item.cursed;
    if (roll < blessedThreshold) item.capacity = (item.capacity ?? 0) + 1;
    else if (roll < cursedThreshold) item.capacity = Math.max(0, (item.capacity ?? 0) - 1);
    return item;
  }
  if (roll < blessedThreshold) {
    item.blessed = true;
    item.cursed = false;
  } else if (roll < cursedThreshold) {
    item.cursed = true;
    item.blessed = false;
  }
  return item;
}

function pickTrapFor(depth, dungeonType) {
  return createTrapInstance(pickTrap(trapPoolForDungeon(dungeonType, depth + 1)));
}

function lootOrFood(pool, extra = {}) {
  const t = pickLootFromPool(pool);
  if (!t) return { ...genFood(), id: uid() };
  return { ...t, id: uid(), ...extra };
}

function pickBB(exclude = [], dungeonType = null, depth = 0) {
  let pool = bbPoolForDungeon(dungeonType, depth + 1);
  if (exclude.length) pool = pool.filter((b) => !exclude.includes(b.kind));
  return pickLootFromPool(pool.length > 0 ? pool : BB_TYPES, "floor");
}

/* ===== BIG ROOM DUNGEON GENERATOR ===== */
function genBigRoom(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rw = MW - 4, rh = MH - 4;
  const rx = 2, ry = 2;
  for (let dy = 0; dy < rh; dy++)
    for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
  const room = { x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2) };
  const rooms = [room];
  /* 階段：左半分にSU、右半分にSD（ランダム位置） */
  let su = null, sd = null;
  for (let a = 0; a < 200 && !su; a++) { const x = rng(rx+1, rx+Math.floor(rw/2)-1), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR) su={x,y}; }
  if (!su) su = { x: rx + 1, y: ry + 1 };
  map[su.y][su.x] = T.SU;
  for (let a = 0; a < 200 && !sd; a++) { const x = rng(rx+Math.floor(rw/2), rx+rw-2), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR && !(x===su.x&&y===su.y)) sd={x,y}; }
  if (!sd) sd = { x: rx + rw - 2, y: ry + rh - 2 };
  map[sd.y][sd.x] = T.SD;
  const mons = [];
  const monCount = rng(8, 14) + depth;
  for (let i = 0; i < monCount * 20 && mons.length < monCount; i++) {
    const mx = rng(rx + 1, rx + rw - 2), my = rng(ry + 1, ry + rh - 2);
    if (map[my]?.[mx] !== T.FLOOR) continue;
    if (mx === su.x && my === su.y) continue;
    if (mx === sd.x && my === sd.y) continue;
    if (mons.some((m) => m.x === mx && m.y === my)) continue;
    mons.push(mkMon(depth, mx, my, 0.15, null, null, dungeonType, { existingMonsters: mons }));
  }
  const items = [];
  const occ = mkOcc(items, mons);
  const placeInRoom = (obj) => {
    for (let a = 0; a < 200; a++) {
      const ix = rng(rx + 1, rx + rw - 2), iy = rng(ry + 1, ry + rh - 2);
      if (map[iy][ix] !== T.FLOOR) continue;
      if (ix === su.x && iy === su.y) continue;
      if (ix === sd.x && iy === sd.y) continue;
      if (occ(ix, iy)) continue;
      obj.x = ix; obj.y = iy;
      return true;
    }
    return false;
  };
  const _bgPick = buildUniPool(depth, dungeonType);
  for (let i = 0; i < rng(18, 28); i++) {
    const it = applyStdMods(_bgPick(), depth);
    it.x = 0; it.y = 0;
    if (placeInRoom(it)) items.push(it);
  }
  const traps = [];
  const trapOcc = (x, y) => traps.some((t) => t.x === x && t.y === y) || occ(x, y);
  for (let i = 0; i < rng(10, 20) + depth * 2; i++) {
    for (let a = 0; a < 100; a++) {
      const tx = rng(rx + 1, rx + rw - 2), ty = rng(ry + 1, ry + rh - 2);
      if (map[ty][tx] !== T.FLOOR) continue;
      if (tx === su.x && ty === su.y) continue;
      if (tx === sd.x && ty === sd.y) continue;
      if (trapOcc(tx, ty)) continue;
      const t = pickTrapFor(depth, dungeonType);
      traps.push({ ...t, id: uid(), x: tx, y: ty, revealed: false });
      break;
    }
  }
  const springs = [];
  for (let i = 0; i < rng(2, 4); i++) {
    for (let a = 0; a < 100; a++) {
      const sx = rng(rx + 1, rx + rw - 2), sy = rng(ry + 1, ry + rh - 2);
      if (map[sy][sx] !== T.FLOOR) continue;
      if (occ(sx, sy) || traps.some(t => t.x === sx && t.y === sy) || springs.some(s => s.x === sx && s.y === sy)) continue;
      springs.push(createSpring(sx, sy));
      break;
    }
  }
  const bigboxes = [];
  for (let bi = 0; bi < rng(3, 6); bi++) {
    for (let a = 0; a < 100; a++) {
      const bx = rng(rx + 1, rx + rw - 2), by = rng(ry + 1, ry + rh - 2);
      if (map[by][bx] !== T.FLOOR) continue;
      if (occ(bx, by) || traps.some(t => t.x === bx && t.y === by) || springs.some(s => s.x === bx && s.y === by) || bigboxes.some(b => b.x === bx && b.y === by)) continue;
      const bbt = pickBB([], dungeonType, depth);
      bigboxes.push({ id: uid(), x: bx, y: by, tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
      break;
    }
  }
  const vis = Array.from({ length: MH }, () => Array(MW).fill(false));
  const exp = Array.from({ length: MH }, () => Array(MW).fill(false));
  const _bgMHRoom = tryGenerateFloorMonsterHouse({
    rooms, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType,
    chance: MONSTER_HOUSE_FLOOR_CHANCE.bigRoom,
  });
  return { map, rooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd,
    visible: vis, explored: exp, shop: null, pentacles: [], waterItems: [], isBigRoom: true, floorType: "bigRoom", monsterHouseRoom: _bgMHRoom };
}

/* ===== MONSTER HOUSE CONTENT GENERATOR ===== */
/**
 * @param {{ levelBoost?: number, awake?: boolean, avoid?: {x:number,y:number}[], statues?: {x:number,y:number}[] }} [opts]
 *   levelBoost: 生成後 monLevelUp を何回かけるか（強モンスターハウス）
 *   awake: true なら dormantHouse にせず即認識（部屋内で巻物を読んだとき）
 *   avoid: 配置を避ける座標（プレイヤー足元など）
 *   statues: 石像配列（重なり禁止用）
 */
function genMonsterHouseContent(room, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType = null, opts = {}) {
  const levelBoost = opts.levelBoost || 0;
  const awake = !!opts.awake;
  const avoid = opts.avoid || [];
  const statues = opts.statues || [];
  const isAvoid = (x, y) => avoid.some((a) => a.x === x && a.y === y);
  /* 罠・アイテム・大箱・泉・石像・階段・avoid はすべて重ならない */
  const fixtureOcc = (x, y) =>
    isAvoid(x, y) ||
    (x === su.x && y === su.y) ||
    (x === sd.x && y === sd.y) ||
    items.some((i) => i.x === x && i.y === y) ||
    traps.some((t) => t.x === x && t.y === y) ||
    bigboxes.some((b) => b.x === x && b.y === y) ||
    springs.some((s) => s.x === x && s.y === y) ||
    statues.some((s) => s.x === x && s.y === y);
  const monOcc = (x, y) => mons.some((m) => monsterOccupiesCell(m, x, y));
  const allOcc = (x, y) => monOcc(x, y) || fixtureOcc(x, y);

  /* 既存モンスターは残す。空きマスに新規を追加（既存マスには重ねない） */
  const roomFloorTiles = [];
  for (let fy = room.y; fy < room.y + room.h; fy++)
    for (let fx = room.x; fx < room.x + room.w; fx++)
      if (map[fy]?.[fx] === T.FLOOR && !fixtureOcc(fx, fy) && !monOcc(fx, fy))
        roomFloorTiles.push([fx, fy]);
  /* Fisher-Yatesシャッフル */
  for (let i = roomFloorTiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roomFloorTiles[i], roomFloorTiles[j]] = [roomFloorTiles[j], roomFloorTiles[i]];
  }
  /* モンスターハウス：空きが十分なら最低8・最大25、足りなければ空き全部 */
  const monPlace = roomFloorTiles.length >= 8
    ? Math.min(25, Math.max(8, Math.floor(roomFloorTiles.length * 0.65)))
    : roomFloorTiles.length;
  for (let i = 0; i < monPlace; i++) {
    const [mx, my] = roomFloorTiles[i];
    const _mh = mkMon(depth, mx, my, 0, map, springs, dungeonType, { existingMonsters: mons });
    if (!canSpawnLargeMonsterAt({ map, monsters: mons, stairUp: su, stairDown: sd }, _mh, mx, my) ||
        monsterBodyCells(_mh).some(cell => fixtureOcc(cell.x, cell.y))) continue;
    if (awake) {
      _mh.dormantHouse = false;
      _mh.aware = true;
      _mh._justWoke = true;
    } else {
      _mh.dormantHouse = true;
    }
    mons.push(_mh);
  }
  if (levelBoost > 0) {
    const _silent = [];
    const _houseMons = mons.filter((_m) =>
      _m.x >= room.x && _m.x < room.x + room.w &&
      _m.y >= room.y && _m.y < room.y + room.h
    );
    for (const _m of _houseMons) {
      /* Lv3は通常のレベルアップ先がないため、強化段階をもう1回分与える。 */
      const boostCount = levelBoost + ((_m.monLevel || 1) >= 3 ? 1 : 0);
      for (let b = 0; b < boostCount; b++) monLevelUp(_m, { monsters: mons }, _silent);
    }
  }
  /* アイテムと罠：モンスター配置後の空き（既存フィクスチャも除外） */
  const freeTiles = [];
  for (let fy2 = room.y; fy2 < room.y + room.h; fy2++)
    for (let fx2 = room.x; fx2 < room.x + room.w; fx2++)
      if (map[fy2]?.[fx2] === T.FLOOR && !allOcc(fx2, fy2))
        freeTiles.push([fx2, fy2]);
  for (let i = freeTiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [freeTiles[i], freeTiles[j]] = [freeTiles[j], freeTiles[i]];
  }
  const _half = Math.floor(freeTiles.length / 2);
  const itemSlots = freeTiles.slice(0, Math.min(rng(5, 9), _half));
  const trapSlots = freeTiles.slice(itemSlots.length, itemSlots.length + Math.min(rng(5, 9), freeTiles.length - itemSlots.length));
  const _mhPick = buildUniPool(depth, dungeonType);
  for (const [ix, iy] of itemSlots) {
    if (allOcc(ix, iy)) continue;
    const it = Object.assign(applyStdMods(_mhPick(), depth), { x: ix, y: iy });
    if (it.type === "gold") it.value = rng(100, 150 + depth * 40);
    items.push(it);
  }
  for (const [tx, ty] of trapSlots) {
    if (allOcc(tx, ty)) continue;
    const t = pickTrapFor(depth, dungeonType);
    traps.push({ ...t, id: uid(), x: tx, y: ty, revealed: false });
  }
  /* 高確率で大箱・泉を追加 */
  for (let bi = 0; bi < rng(2, 4); bi++) {
    for (let a = 0; a < 80; a++) {
      const bx = rng(room.x + 1, room.x + room.w - 2);
      const by = rng(room.y + 1, room.y + room.h - 2);
      if (map[by]?.[bx] !== T.FLOOR) continue;
      if (allOcc(bx, by)) continue;
      const bbt = pickBB([], dungeonType, depth);
      bigboxes.push({ id: uid(), x: bx, y: by, tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
      break;
    }
  }
  for (let si = 0; si < rng(1, 3); si++) {
    for (let a = 0; a < 80; a++) {
      const sx = rng(room.x + 1, room.x + room.w - 2);
      const sy = rng(room.y + 1, room.y + room.h - 2);
      if (map[sy]?.[sx] !== T.FLOOR) continue;
      if (allOcc(sx, sy)) continue;
      springs.push(createSpring(sx, sy));
      break;
    }
  }
}

/* ===== TRIGGER MONSTER HOUSE ===== */
export function triggerMonsterHouse(dg, p, ml) {
  if (!dg.monsterHouseRoom) return;
  const r = dg.monsterHouseRoom;
  /* プレイヤーが部屋内に入ったときのみ発動 */
  if (p.x < r.x || p.x >= r.x + r.w || p.y < r.y || p.y >= r.y + r.h) return;
  const sleeping = dg.monsters.filter(m => m.dormantHouse);
  if (sleeping.length === 0) {
    dg.monsterHouseRoom = null;
    return;
  }
  sleeping.forEach(m => { m.dormantHouse = false; m.aware = true; m._justWoke = true; m.monsterHouseMember = true; });
  dg.isMonsterHouseActive = true;
  ml.push(`モンスターハウスだ！敵が一斉に目覚めた！(${sleeping.length}体)`);
  dg.monsterSenseActive = true; /* このフロアの全モンスター位置が見えるようになる */
  dg.monsterHouseRoom = null;
}

/** 店部屋かどうか（モンスターハウス対象外） */
function isShopRoom(dg, room) {
  if (!room) return false;
  return getShops(dg).some((s) =>
    s.room && s.room.x === room.x && s.room.y === room.y && s.room.w === room.w && s.room.h === room.h
  );
}

/** モンスターハウス化できる部屋一覧（店を除く） */
function getMonsterHouseCandidateRooms(dg) {
  const rooms = dg.rooms || [];
  const nonShop = rooms.filter((r) => !isShopRoom(dg, r));
  return nonShop.length > 0 ? nonShop : rooms;
}

/**
 * 部屋をモンスターハウス化する（モンスターの巻物用）。
 * @param {{ strong?: boolean, playerInRoom?: boolean }} opts
 *   strong: 敵を1レベル上げて配置（祝福）
 *   playerInRoom: プレイヤーがその部屋にいる（即覚醒）
 */
export function applyMonsterHouseToRoom(dg, room, p, ml, opts = {}) {
  if (!dg || !room) return false;
  const strong = !!opts.strong;
  const playerInRoom = !!opts.playerInRoom;
  if (!dg.monsters) dg.monsters = [];
  if (!dg.items) dg.items = [];
  if (!dg.traps) dg.traps = [];
  if (!dg.springs) dg.springs = [];
  if (!dg.bigboxes) dg.bigboxes = [];
  if (!dg.statues) dg.statues = [];
  const depth = Math.max(0, (p?.depth || 1) - 1);
  const su = dg.stairUp || { x: -99, y: -99 };
  const sd = dg.stairDown || { x: -99, y: -99 };
  const avoid = playerInRoom && p ? [{ x: p.x, y: p.y }] : [];
  const houseOpts = getMonsterHouseGenerationOptions(dg.dungeonType || null, {
    levelBoost: strong ? 1 : 0,
    awake: playerInRoom,
    avoid,
    statues: dg.statues,
  });
  genMonsterHouseContent(
    room, depth, dg.map, dg.monsters, dg.items, dg.traps, dg.springs, dg.bigboxes,
    su, sd, dg.dungeonType || null,
    houseOpts,
  );
  const isStrong = houseOpts.levelBoost > 0;
  if (playerInRoom) {
    dg.isMonsterHouseActive = true;
    for (const monster of dg.monsters) {
      if (monster.x >= room.x && monster.x < room.x + room.w && monster.y >= room.y && monster.y < room.y + room.h && !monster.isPlayerClone && monster.type !== "shopkeeper") monster.monsterHouseMember = true;
    }
    ml.push(isStrong
      ? "強モンスターハウスだ！強力な敵が一斉に現れた！"
      : "モンスターハウスだ！敵が一斉に現れた！");
    dg.monsterSenseActive = true;
    dg.monsterHouseRoom = null;
  } else {
    dg.monsterHouseRoom = room;
    ml.push(isStrong
      ? "どこかの部屋が強モンスターハウスになった気配がする..."
      : "どこかの部屋がモンスターハウスになった気配がする...");
  }
  return true;
}

/**
 * モンスターの巻物の効果を実行。
 * 通常/祝福: 部屋をモンスターハウス化（廊下・店では別部屋へテレポートしてから）
 * 呪い: 同部屋の敵を別部屋へ飛ばす
 */
export function applyMonsterScroll(dg, p, ml, { blessed = false, cursed = false } = {}) {
  if (!dg || !p) return;
  const _tpBlocked = dg.pentacles?.some((pc) => pc.kind === "teleport_trap" && pc.cursed);

  if (cursed) {
    const _sumRoom = findRoomLocal(dg, p.x, p.y);
    const _inRoom = _sumRoom
      ? dg.monsters.filter((m) =>
          m.type !== "shopkeeper" && m.type !== "guard" &&
          m.x >= _sumRoom.x && m.x < _sumRoom.x + _sumRoom.w &&
          m.y >= _sumRoom.y && m.y < _sumRoom.y + _sumRoom.h)
      : [];
    if (_tpBlocked) {
      ml.push("呪われたテレポートの魔方陣に阻まれて効果が無効化された！【呪】");
      return;
    }
    if (!_sumRoom || _inRoom.length === 0) {
      ml.push("部屋に飛ばせる敵がいなかった。【呪】");
      return;
    }
    const _otherRooms = (dg.rooms || []).filter((r) => r !== _sumRoom);
    let _teleportedCount = 0;
    for (const _sm of _inRoom) {
      if (monSubmergesProjectiles(_sm)) {
        ml.push(`${_sm.name}が潜って召喚の呪いをかわした！`);
        continue;
      }
      if (_sm.magicImmune && !_sm.sealed) { ml.push(`魔法は${_sm.name}に効かない！`); continue; }
      const _tr = pick(_otherRooms);
      if (!_tr) continue;
      for (let _att = 0; _att < 30; _att++) {
        const _tx = rng(_tr.x, _tr.x + _tr.w - 1);
        const _ty = rng(_tr.y, _tr.y + _tr.h - 1);
        if (dg.map[_ty]?.[_tx] !== T.FLOOR) continue;
        if (dg.monsters.some((m) => monsterOccupiesCell(m, _tx, _ty))) continue;
        if (_tx === p.x && _ty === p.y) continue;
        _sm.x = _tx; _sm.y = _ty; _sm.aware = false;
        _teleportedCount++;
        break;
      }
    }
    if (_teleportedCount > 0) ml.push(`${_teleportedCount}体の敵が別の部屋へ飛んだ！【呪】`);
    else ml.push("敵はどこへも飛ばなかった。【呪】");
    return;
  }

  /* 通常・祝福 */
  const cands = getMonsterHouseCandidateRooms(dg);
  if (cands.length === 0) {
    ml.push("モンスターハウスにできる部屋がない。");
    return;
  }
  let room = findRoomLocal(dg, p.x, p.y);
  const inUsableRoom = room && cands.includes(room);

  if (!inUsableRoom) {
    /* 廊下・店など：どこかの部屋へテレポートしてからハウス化 */
    const dest = pick(cands);
    let teleported = false;
    if (!_tpBlocked) {
      for (let a = 0; a < 40; a++) {
        const tx = rng(dest.x, dest.x + dest.w - 1);
        const ty = rng(dest.y, dest.y + dest.h - 1);
        if (dg.map[ty]?.[tx] !== T.FLOOR) continue;
        if (dg.monsters.some((m) => monsterOccupiesCell(m, tx, ty))) continue;
        const _tpFromX = p.x, _tpFromY = p.y;
        p.x = tx; p.y = ty;
        pushPlayerTeleportAnim(_tpFromX, _tpFromY, p.x, p.y);
        if ((p.immobileTurns || 0) > 0) { p.immobileTurns = 0; ml.push("テレポートして移動封じが解けた！"); }
        ml.push("巻物の力で別の部屋へテレポートした！");
        teleported = true;
        room = dest;
        break;
      }
    } else {
      ml.push("呪われたテレポートの魔方陣に阻まれてテレポートできない！");
    }
    if (teleported) {
      applyMonsterHouseToRoom(dg, room, p, ml, { strong: blessed, playerInRoom: true });
    } else {
      /* ワープせず、どこかの部屋をハウス化（プレイヤー未入室 → 休眠配置） */
      applyMonsterHouseToRoom(dg, dest, p, ml, { strong: blessed, playerInRoom: false });
    }
    return;
  }

  applyMonsterHouseToRoom(dg, room, p, ml, { strong: blessed, playerInRoom: true });
}

/** dungeon.js 内用（monsters.findRoom と同等） */
function findRoomLocal(dg, x, y) {
  return (dg.rooms || []).find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) || null;
}

/* ===== HIDDEN ROOM GENERATOR ===== */
function genHiddenRooms(map, depth) {
  const hiddenRooms = [];
  const count = rng(0, 2);
  for (let attempt = 0; attempt < count * 60 && hiddenRooms.length < count; attempt++) {
    const isVault = Math.random() < 0.20;
    const rw = isVault ? 4 : rng(3, 4), rh = isVault ? 4 : 3;
    const rx = rng(2, MW - rw - 2);
    const ry = rng(2, MH - rh - 2);
    /* 既存の床タイルから2マス離れていること（通常部屋・廊下と確実に分離） */
    let ok = true;
    for (let dy = -2; dy <= rh + 1 && ok; dy++)
      for (let dx = -2; dx <= rw + 1 && ok; dx++) {
        const nx = rx + dx, ny = ry + dy;
        if (nx < 0 || nx >= MW || ny < 0 || ny >= MH) { ok = false; break; }
        if (map[ny][nx] !== T.WALL) { ok = false; break; }
      }
    if (!ok) continue;
    for (let dy = 0; dy < rh; dy++)
      for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
    hiddenRooms.push({ x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2), hidden: true, preRolledVault: isVault });
  }
  return hiddenRooms;
}

/* ── 隠し部屋・浮島用：B/A/Sレアリティ限定アイテム生成 ── */
function pickRareItem(depth, dungeonType = null) {
  /* 初心者の隠し部屋は6階帯の品（C/B）まで。A/Sは出さない。 */
  const floor = dungeonType === "beginner" ? Math.max(6, depth + 1) : depth + 1;
  const filterPool = (pool) => lootPoolForDungeon(pool, dungeonType, floor);
  const _rPool = filterPool(
    ITEMS.filter((i) => i.rarity === "C" || i.rarity === "B" || i.rarity === "A" || i.rarity === "S"),
  );
  const wandPool = filterPool(WANDS);
  const sbPool = filterPool(SPELLBOOKS);
  const potPool = filterPool(POTS);
  const ringPool = filterPool(RINGS);
  const pickTyped = (pool) => {
    if (!pool?.length) return { ...genFood(), id: uid() };
    const t = pickLootFromPool(pool);
    return t ? { ...t, id: uid() } : { ...genFood(), id: uid() };
  };
  const gens = [
    { w: 6, fn: () => pickTyped(_rPool.filter((i) => i.type === "potion")) },
    { w: 5, fn: () => pickTyped(_rPool.filter((i) => i.type === "scroll")) },
    { w: 5, fn: () => {
      const t = pickLootFromPool(wandPool);
      if (!t) return { ...genFood(), id: uid() };
      return { ...t, id: uid(), charges: rollGeneratedWandCharges(t) };
    } },
    { w: 4, fn: () => pickTyped(_rPool.filter((i) => i.type === "weapon")) },
    { w: 3, fn: () => pickTyped(_rPool.filter((i) => i.type === "armor")) },
    { w: 3, fn: () => pickTyped(sbPool) },
    { w: 3, fn: () => {
      const t = pickLootFromPool(ringPool);
      if (!t) return { ...genFood(), id: uid() };
      const ring = { ...t, id: uid() };
      applyGeneratedRingPlus(ring);
      return ring;
    } },
    { w: 2, fn: () => {
      const t = pickLootFromPool(potPool);
      if (!t) return { ...genFood(), id: uid() };
      const pot = { ...t, id: uid(), contents: [], capacity: randPotCapacity(t.potEffect) };
      if (t.potEffect === "imprison") pot.confinedMonsters = [];
      return pot;
    } },
    { w: 6, fn: () => ({ name:"金貨", type:"gold", value: rng(200, 500+depth*50), tile:22, id: uid() }) },
  ];
  const _rt = gens.reduce((s, g) => s + g.w, 0);
  let r = Math.random() * _rt;
  for (const g of gens) { r -= g.w; if (r <= 0) return g.fn(); }
  return gens[gens.length - 1].fn();
}
function applyInitialItemCharges(it) {
  if (it?.type === "pen") it.charges = penInitialCharges(it);
  return it;
}
function applyRareMods(it, depth) {
  applyGeneratedBlessCurse(it, 0.30, 0.40);
  if (it.type === "weapon" || it.type === "armor") {
    const pr = Math.random();
    if (pr < 0.15 + depth * 0.02) it.plus = rng(2, 4);
    else if (pr < 0.40 + depth * 0.03) it.plus = 1;
    else it.plus = 0;
    maybeApplyInitialNegativeEquipmentPlus(it);
    maybeAttachRandomEquipmentAbility(it, 0.20);
  }
  return it;
}

/* ── 特殊フロア用：統合アイテムプール生成 ── */
function buildUniPool(depth, dungeonType) {
  const floor = depth + 1;
  const iPool = lootPoolForDungeon(
    ITEMS.filter((i) => i.type !== "pen"),
    dungeonType,
    floor,
  );
  const sbPool = lootPoolForDungeon(SPELLBOOKS, dungeonType, floor);
  const wandPool = lootPoolForDungeon(WANDS, dungeonType, floor);
  const potPool = lootPoolForDungeon(POTS, dungeonType, floor);
  const ringPool = lootPoolForDungeon(RINGS, dungeonType, floor);
  const _pens = lootPoolForDungeon(ITEMS.filter((i) => i.type === "pen"), dungeonType, floor);
  const _arrowPool = lootPoolForDungeon([ARROW_T, ...ITEMS.filter((i) => i.type === "arrow"), STONE_T, MAGIC_STONE_T], dungeonType, floor);
  const gens = [
    { w: 10, fn: () => ({ ...genFood(), id: uid() }) },
    { w: 10, fn: () => lootOrFood(iPool.filter(i => i.type === "potion")) },
    { w:  8, fn: () => lootOrFood(iPool.filter(i => i.type === "scroll")) },
    { w:  8, fn: () => {
      const t = pickLootFromPool(wandPool);
      if (!t) return { ...genFood(), id: uid() };
      return { ...t, id: uid(), charges: rollGeneratedWandCharges(t) };
    } },
    { w:  6, fn: () => lootOrFood(iPool.filter(i => i.type === "weapon")) },
    { w:  5, fn: () => lootOrFood(iPool.filter(i => i.type === "armor")) },
    { w:  6, fn: () => {
      const t = pickLootFromPool(_arrowPool);
      if (!t) return { ...ARROW_T, id: uid(), count: rollArrowBundleCount("矢", "floor") ?? rng(5, 12) };
      if (t.stone) return makeStone(rng(3, 8));
      if (t.magicStone) return makeMagicStone(rng(3, 8));
      const c = rollArrowBundleCount(t.name, "floor");
      return { ...t, id: uid(), count: c ?? rng(3, 8) };
    } },
    { w: 14, fn: () => {
      const range = ordinaryFloorGoldRange(depth + 1);
      return { name:"金貨", type:"gold", value: rng(range.min, range.max), tile:22, id: uid() };
    } },
    { w:  4, fn: () => lootOrFood(sbPool) },
    { w:  4, fn: () => {
      const t = pickLootFromPool(potPool);
      if (!t) return { ...genFood(), id: uid() };
      const pot = { ...t, id: uid(), contents: [], capacity: randPotCapacity(t.potEffect) };
      if (t.potEffect === "imprison") pot.confinedMonsters = [];
      return pot;
    } },
    { w:  2, fn: () => {
      const t = pickLootFromPool(ringPool);
      if (!t) return { ...genFood(), id: uid() };
      const ring = { ...t, id: uid() };
      applyGeneratedRingPlus(ring);
      return ring;
    } },
    { w:  2, fn: () => { if (!_pens.length) return { ...genFood(), id: uid() }; const t = pickLootFromPool(_pens); if (!t) return { ...genFood(), id: uid() }; return { ...t, id: uid(), charges: penInitialCharges(t) }; } },
    { w:  1, fn: () => (lootAllowedInDungeon(MAGIC_MARKER, dungeonType, floor) ? { ...MAGIC_MARKER, id: uid(), charges: rng(1, 2) } : { ...genFood(), id: uid() }) },
  ];
  const _ut = gens.reduce((s, g) => s + g.w, 0);
  return () => { let r = Math.random() * _ut; for (const g of gens) { r -= g.w; if (r <= 0) return g.fn(); } return gens[gens.length-1].fn(); };
}
function applyStdMods(it, depth) {
  applyInitialItemCharges(it);
  applyGeneratedBlessCurse(it, 0.10, 0.25);
  if (it.type === "weapon" || it.type === "armor") {
    const pr = Math.random();
    if (pr < 0.05 + depth * 0.01) it.plus = rng(2, 3);
    else if (pr < 0.20 + depth * 0.02) it.plus = 1;
    else it.plus = 0;
    maybeApplyInitialNegativeEquipmentPlus(it);
    maybeAttachRandomEquipmentAbility(it, 0.10);
  }
  return it;
}

export function populateHiddenRoom(hr, map, depth, items, bigboxes, springs, traps, dungeonType = null, { luxury = false, gachaMachines = null, statues = null, altars = null } = {}) {
  const allOcc = (x, y) =>
    items.some(i => i.x === x && i.y === y) ||
    bigboxes.some(b => b.x === x && b.y === y) ||
    springs.some(s => s.x === x && s.y === y) ||
    traps.some(t => t.x === x && t.y === y) ||
    (gachaMachines && gachaMachines.some(g => g.x === x && g.y === y)) ||
    (statues && statues.some(st => st.x === x && st.y === y)) ||
    (altars && altars.some(al => al.x === x && al.y === y));
  const floorTiles = [];
  for (let dy = 0; dy < hr.h; dy++)
    for (let dx = 0; dx < hr.w; dx++) {
      const fx = hr.x + dx, fy = hr.y + dy;
      if (map[fy][fx] === T.FLOOR) floorTiles.push([fx, fy]);
    }
  if (floorTiles.length === 0) return;

  /* 20% の確率で宝物庫（金貨びっしり）になる。豪華版は金貨と大箱が少し増える。 */
  const isVault = typeof hr.preRolledVault === "boolean" ? hr.preRolledVault : Math.random() < 0.20;
  if (isVault) {
    hr.isTreasureVault = true;
    const shuffled = shuffle([...floorTiles]);
    const goldCount = Math.min(shuffled.length, rng(luxury ? 8 : 5, luxury ? 12 : 10));
    let gPlaced = 0;
    for (const [ix, iy] of shuffled) {
      if (gPlaced >= goldCount) break;
      if (allOcc(ix, iy)) continue;
      items.push({ name:"金貨", type:"gold", value: rng(150, 500 + depth * 80), tile:22, id: uid(), x: ix, y: iy });
      gPlaced++;
    }
    if (Math.random() < (luxury ? 0.80 : 0.70)) {
      for (let a = 0; a < 40; a++) {
        const [bx, by] = pick(floorTiles);
        if (allOcc(bx, by)) continue;
        const bbt = pickBB([], dungeonType, depth);
        bigboxes.push({ id: uid(), x: bx, y: by, tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
        break;
      }
    }
    /* 宝物庫でも極稀（3%）にガチャマシンが出現 */
    if (gachaMachines && Math.random() < 0.03) {
      for (let a = 0; a < 40; a++) {
        const [gx, gy] = pick(floorTiles);
        if (allOcc(gx, gy)) continue;
        gachaMachines.push({ id: uid(), x: gx, y: gy, tile: TI.GACHA, type: "gacha", kind: "gacha_machine", name: "ガチャマシーン", box: createGachaBox() });
        break;
      }
    }
  } else {
    /* 通常はアイテム2〜4個、豪華版は5〜7個（B/A/Sレアリティ限定、祝福30%呪い10%） */
    const itemCount = rng(luxury ? 5 : 2, Math.min(luxury ? 7 : 4, floorTiles.length));
    let placed = 0;
    for (let i = 0; i < itemCount * 30 && placed < itemCount; i++) {
      const [ix, iy] = pick(floorTiles);
      if (allOcc(ix, iy)) continue;
      const it = applyRareMods(pickRareItem(depth, dungeonType), depth);
      it.x = ix; it.y = iy;
      items.push(it);
      placed++;
    }

    /* 設置物（箱・泉・ガチャ・石像・祭壇）の配置：部屋が埋まりすぎないよう最大2〜3個 */
    let fixturesPlaced = 0;
    const maxFixtures = luxury ? 3 : 2;

    /* 大箱（通常70%、豪華版は確定1個） */
    const wantBox = luxury || Math.random() < 0.70;
    if (wantBox && fixturesPlaced < maxFixtures) {
      for (let a = 0; a < 40; a++) {
        const [bx, by] = pick(floorTiles);
        if (allOcc(bx, by)) continue;
        const bbt = pickBB([], dungeonType, depth);
        bigboxes.push({ id: uid(), x: bx, y: by, tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
        fixturesPlaced++;
        break;
      }
    }

    /* 泉（通常50%、豪華版60%） */
    if (Math.random() < (luxury ? 0.60 : 0.50) && fixturesPlaced < maxFixtures) {
      for (let a = 0; a < 40; a++) {
        const [sx, sy] = pick(floorTiles);
        if (allOcc(sx, sy)) continue;
        springs.push(createSpring(sx, sy));
        fixturesPlaced++;
        break;
      }
    }

    /* ガチャマシン（通常3%、豪華版5%の低確率サプライズ） */
    if (gachaMachines && Math.random() < (luxury ? 0.05 : 0.03) && fixturesPlaced < maxFixtures) {
      for (let a = 0; a < 40; a++) {
        const [gx, gy] = pick(floorTiles);
        if (allOcc(gx, gy)) continue;
        gachaMachines.push({ id: uid(), x: gx, y: gy, tile: TI.GACHA, type: "gacha", kind: "gacha_machine", name: "ガチャマシーン", box: createGachaBox() });
        fixturesPlaced++;
        break;
      }
    }

    const allowSpecialFixtures = dungeonType !== "beginner" && dungeonType !== "tutorial";

    /* 石像（通常5%、豪華版8%の低確率サプライズ、初心者ダンジョン除外） */
    if (statues && allowSpecialFixtures && Math.random() < (luxury ? 0.08 : 0.05) && fixturesPlaced < maxFixtures) {
      for (let a = 0; a < 40; a++) {
        const [stx, sty] = pick(floorTiles);
        if (allOcc(stx, sty)) continue;
        statues.push(makeStatue(stx, sty));
        fixturesPlaced++;
        break;
      }
    }

    /* 祭壇（通常2%、豪華版3%の低確率サプライズ、神への奉納、初心者ダンジョン除外） */
    if (altars && allowSpecialFixtures && Math.random() < (luxury ? 0.03 : 0.02) && fixturesPlaced < maxFixtures) {
      for (let a = 0; a < 40; a++) {
        const [ax, ay] = pick(floorTiles);
        if (allOcc(ax, ay)) continue;
        altars.push(makeAltar(ax, ay));
        fixturesPlaced++;
        break;
      }
    }
  }

  /* 回転板を必ず1枚配置（宝物庫を含む全隠し部屋） */
  const spinTrap = { name: "回転板", effect: "spin", tile: 29, permanent: true };
  for (const [tx, ty] of shuffle([...floorTiles])) {
    if (allOcc(tx, ty)) continue;
    traps.push({ ...spinTrap, id: uid(), x: tx, y: ty, revealed: false });
    break;
  }
}

/* ===== ROOM PROTRUSION GENERATOR ===== */
/* 部屋の壁から小さな突起（出っ張り）を生成し、怪しい壁タイルの座標セットを返す */
function genProtrusions(map, rooms) {
  const suspicious = new Set(); // "x,y" 形式の怪しい壁座標
  const DIRS = [
    { side: 0, ddx: 0, ddy: -1 }, // top
    { side: 1, ddx: 0, ddy:  1 }, // bottom
    { side: 2, ddx: -1, ddy: 0 }, // left
    { side: 3, ddx:  1, ddy: 0 }, // right
  ];
  for (const room of rooms) {
    if (room.w < 4 || room.h < 4) continue;
    // 部屋前の1マス突起（無意味な廊下っぽい凹凸）を減らす
    // 82% なし、15% 1個、3% 2個（旧: 60%/35%/5%）
    const numP = Math.random() < 0.82 ? 0 : Math.random() < 0.94 ? 1 : 2;
    let placed = 0;
    for (let attempt = 0; attempt < numP * 8 && placed < numP; attempt++) {
      const { side, ddx, ddy } = pick(DIRS);
      const isHoriz = ddy !== 0; // 上下方向に突き出す
      const wallLen = isHoriz ? room.w : room.h;   // 壁の長さ
      if (wallLen < 5) continue; // 狭い壁には付けない
      const pw = rng(2, Math.min(3, wallLen - 2));  // 突起の幅（壁に沿う方向）
      /* 奥行き1（部屋前の無意味な1マス廊下）は稀に。通常は2マスの出っ張り */
      const pd = Math.random() < 0.25 ? 1 : 2;
      const maxOfs = wallLen - pw - 1;
      if (maxOfs < 1) continue;
      const ofs = rng(1, maxOfs);
      // 突起の左上角座標を計算
      let sx, sy;
      if (isHoriz) {
        sx = room.x + ofs;
        sy = side === 0 ? room.y - pd : room.y + room.h;
      } else {
        sx = side === 2 ? room.x - pd : room.x + room.w;
        sy = room.y + ofs;
      }
      const ex = sx + (isHoriz ? pw : pd); // 突起の右端+1
      const ey = sy + (isHoriz ? pd : pw); // 突起の下端+1
      // 境界チェック
      if (sx < 1 || ex > MW - 1 || sy < 1 || ey > MH - 1) continue;
      // 他のルームと重ならないか（1タイルマージン付き）
      const clash = rooms.some(r => r !== room &&
        sx - 1 < r.x + r.w && ex + 1 > r.x &&
        sy - 1 < r.y + r.h && ey + 1 > r.y);
      if (clash) continue;
      // 突起エリアが全部 WALL であること（通路に上書きしない）
      let allWall = true;
      for (let cy = sy; cy < ey && allWall; cy++)
        for (let cx = sx; cx < ex && allWall; cx++)
          if (map[cy][cx] !== T.WALL) allWall = false;
      if (!allWall) continue;
      // 床として開通
      for (let cy = sy; cy < ey; cy++)
        for (let cx = sx; cx < ex; cx++)
          map[cy][cx] = T.FLOOR;
      // 突起周辺の壁を走査して「怪しい壁」を登録
      for (let cy = sy - 1; cy <= ey; cy++) {
        for (let cx = sx - 1; cx <= ex; cx++) {
          if (cy < 0 || cy >= MH || cx < 0 || cx >= MW) continue;
          if (map[cy][cx] !== T.WALL) continue;
          let fa = 0;
          for (const [ddx2, ddy2] of [[-1,0],[1,0],[0,-1],[0,1]])
            if (map[cy + ddy2]?.[cx + ddx2] === T.FLOOR) fa++;
          if (fa >= 2) suspicious.add(`${cx},${cy}`);
        }
      }
      placed++;
    }
  }
  return suspicious;
}

/* ===== WALL-EMBEDDED ITEM GENERATOR ===== */
function genWallItems(map, depth, items, suspicious = new Set(), chance = 0.70, dungeonType = null) {
  /* 床タイルに2方向以上隣接する壁タイルを候補とする（L字型の出っ張り角など） */
  /* 突起コーナー（suspicious）は重みを高くして選ばれやすくする */
  const wallCands = [];
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      if (map[y][x] !== T.WALL) continue;
      let floorAdj = 0;
      for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]])
        if (map[y + dy]?.[x + dx] === T.FLOOR) floorAdj++;
      if (floorAdj >= 2) {
        const weight = suspicious.has(`${x},${y}`) ? 5 : 1;
        for (let w = 0; w < weight; w++) wallCands.push([x, y]);
      }
    }
  }
  if (wallCands.length === 0) return;
  /* 壁埋めアイテムは控えめ（旧 2〜5 → 0〜3）。 */
  if (Math.random() >= chance) return;
  const count = rng(1, Math.min(3, wallCands.length));
  if (count <= 0) return;
  const used = new Set();
  let placed = 0;
  for (let i = 0; i < count * 30 && placed < count; i++) {
    const [wx, wy] = pick(wallCands);
    const key = `${wx},${wy}`;
    if (used.has(key) || items.some(it => it.x === wx && it.y === wy)) continue;
    used.add(key);
    /* 壁埋めアイテムは75%の確率で埋蔵金（金貨） */
    let it;
    if (Math.random() < 0.75) {
      it = { name:"金貨", type:"gold", value: rng(100, 300 + depth * 50), tile:22, id: uid(), x: wx, y: wy, wallEmbedded: true };
    } else {
      const t = pickLootFromPool(lootPoolForDungeon(ITEMS, dungeonType, depth + 1));
      it = applyInitialItemCharges({ ...t, id: uid(), x: wx, y: wy, wallEmbedded: true });
      if (it.type === 'gold') it.value = rng(100, 300 + depth * 50);
      maybeApplyInitialNegativeEquipmentPlus(it);
    }
    items.push(it);
    placed++;
  }
}

/* ===== SHARED HELPERS FOR SPECIAL FLOORS ===== */
function mkVis() {
  return {
    visible:  Array.from({ length: MH }, () => Array(MW).fill(false)),
    explored: Array.from({ length: MH }, () => Array(MW).fill(false)),
  };
}
function fillRect(map, x, y, w, h, tile) {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++)
      if (yy > 0 && yy < MH - 1 && xx > 0 && xx < MW - 1) map[yy][xx] = tile;
}
function carveL(map, x1, y1, x2, y2) {
  const xA = Math.min(x1, x2), xB = Math.max(x1, x2);
  const yA = Math.min(y1, y2), yB = Math.max(y1, y2);
  for (let x = xA; x <= xB; x++) if (map[y1]?.[x] === T.WALL) map[y1][x] = T.FLOOR;
  for (let y = yA; y <= yB; y++) if (map[y]?.[x2] === T.WALL) map[y][x2] = T.FLOOR;
}
function mkMon(depth, x, y, dormantRate = 0.12, map = null, springs = null, dungeonType = null, spawnOpts = {}) {
  const _pickOpts = { excludeItemMimic: !!spawnOpts.excludeItemMimic, existingMonsters: spawnOpts.existingMonsters ?? [] };
  /* waterOnlyモンスターは水タイル・泉以外には出現しない。非水タイルの場合は通常モンスターを選び直す */
  let base, spawnLevel;
  for (let _mi = 0; _mi < 8; _mi++) {
    ({ base, spawnLevel } = pickMonsterDef(depth, dungeonType, false, _pickOpts));
    if (!base.waterOnly) break;
    const _isWater = map ? (map[y]?.[x] === T.WATER || springs?.some(s => s.x === x && s.y === y)) : false;
    if (_isWater) break;
  }
  /* ループ後も waterOnly が残っていた場合（mapなし等）は非waterOnlyに強制変更 */
  const _finalIsWater = map ? (map[y]?.[x] === T.WATER || springs?.some(s => s.x === x && s.y === y)) : false;
  if (base.waterOnly && !_finalIsWater) {
    ({ base, spawnLevel } = pickMonsterDef(depth, dungeonType, true, _pickOpts));
  }
  const { levels: _lvls, ...mt } = base;
  const st = spawnLevel >= 2 && base.levels?.[spawnLevel - 2]
    ? { ...mt, ...base.levels[spawnLevel - 2], monLevel: spawnLevel }
    : mt;
  const randomlyDormant = Math.random() < dormantRate;
  return {
    ...st, id: uid(), x, y, maxHp: st.hp, turnAccum: 0, aware: false,
    dir: { x: [-1, 1][rng(0, 1)], y: 0 }, lastPx: 0, lastPy: 0,
    patrolTarget: null,
    dormant: st.subtype === "sleepingLion" || randomlyDormant,
    ...(st.subtype === "sleepingLion" ? { _dormantHp: st.hp } : {}),
  };
}
/* 部屋の外周に接する通路タイル数を数える（=物理的な出入り口の数） */
function countRoomEntrances(room, map) {
  let n = 0;
  for (let xi = room.x - 1; xi <= room.x + room.w; xi++) {
    if (xi < 0 || xi >= MW) continue;
    if (room.y - 1 >= 0 && map[room.y - 1]?.[xi] === T.FLOOR) n++;
    if (room.y + room.h < MH && map[room.y + room.h]?.[xi] === T.FLOOR) n++;
  }
  for (let yi = room.y; yi < room.y + room.h; yi++) {
    if (room.x - 1 >= 0 && map[yi]?.[room.x - 1] === T.FLOOR) n++;
    if (room.x + room.w < MW && map[yi]?.[room.x + room.w] === T.FLOOR) n++;
  }
  return n;
}

/* ===== 通常フロアの変則レイアウト ===== */
/* 特殊フロアではなく、通常の部屋・通路生成にだけ適用する。 */
export function chooseNormalLayout(roll = Math.random()) {
  const r = Number.isFinite(roll) ? Math.max(0, Math.min(0.999999, roll)) : Math.random();
  /* 広い廊下・不規則な出入口の変則型は、通常フロアでは稀に出す。 */
  if (r < 0.02) return "centralCross";
  if (r < 0.04) return "courtyard";
  if (r < 0.10) return "wideRooms";
  return "standard";
}

function carveNormalFloor(map, x, y) {
  if (map[y]?.[x] === T.WALL) map[y][x] = T.FLOOR;
}

function carveNormalHorizontal(map, y, x1, x2, width = 1) {
  const xa = Math.min(x1, x2), xb = Math.max(x1, x2);
  const half = Math.floor((width - 1) / 2);
  for (let x = xa; x <= xb; x++)
    for (let dy = -half; dy < width - half; dy++) carveNormalFloor(map, x, y + dy);
}

function carveNormalVertical(map, x, y1, y2, width = 1) {
  const ya = Math.min(y1, y2), yb = Math.max(y1, y2);
  const half = Math.floor((width - 1) / 2);
  for (let y = ya; y <= yb; y++)
    for (let dx = -half; dx < width - half; dx++) carveNormalFloor(map, x + dx, y);
}

function carveNormalPath(map, x1, y1, x2, y2, width = 1, horizontalFirst = true) {
  if (horizontalFirst) {
    carveNormalHorizontal(map, y1, x1, x2, width);
    carveNormalVertical(map, x2, y1, y2, width);
  } else {
    carveNormalVertical(map, x1, y1, y2, width);
    carveNormalHorizontal(map, y2, x1, x2, width);
  }
}

function carveNormalRect(map, x, y, w, h) {
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) carveNormalFloor(map, x + dx, y + dy);
}

function applyNormalLayoutVariant(map, rooms, pairs, layout) {
  if (layout === "wideRooms") {
    /* 既存の接続を太くするだけなので、部屋の連結性は変わらない。 */
    for (const [ai, bi] of pairs) {
      if (Math.random() >= 0.82) continue;
      const a = rooms[ai], b = rooms[bi];
      carveNormalPath(map, a.cx, a.cy, b.cx, b.cy, 2, Math.random() < 0.5);
    }
    return;
  }

  const centerX = Math.floor(MW / 2), centerY = Math.floor(MH / 2);
  const roomDistance = (room) => Math.abs(room.cx - centerX) + Math.abs(room.cy - centerY);
  const targets = [...rooms]
    .sort((a, b) => roomDistance(a) - roomDistance(b))
    .slice(0, Math.min(layout === "centralCross" ? 3 : 4, rooms.length));

  if (layout === "centralCross") {
    /* 外周近くまで伸びる太い十字路。中央で進路を選べる。 */
    carveNormalHorizontal(map, centerY, 2, MW - 3, 3);
    carveNormalVertical(map, centerX, 2, MH - 3, 3);
    for (const room of targets)
      carveNormalPath(map, centerX, centerY, room.cx, room.cy, 2, Math.random() < 0.5);
    return;
  }

  if (layout === "courtyard") {
    /* 中央広場＋放射状の太い連絡路。部屋の外に広い歩行空間を作る。 */
    const plazaW = 14, plazaH = 8;
    const plazaX = Math.floor((MW - plazaW) / 2), plazaY = Math.floor((MH - plazaH) / 2);
    carveNormalRect(map, plazaX, plazaY, plazaW, plazaH);
    const plazaCX = plazaX + Math.floor(plazaW / 2), plazaCY = plazaY + Math.floor(plazaH / 2);
    for (const room of targets)
      carveNormalPath(map, plazaCX, plazaCY, room.cx, room.cy, 2, Math.random() < 0.5);
  }
}

/* 部屋をショップにセットアップし、shopDataを返す */
function setupShopRoom(room, map, depth, items, mons, dungeonType = null) {
  const shopId = uid();
  let entrance = null;
  for (let xi = room.x - 1; xi <= room.x + room.w && !entrance; xi++) {
    if (xi >= 0 && xi < MW && room.y - 1 >= 0 && map[room.y - 1]?.[xi] === T.FLOOR)
      entrance = { x: xi, y: room.y - 1 };
    if (xi >= 0 && xi < MW && room.y + room.h < MH && map[room.y + room.h]?.[xi] === T.FLOOR)
      entrance = { x: xi, y: room.y + room.h };
  }
  for (let yi = room.y; yi < room.y + room.h && !entrance; yi++) {
    if (room.x - 1 >= 0 && map[yi]?.[room.x - 1] === T.FLOOR) entrance = { x: room.x - 1, y: yi };
    if (room.x + room.w < MW && map[yi]?.[room.x + room.w] === T.FLOOR) entrance = { x: room.x + room.w, y: yi };
  }
  if (!entrance) entrance = { x: room.cx, y: room.cy };
  /* 入口の真正面を避けて1マス横にズラした位置を homePos にする */
  const _isFloor = (x, y) => map[y]?.[x] === T.FLOOR;
  const _tryInsidePos = (cx, cy) => _isFloor(cx, cy) ? { x: cx, y: cy } : null;
  let insidePos = null;
  if (entrance.y < room.y) {
    const bx = clamp(entrance.x, room.x, room.x + room.w - 1), by = room.y;
    insidePos = _tryInsidePos(clamp(bx + 1, room.x, room.x + room.w - 1), by)
             || _tryInsidePos(clamp(bx - 1, room.x, room.x + room.w - 1), by)
             || _tryInsidePos(bx, by);
  } else if (entrance.y >= room.y + room.h) {
    const bx = clamp(entrance.x, room.x, room.x + room.w - 1), by = room.y + room.h - 1;
    insidePos = _tryInsidePos(clamp(bx + 1, room.x, room.x + room.w - 1), by)
             || _tryInsidePos(clamp(bx - 1, room.x, room.x + room.w - 1), by)
             || _tryInsidePos(bx, by);
  } else if (entrance.x < room.x) {
    const bx = room.x, by = clamp(entrance.y, room.y, room.y + room.h - 1);
    insidePos = _tryInsidePos(bx, clamp(by + 1, room.y, room.y + room.h - 1))
             || _tryInsidePos(bx, clamp(by - 1, room.y, room.y + room.h - 1))
             || _tryInsidePos(bx, by);
  } else {
    const bx = room.x + room.w - 1, by = clamp(entrance.y, room.y, room.y + room.h - 1);
    insidePos = _tryInsidePos(bx, clamp(by + 1, room.y, room.y + room.h - 1))
             || _tryInsidePos(bx, clamp(by - 1, room.y, room.y + room.h - 1))
             || _tryInsidePos(bx, by);
  }
  if (!insidePos) {
    outer_s: for (let iy = room.y; iy < room.y + room.h; iy++)
      for (let ix = room.x; ix < room.x + room.w; ix++)
        if (map[iy][ix] === T.FLOOR) { insidePos = { x: ix, y: iy }; break outer_s; }
  }
  const socc = (x, y) => items.some(i => i.x === x && i.y === y);
  /* 宝石を候補に追加（originDepth を p.depth と合わせた 1-indexed で設定） */
  const gemCands = GEM_TYPES.map(g => ({ ...g, originDepth: depth + 1 }));
  /* 通常宝石は2セット、高級宝石（C以上）は1セットだけ通常店に加え、専門店より低確率にする */
  const _standardGemCands = gemCands.filter(g => g.rarity === "E" || g.rarity === "D");
  const _rareGemCands = gemCands.filter(g => g.rarity !== "E" && g.rarity !== "D");
  /* 食料候補：ランダムに5〜8種生成して候補に加える */
  const _foodCands = Array.from({ length: rng(5, 8) }, () => genFood());
  const shopFloor = depth + 1;
  const shopOk = (it) => it && (it.type === "gem" || it.type === "food" || lootAllowedInDungeon(it, dungeonType, shopFloor));
  /* 専門店の抽選（30%） */
  const _wandsCands = (pool) => pool.map(w => ({ ...w, charges: rollGeneratedWandCharges(w) }));
  const _specialtyOptions = [
    /* luxury: B 以上（weight≤2）。旧 A/S 相当の希少枠 */
    { type: "weapon",    name: "武器屋",   cands: () => [...ITEMS.filter(i => i.type === "weapon"), { ...ARROW_T }, { ...MAGIC_MARKER, charges: rng(1, 2) }], luxury: () => ITEMS.filter(i => i.type === "weapon" && (i.rarity === "B" || i.rarity === "A" || i.rarity === "S")) },
    { type: "armor",     name: "防具屋",   cands: () => ITEMS.filter(i => i.type === "armor"),    luxury: () => ITEMS.filter(i => i.type === "armor"    && (i.rarity === "B" || i.rarity === "A" || i.rarity === "S")) },
    { type: "potion",    name: "薬屋",     cands: () => ITEMS.filter(i => i.type === "potion"),   luxury: () => ITEMS.filter(i => i.type === "potion"   && (i.rarity === "B" || i.rarity === "A" || i.rarity === "S")) },
    { type: "scroll",    name: "巻物屋",   cands: () => ITEMS.filter(i => i.type === "scroll"),   luxury: () => ITEMS.filter(i => i.type === "scroll"   && (i.rarity === "B" || i.rarity === "A" || i.rarity === "S")) },
    { type: "wand",      name: "杖屋",     cands: () => _wandsCands(WANDS),                       luxury: () => _wandsCands(WANDS.filter(w => w.rarity === "B" || w.rarity === "A" || w.rarity === "S")) },
    { type: "ring",      name: "指輪屋",   cands: () => [...RINGS],                               luxury: () => RINGS.filter(r => r.rarity === "B" || r.rarity === "A" || r.rarity === "S") },
    { type: "food",      name: "食料屋",   cands: () => Array.from({ length: rng(8, 14) }, () => genFood()), luxury: () => [] },
    { type: "pot",       name: "壺屋",     cands: () => [...POTS],                                luxury: () => POTS.filter(p => p.rarity === "B" || p.rarity === "A" || p.rarity === "S") },
    { type: "spellbook", name: "魔法書屋", cands: () => [...SPELLBOOKS],                          luxury: () => SPELLBOOKS.filter(sb => sb.rarity === "B" || sb.rarity === "A" || sb.rarity === "S") },
    { type: "gem",       name: "宝石店",   cands: () => GEM_TYPES.map(g => ({ ...g, originDepth: depth + 1 })), luxury: () => [] },
  ];
  let specialtyType = null, specialtyName = null, cands, luxuryPool;
  const viableSpecialties = _specialtyOptions.filter((opt) => opt.cands().some(shopOk));
  if (viableSpecialties.length && Math.random() < 0.30) {
    const _sp = pick(viableSpecialties);
    specialtyType = _sp.type;
    specialtyName = _sp.name;
    cands = _sp.cands().filter(shopOk);
    luxuryPool = _sp.luxury().filter(shopOk);
  } else {
    cands = [
      ...ITEMS.filter(i => i.type !== 'gold'),
      ..._wandsCands(WANDS),
      ...POTS,
      ...RINGS,
      ...SPELLBOOKS, { ...ARROW_T }, { ...MAGIC_MARKER, charges: rng(1, 2) },
      ..._foodCands,
      ..._standardGemCands, ..._standardGemCands, ..._rareGemCands,
    ].filter(shopOk);
    luxuryPool = [
      ...ITEMS.filter(i => i.type !== 'gold' && (i.rarity === 'B' || i.rarity === 'A' || i.rarity === 'S')),
      ..._wandsCands(WANDS.filter(w => w.rarity === 'B' || w.rarity === 'A' || w.rarity === 'S')),
      ...POTS.filter(p => p.rarity === 'B' || p.rarity === 'A' || p.rarity === 'S'),
      ...RINGS.filter(r => r.rarity === 'B' || r.rarity === 'A' || r.rarity === 'S'),
      ...SPELLBOOKS.filter(sb => sb.rarity === 'B' || sb.rarity === 'A' || sb.rarity === 'S'),
    ].filter(shopOk);
  }
  const makeShopItem = (base, x, y) => {
    const sit = { ...base, id: uid(), x, y };
    applyGeneratedRingPlus(sit);
    maybeApplyInitialNegativeEquipmentPlus(sit);
    if (sit.type === 'arrow') sit.count = rollArrowBundleCount(sit.name, 'shop') ?? rng(5, 20);
    if (sit.type === 'pot') sit.capacity = randPotCapacity(sit.potEffect);
    if (sit.type === 'pen') sit.charges = penInitialCharges(sit);
    sit.shopPrice = itemPrice(sit);
    sit._shopId = shopId;
    return sit;
  };
  /* グリッドを部屋内に収めて最低6スロット確保できるサイズを計算 */
  const maxCols = Math.max(2, Math.min(room.w - 1, 6));
  const maxRows = Math.max(2, Math.min(room.h - 1, 6));
  let cols = clamp(Math.floor(room.w / 2), 2, maxCols);
  let rows2 = clamp(Math.floor(room.h / 2), 2, maxRows);
  /* スロット数が6未満なら行・列を拡張 */
  while (cols * rows2 < 6 && (cols < maxCols || rows2 < maxRows)) {
    if (cols <= rows2 && cols < maxCols) cols++;
    else if (rows2 < maxRows) rows2++;
    else cols++;
  }
  const sx0 = room.x + Math.floor((room.w - cols) / 2);
  const sy0 = room.y + Math.floor((room.h - rows2) / 2);
  /* グリッド内の空きスロットを収集（グリッド形状を維持） */
  const gridSlots = [];
  for (let r = 0; r < rows2; r++)
    for (let c = 0; c < cols; c++) {
      const six = sx0 + c, siy = sy0 + r;
      if (map[siy]?.[six] === T.FLOOR && !socc(six, siy) && !(six === insidePos.x && siy === insidePos.y))
        gridSlots.push({ x: six, y: siy });
    }
  /* 目玉商品をグリッド先頭スロットに配置 */
  if (luxuryPool.length > 0 && gridSlots.length > 0) {
    const slot = gridSlots.shift();
    const luxItem = makeShopItem(pickLootFromPool(luxuryPool, "shop") || pick(luxuryPool), slot.x, slot.y);
    luxItem.shopPrice = Math.ceil(luxItem.shopPrice * 1.2);
    items.push(luxItem);
  }
  /* 残りスロットに通常商品を配置（グリッド内のみ） */
  const _lootContext = specialtyType === "gem" ? "shop_gem" : "shop";
  for (const slot of gridSlots) {
    items.push(makeShopItem(pickLootFromPool(cands, _lootContext) || pick(cands) || genFood(), slot.x, slot.y));
  }
  const sk = {
    id: uid(), name: '店主', hp: 200, maxHp: 200, atk: 100, def: 50, exp: 0,
    speed: 1, tile: TI.SHOPKEEPER, type: 'shopkeeper', state: 'friendly',
    blockPos: { ...entrance }, homePos: { ...insidePos },
    x: insidePos.x, y: insidePos.y, turnAccum: 0, aware: false,
    dir: { x: 0, y: 1 }, lastPx: 0, lastPy: 0, patrolTarget: null, sleepTurns: 0,
  };
  mons.push(sk);
  return { id: shopId, room, entrance, shopkeeperId: sk.id, unpaidTotal: 0, specialtyType, specialtyName };
}

/* ===== MINI BIG ROOM (ビッグルーム小型版) ===== */
function genMiddleRoom(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rw = Math.floor(MW * 0.55), rh = Math.floor(MH * 0.60);
  const rx = Math.floor((MW - rw) / 2), ry = Math.floor((MH - rh) / 2);
  for (let dy = 0; dy < rh; dy++)
    for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
  const room = { x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) };
  const rooms = [room];
  /* 階段：左半分にSU、右半分にSD（ランダム位置） */
  let su = null, sd = null;
  for (let a = 0; a < 200 && !su; a++) { const x = rng(rx+1, rx+Math.floor(rw/2)-1), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR) su={x,y}; }
  if (!su) su = { x: rx + 1, y: ry + 1 };
  map[su.y][su.x] = T.SU;
  for (let a = 0; a < 200 && !sd; a++) { const x = rng(rx+Math.floor(rw/2), rx+rw-2), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR && !(x===su.x&&y===su.y)) sd={x,y}; }
  if (!sd) sd = { x: rx + rw - 2, y: ry + rh - 2 };
  map[sd.y][sd.x] = T.SD;
  const mons = [];
  for (let i = 0; i < rng(5, 9) + depth; i++) {
    for (let a = 0; a < 40; a++) {
      const mx = rng(rx, rx + rw - 1), my = rng(ry, ry + rh - 1);
      if (map[my][mx] !== T.FLOOR || (mx === su.x && my === su.y) || (mx === sd.x && my === sd.y)) continue;
      if (mons.some(m => m.x === mx && m.y === my)) continue;
      mons.push(mkMon(depth, mx, my, 0.12, null, null, dungeonType, { existingMonsters: mons })); break;
    }
  }
  const items = [], traps = [], springs = [], bigboxes = [];
  const occ = mkOcc(items, mons, traps, springs, bigboxes);
  const rndFloor = () => { for (let a = 0; a < 80; a++) { const x = rng(rx, rx + rw - 1), y = rng(ry, ry + rh - 1); if (map[y][x] === T.FLOOR && !occ(x, y) && !(x === su.x && y === su.y) && !(x === sd.x && y === sd.y)) return [x, y]; } return null; };
  const _mdPick = buildUniPool(depth, dungeonType);
  for (let i = 0; i < rng(14, 22); i++) { const p = rndFloor(); if (p) { items.push(Object.assign(applyStdMods(_mdPick(), depth), { x: p[0], y: p[1] })); } }
  for (let i = 0; i < rng(6, 12) + depth; i++) { const p = rndFloor(); if (p) traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: p[0], y: p[1], revealed: false }); }
  for (let i = 0; i < rng(1, 3); i++) { const p = rndFloor(); if (p) springs.push(createSpring(p[0], p[1])); }
  for (let i = 0; i < rng(2, 4); i++) { const p = rndFloor(); if (p) { const bbt = pickBB([], dungeonType, depth); bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] }); } }
  const _mdMHRoom = tryGenerateFloorMonsterHouse({
    rooms, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType,
    chance: MONSTER_HOUSE_FLOOR_CHANCE.middleRoom,
  });
  const { visible, explored } = mkVis();
  return { map, rooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [], monsterHouseRoom: _mdMHRoom, waterItems: [], isBigRoom: true, floorType: "middleRoom" };
}

/* ===== MINI ROOM (超小型1部屋フロア) ===== */
export function genMiniRoom(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  /* 60×30マップでは12×8。名前どおり、階段以外が密集する小空間にする。 */
  const rw = Math.floor(MW * 0.20), rh = Math.floor(MH * 0.27);
  const rx = Math.floor((MW - rw) / 2), ry = Math.floor((MH - rh) / 2);
  for (let dy = 0; dy < rh; dy++)
    for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
  const room = { x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) };
  const rooms = [room];
  let su = null, sd = null;
  for (let a = 0; a < 200 && !su; a++) { const x = rng(rx+1, rx+Math.floor(rw/2)-1), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR) su={x,y}; }
  if (!su) su = { x: rx + 1, y: ry + 1 };
  map[su.y][su.x] = T.SU;
  for (let a = 0; a < 200 && !sd; a++) { const x = rng(rx+Math.floor(rw/2), rx+rw-2), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR && !(x===su.x&&y===su.y)) sd={x,y}; }
  if (!sd) sd = { x: rx + rw - 2, y: ry + rh - 2 };
  map[sd.y][sd.x] = T.SD;
  const mons = [];
  for (let i = 0; i < rng(3, 5) + Math.floor(depth / 2); i++) {
    for (let a = 0; a < 40; a++) {
      const mx = rng(rx, rx + rw - 1), my = rng(ry, ry + rh - 1);
      if (map[my][mx] !== T.FLOOR || (mx === su.x && my === su.y) || (mx === sd.x && my === sd.y)) continue;
      if (mons.some(m => m.x === mx && m.y === my)) continue;
      mons.push(mkMon(depth, mx, my, 0.12, null, null, dungeonType, { existingMonsters: mons })); break;
    }
  }
  const items = [], traps = [], springs = [], bigboxes = [];
  const occ = mkOcc(items, mons, traps, springs, bigboxes);
  const rndFloor = () => { for (let a = 0; a < 80; a++) { const x = rng(rx, rx + rw - 1), y = rng(ry, ry + rh - 1); if (map[y][x] === T.FLOOR && !occ(x, y) && !(x === su.x && y === su.y) && !(x === sd.x && y === sd.y)) return [x, y]; } return null; };
  const _mnPick = buildUniPool(depth, dungeonType);
  for (let i = 0; i < rng(7, 13); i++) { const p = rndFloor(); if (p) { items.push(Object.assign(applyStdMods(_mnPick(), depth), { x: p[0], y: p[1] })); } }
  for (let i = 0; i < rng(3, 6) + Math.floor(depth / 2); i++) { const p = rndFloor(); if (p) traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: p[0], y: p[1], revealed: false }); }
  if (Math.random() < 0.5) { const p = rndFloor(); if (p) springs.push(createSpring(p[0], p[1])); }
  for (let i = 0; i < rng(1, 2); i++) { const p = rndFloor(); if (p) { const bbt = pickBB([], dungeonType, depth); bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] }); } }
  const _mnMHRoom = tryGenerateFloorMonsterHouse({
    rooms, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType,
    chance: MONSTER_HOUSE_FLOOR_CHANCE.miniRoom,
  });
  const { visible, explored } = mkVis();
  return { map, rooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [], monsterHouseRoom: _mnMHRoom, waterItems: [], isBigRoom: true, floorType: "miniRoom" };
}

/* ===== SHOPPING MALL (複数店舗フロア) ===== */
function genShoppingMall(depth, dungeonType = null, _retries = 0) {
  /* 3列×2行のグリッドに部屋を配置 */
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rooms = [];
  const COLS = 3, ROWS = 2;
  const cellW = Math.floor(MW / COLS), cellH = Math.floor(MH / ROWS);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const rw = rng(4, Math.min(8, cellW - 4)), rh = rng(3, Math.min(6, cellH - 4));
      const rx = col * cellW + Math.floor((cellW - rw) / 2);
      const ry = row * cellH + Math.floor((cellH - rh) / 2);
      if (rx < 1 || ry < 1 || rx + rw >= MW - 1 || ry + rh >= MH - 1) { rooms.push(null); continue; }
      for (let dy = 0; dy < rh; dy++)
        for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
      rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) });
    }
  }
  const validRooms = rooms.filter(Boolean);
  if (validRooms.length < 2) {
    if (_retries > 10) return genBigRoom(depth, dungeonType);
    return genShoppingMall(depth, dungeonType, _retries + 1);
  }
  /* 水平・垂直廊下で隣接セルを接続 */
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS - 1; col++) {
      const a = rooms[row * COLS + col], b = rooms[row * COLS + col + 1];
      if (!a || !b) continue;
      let x = a.cx, y = a.cy;
      while (x !== b.cx) { map[y][x] = T.FLOOR; x += x < b.cx ? 1 : -1; }
      while (y !== b.cy) { map[y][x] = T.FLOOR; y += y < b.cy ? 1 : -1; }
    }
  }
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < ROWS - 1; row++) {
      const a = rooms[row * COLS + col], b = rooms[(row + 1) * COLS + col];
      if (!a || !b) continue;
      let x = a.cx, y = a.cy;
      while (y !== b.cy) { map[y][x] = T.FLOOR; y += y < b.cy ? 1 : -1; }
      while (x !== b.cx) { map[y][x] = T.FLOOR; x += x < b.cx ? 1 : -1; }
    }
  }
  const mons = [], items = [], traps = [], springs = [], bigboxes = [];
  /* 階段は廊下上（最初の有効部屋の外）に配置。fr.x-1/lr.x+lr.w で部屋に隣接させる */
  const fr = validRooms[0], lr = validRooms[validRooms.length - 1];
  const su = { x: clamp(fr.x - 1, 1, MW - 2), y: fr.cy };
  map[su.y][su.x] = T.SU;
  const sd = { x: clamp(lr.x + lr.w, 1, MW - 2), y: lr.cy };
  map[sd.y][sd.x] = T.SD;
  /* 各部屋をショップにセットアップ */
  const allShops = [];
  for (const room of validRooms) {
    allShops.push(setupShopRoom(room, map, depth, items, mons, dungeonType));
  }
  const shopData = allShops[0] || null;
  /* 廊下にモンスター・罠を少量配置（商品を置かないためアイテムモドキは除外） */
  const occ = mkOcc(items, mons, traps);
  const inAnyRoom = (x, y) => validRooms.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  for (let i = 0; i < rng(2, 4); i++) {
    for (let a = 0; a < 80; a++) {
      const mx = rng(1, MW - 2), my = rng(1, MH - 2);
      if (map[my][mx] !== T.FLOOR || occ(mx, my) || inAnyRoom(mx, my)) continue;
      mons.push(mkMon(depth, mx, my, 0.12, null, null, dungeonType, { excludeItemMimic: true, existingMonsters: mons })); break;
    }
  }
  for (let i = 0; i < rng(3, 6); i++) {
    for (let a = 0; a < 80; a++) {
      const tx = rng(1, MW - 2), ty = rng(1, MH - 2);
      if (map[ty][tx] !== T.FLOOR || occ(tx, ty) || inAnyRoom(tx, ty) || isNarrowPassage(map, tx, ty)) continue;
      traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: tx, y: ty, revealed: false }); break;
    }
  }
  const { visible, explored } = mkVis();
  return { map, rooms: validRooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd, visible, explored, shop: shopData, shops: allShops, hiddenRooms: [], monsterHouseRoom: null, waterItems: [], floorType: "shoppingMall" };
}

/* ===== SPIN FLOOR (完全独立部屋＋回転板移動) ===== */
function genSpinFloor(depth, dungeonType = null, _retries = 0) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rooms = [];
  const spinTrap = { name: '回転板', effect: 'spin', tile: 29, permanent: true };
  /* 独立した部屋を5〜7個ランダム配置（2タイルバッファ） */
  const roomCount = rng(5, 7);
  for (let attempt = 0; attempt < roomCount * 80 && rooms.length < roomCount; attempt++) {
    const rw = rng(4, 7), rh = rng(3, 5);
    const rx = rng(2, MW - rw - 2), ry = rng(2, MH - rh - 2);
    let ok = true;
    for (let dy = -2; dy <= rh + 1 && ok; dy++)
      for (let dx = -2; dx <= rw + 1 && ok; dx++) {
        const nx = rx + dx, ny = ry + dy;
        if (nx < 0 || nx >= MW || ny < 0 || ny >= MH) { ok = false; break; }
        if (map[ny][nx] !== T.WALL) { ok = false; break; }
      }
    if (!ok) continue;
    for (let dy = 0; dy < rh; dy++)
      for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
    rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) });
  }
  if (rooms.length < 2) {
    if (_retries > 10) return genBigRoom(depth, dungeonType);
    return genSpinFloor(depth, dungeonType, _retries + 1);
  }
  /* 階段は最初と最後の部屋 */
  const su = { x: rooms[0].cx, y: rooms[0].cy };
  map[su.y][su.x] = T.SU;
  const sd = { x: rooms[rooms.length - 1].cx, y: rooms[rooms.length - 1].cy };
  map[sd.y][sd.x] = T.SD;
  const mons = [], items = [], traps = [], springs = [], bigboxes = [];
  const occ = mkOcc(items, mons, traps, springs, bigboxes);
  let _spPick = null;
  for (const room of rooms) {
    const floorTiles = [];
    for (let dy = 0; dy < room.h; dy++)
      for (let dx = 0; dx < room.w; dx++) {
        const fx = room.x + dx, fy = room.y + dy;
        if (map[fy][fx] === T.FLOOR && !(fx === su.x && fy === su.y) && !(fx === sd.x && fy === sd.y)) floorTiles.push([fx, fy]);
      }
    if (floorTiles.length === 0) continue;
    /* 回転板を2〜3枚 */
    const spinCount = Math.min(rng(2, 3), floorTiles.length);
    let placed = 0;
    for (let a = 0; a < spinCount * 30 && placed < spinCount; a++) {
      const [tx, ty] = pick(floorTiles);
      if (occ(tx, ty)) continue;
      traps.push({ ...spinTrap, id: uid(), x: tx, y: ty, revealed: false });
      placed++;
    }
    /* アイテムを1〜4個 */
    if (!_spPick) _spPick = buildUniPool(depth, dungeonType);
    const itemCount = Math.min(rng(1, 4), floorTiles.length);
    let iPlaced = 0;
    for (let a = 0; a < itemCount * 30 && iPlaced < itemCount; a++) {
      const [ix, iy] = pick(floorTiles);
      if (occ(ix, iy)) continue;
      items.push(Object.assign(applyStdMods(_spPick(), depth), { x: ix, y: iy })); iPlaced++;
    }
    /* モンスターを1体 */
    for (let a = 0; a < 30; a++) {
      const [mx, my] = pick(floorTiles);
      if (occ(mx, my)) continue;
      mons.push(mkMon(depth, mx, my, 0.12, null, null, dungeonType, { existingMonsters: mons })); break;
    }
  }
  let _spMHRoom = null;
  if (depth > 0 && Math.random() < MONSTER_HOUSE_FLOOR_CHANCE.spinFloor) {
    const _spMHCands = rooms.filter((_, i) => i > 0 && i < rooms.length - 1);
    if (_spMHCands.length > 0) {
      _spMHRoom = pick(_spMHCands);
      genMonsterHouseContent(_spMHRoom, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType, getMonsterHouseGenerationOptions(dungeonType));
    }
  }
  const { visible, explored } = mkVis();
  return { map, rooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [], monsterHouseRoom: _spMHRoom, waterItems: [], isBigRoom: true, floorType: "spinFloor" };
}

/* ===== CORRIDOR FLOOR (迷路状廊下フロア) ===== */
export function genCorridorFloor(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));

  /* ── DFS完全迷路 ─────────────────────────────────────────────────────── */
  /* S=2: ノード座標 nodeX(c)=2+2c, nodeY(r)=2+2r
   * 隣接ノードの間に壁を1枚残す、細い廊下主体の古典的な迷路。 */
  const S = 2;
  const COLS = Math.floor((MW - 4) / S) + 1;
  const ROWS = Math.floor((MH - 4) / S) + 1;
  const nodeX = c => 2 + c * S;
  const nodeY = r => 2 + r * S;
  const DIRS4 = [[1,0],[-1,0],[0,1],[0,-1]];

  /* 再帰的バックトラッキング（完全迷路 = 袋小路・分岐・L字曲がりが豊富） */
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const sc = rng(0, COLS - 1), sr = rng(0, ROWS - 1);
  visited[sr][sc] = true;
  const stack = [[sc, sr]];
  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const unv = DIRS4.map(([dc,dr]) => [c+dc, r+dr])
      .filter(([nc,nr]) => nc>=0 && nc<COLS && nr>=0 && nr<ROWS && !visited[nr][nc]);
    if (unv.length) {
      const [nc, nr] = pick(unv);
      const x1=nodeX(c), y1=nodeY(r), x2=nodeX(nc), y2=nodeY(nr);
      if (y1===y2) { const a=Math.min(x1,x2),b=Math.max(x1,x2); for(let x=a;x<=b;x++) map[y1][x]=T.FLOOR; }
      else         { const a=Math.min(y1,y2),b=Math.max(y1,y2); for(let y=a;y<=b;y++) map[y][x1]=T.FLOOR; }
      visited[nr][nc] = true;
      stack.push([nc, nr]);
    } else { stack.pop(); }
  }

  /* 既存の壁を候補化してからループを追加。無効な重複開通を避ける。 */
  const loopEdges = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = nodeX(c), y = nodeY(r);
      if (c + 1 < COLS && map[y][x + 1] === T.WALL) loopEdges.push([x + 1, y]);
      if (r + 1 < ROWS && map[y + 1][x] === T.WALL) loopEdges.push([x, y + 1]);
    }
  }
  shuffle(loopEdges);
  for (const [x, y] of loopEdges.slice(0, Math.min(loopEdges.length, rng(10, 18)))) map[y][x] = T.FLOOR;

  /* ── 階段配置（左1/3 ↑・右1/3 ↓） ─────────────────────────────────── */
  const leftNC = [], rightNC = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = nodeX(c);
      if (x < MW / 3) leftNC.push([c, r]);
      else if (x > MW * 2 / 3) rightNC.push([c, r]);
    }
  }
  const [suC, suR] = pick(leftNC.length  ? leftNC  : [[0, 0]]);
  const [sdC, sdR] = pick(rightNC.length ? rightNC : [[COLS-1, ROWS-1]]);
  const suX=nodeX(suC), suY=nodeY(suR), sdX=nodeX(sdC), sdY=nodeY(sdR);
  map[suY][suX] = T.SU;
  map[sdY][sdX] = T.SD;
  const su = { x:suX, y:suY }, sd = { x:sdX, y:sdY };

  /* ── 行き止まりノード検出 ───────────────────────────────────────────── */
  /* 隣接ノードとの間の廊下タイル（中間 = (x+x2)/2）があるか確認 */
  const deadEnds = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (c===suC&&r===suR || c===sdC&&r===sdR) continue;
      let exits = 0;
      for (const [dc,dr] of DIRS4) {
        const nc=c+dc, nr=r+dr;
        if (nc<0||nc>=COLS||nr<0||nr>=ROWS) continue;
        const mx=(nodeX(c)+nodeX(nc))>>1, my=(nodeY(r)+nodeY(nr))>>1;
        if (map[my][mx]===T.FLOOR||map[my][mx]===T.SU||map[my][mx]===T.SD) exits++;
      }
      if (exits===1) deadEnds.push([c, r]);
    }
  }

  /* ── 階段周辺＋一部行き止まりにだけ小さな退避空間を配置 ──────────────── */
  /* 以前のように多数の3×3部屋を作らず、迷路の細い廊下を維持する。 */
  shuffle(deadEnds);
  const roomNodes = [[suC,suR],[sdC,sdR]];
  const pocketCount = rng(3, 5);
  for (const [nc, nr] of deadEnds) {
    if (roomNodes.some(([pc, pr]) => Math.abs(pc - nc) <= 1 && Math.abs(pr - nr) <= 1)) continue;
    roomNodes.push([nc, nr]);
    if (roomNodes.length >= pocketCount + 2) break;
  }
  const roomTiles = new Set();
  const rooms = [];
  for (let ri = 0; ri < roomNodes.length; ri++) {
    const [nc, nr] = roomNodes[ri];
    const cx=nodeX(nc), cy=nodeY(nr);
    /* 階段周辺・行き止まりの退避空間はすべて3×3にする。 */
    const radius = 1;
    for (let dy=-radius; dy<=radius; dy++) {
      for (let dx=-radius; dx<=radius; dx++) {
        const sx=cx+dx, sy=cy+dy;
        if (sx>=1&&sx<MW-1&&sy>=1&&sy<MH-1) {
          if (map[sy][sx]===T.WALL) map[sy][sx]=T.FLOOR;
          roomTiles.add(`${sx},${sy}`);
        }
      }
    }
    rooms.push({ x:cx-radius, y:cy-radius, w:radius * 2 + 1, h:radius * 2 + 1, cx, cy });
  }

  /* ── スポーン ──────────────────────────────────────────────────────── */
  const corTiles = [];
  for (let y=0;y<MH;y++) for (let x=0;x<MW;x++) if (map[y][x]===T.FLOOR) corTiles.push([x,y]);
  const roomTileList = corTiles.filter(([x,y]) => roomTiles.has(`${x},${y}`));
  const mons=[],items=[],traps=[],springs=[],bigboxes=[];
  const _corPick = buildUniPool(depth, dungeonType);
  const occ = mkOcc(items,mons,traps,springs,bigboxes);
  const notSt = (x,y) => !(x===su.x&&y===su.y)&&!(x===sd.x&&y===sd.y);
  /* モンスター・アイテムは廊下全体に配置 */
  const rndCor  = ()=>{ for(let a=0;a<60;a++){const[x,y]=pick(corTiles);if(!occ(x,y)&&notSt(x,y))return[x,y];}return null;};
  /* 罠・泉・大箱・階段は小部屋内にのみ配置 */
  const rndRoom = ()=>{ for(let a=0;a<120;a++){const[x,y]=pick(roomTileList);if(!occ(x,y)&&notSt(x,y))return[x,y];}return null;};
  for(let i=0;i<rng(6,10)+depth;i++){const p=rndCor();if(p)mons.push(mkMon(depth,p[0],p[1],0.12,null,null,dungeonType,{ existingMonsters: mons }));}
  for(let i=0;i<rng(8,14)+depth;i++){const p=rndCor();if(p){items.push(Object.assign(applyStdMods(_corPick(), depth), { x:p[0], y:p[1] }));}}
  for(let i=0;i<rng(4,8)+depth;i++){const p=rndRoom();if(p)traps.push({...pickTrapFor(depth, dungeonType),id:uid(),x:p[0],y:p[1],revealed:false});}
  for(let i=0;i<rng(1,3);i++){const p=rndRoom();if(p)springs.push(createSpring(p[0],p[1]));}
  for(let i=0;i<rng(1,2);i++){const p=rndRoom();if(p){const bbt=pickBB([], dungeonType, depth);bigboxes.push({id:uid(),x:p[0],y:p[1],tile:TI.BIGBOX,kind:bbt.kind,name:bbt.name,capacity:bbt.cap(),contents:[]});}}
  const { visible, explored } = mkVis();
  return { map, rooms, monsters:mons, items, traps, springs, bigboxes, stairUp:su, stairDown:sd, visible, explored, shop:null, hiddenRooms:[], monsterHouseRoom:null, waterItems:[], floorType:"corridorFloor" };
}

/* ===== GRID ROOM (格子状壁の大部屋) ===== */
export function genGridRoom(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rx = 2, ry = 2, rw = MW - 4, rh = MH - 4;
  for (let dy = 0; dy < rh; dy++)
    for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
  /* 格子状に柱を配置（通路1マス・壁1マスの交互配置） */
  for (let gy = ry + 1; gy < ry + rh - 1; gy += 2)
    for (let gx = rx + 1; gx < rx + rw - 1; gx += 2)
      map[gy][gx] = T.WALL;
  const room = { x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) };
  const rooms = [room];
  /* 階段：左半分にSU、右半分にSD（ランダム位置、格子の柱を避ける） */
  let su = null, sd = null;
  for (let a = 0; a < 200 && !su; a++) { const x = rng(rx+1, rx+Math.floor(rw/2)-1), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR) su={x,y}; }
  if (!su) su = { x: rx + 1, y: ry + 1 };
  map[su.y][su.x] = T.SU;
  for (let a = 0; a < 200 && !sd; a++) { const x = rng(rx+Math.floor(rw/2), rx+rw-2), y = rng(ry+1, ry+rh-2); if (map[y][x]===T.FLOOR && !(x===su.x&&y===su.y)) sd={x,y}; }
  if (!sd) sd = { x: rx + rw - 2, y: ry + rh - 2 };
  map[sd.y][sd.x] = T.SD;
  const mons = [], items = [], traps = [], springs = [], bigboxes = [];
  const occ = mkOcc(items, mons, traps, springs, bigboxes);
  const rndFloor = () => { for (let a = 0; a < 100; a++) { const x = rng(rx, rx + rw - 1), y = rng(ry, ry + rh - 1); if (map[y][x] === T.FLOOR && !occ(x, y) && !(x === su.x && y === su.y) && !(x === sd.x && y === sd.y)) return [x, y]; } return null; };
  for (let i = 0; i < rng(8, 13) + depth; i++) { const p = rndFloor(); if (p) mons.push(mkMon(depth, p[0], p[1], 0.12, null, null, dungeonType, { existingMonsters: mons })); }
  const _grPick = buildUniPool(depth, dungeonType);
  for (let i = 0; i < rng(16, 24); i++) { const p = rndFloor(); if (p) { items.push(Object.assign(applyStdMods(_grPick(), depth), { x: p[0], y: p[1] })); } }
  /* 格子の柱に埋まるアイテムは稀にだけ配置する。 */
  if (Math.random() < 0.15) genWallItems(map, depth, items, new Set(), 1, dungeonType);
  for (let i = 0; i < rng(12, 18) + depth; i++) { const p = rndFloor(); if (p) traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: p[0], y: p[1], revealed: false }); }
  for (let i = 0; i < rng(2, 4); i++) { const p = rndFloor(); if (p) springs.push(createSpring(p[0], p[1])); }
  for (let i = 0; i < rng(2, 4); i++) { const p = rndFloor(); if (p) { const bbt = pickBB([], dungeonType, depth); bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] }); } }
  const _grMHRoom = tryGenerateFloorMonsterHouse({
    rooms, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType,
    chance: MONSTER_HOUSE_FLOOR_CHANCE.gridRoom,
  });
  const { visible, explored } = mkVis();
  return { map, rooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [], monsterHouseRoom: _grMHRoom, waterItems: [], isBigRoom: true, floorType: "gridRoom" };
}


/* ===== RING CORRIDOR FLOOR (環状回廊の間) ===== */
function genRingCorridorFloor(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));

  /* 3つの同心矩形廊下 */
  const RINGS = [
    { x1: 2,  y1: 2,  x2: MW-3,  y2: MH-3  },  // 外周
    { x1: 9,  y1: 6,  x2: MW-10, y2: MH-7  },  // 中周
    { x1: 18, y1: 11, x2: MW-19, y2: MH-12 },  // 内周
  ];

  for (const { x1, y1, x2, y2 } of RINGS) {
    if (x2 <= x1 || y2 <= y1) continue;
    for (let x = x1; x <= x2; x++) { map[y1][x] = T.FLOOR; map[y2][x] = T.FLOOR; }
    for (let y = y1+1; y < y2; y++) { map[y][x1] = T.FLOOR; map[y][x2] = T.FLOOR; }
  }

  /* リング間の接続通路 ＋ 内側端点（ポケット生成用）を収集 */
  const carveV = (x, ya, yb) => { const a=Math.min(ya,yb), b=Math.max(ya,yb); for(let y=a;y<=b;y++) map[y][x]=T.FLOOR; };
  const carveH = (y, xa, xb) => { const a=Math.min(xa,xb), b=Math.max(xa,xb); for(let x=a;x<=b;x++) map[y][x]=T.FLOOR; };
  const pocketCenters = []; // 9×9ポケットの中心座標一覧

  /* 外周⟺中周：上下各2本・左右各1本。内側端点=中周との合流点 */
  for (let i = 0; i < 2; i++) { const cx=rng(RINGS[1].x1+1, RINGS[1].x2-1); carveV(cx, RINGS[0].y1, RINGS[1].y1); pocketCenters.push([cx, RINGS[1].y1]); }
  for (let i = 0; i < 2; i++) { const cx=rng(RINGS[1].x1+1, RINGS[1].x2-1); carveV(cx, RINGS[1].y2, RINGS[0].y2); pocketCenters.push([cx, RINGS[1].y2]); }
  { const cy=rng(RINGS[1].y1+1, RINGS[1].y2-1); carveH(cy, RINGS[0].x1, RINGS[1].x1); pocketCenters.push([RINGS[1].x1, cy]); }
  { const cy=rng(RINGS[1].y1+1, RINGS[1].y2-1); carveH(cy, RINGS[1].x2, RINGS[0].x2); pocketCenters.push([RINGS[1].x2, cy]); }

  /* 中周⟺内周：上下各2本・左右各1本。内側端点=内周との合流点 */
  for (let i = 0; i < 2; i++) { const cx=rng(RINGS[2].x1+1, RINGS[2].x2-1); carveV(cx, RINGS[1].y1, RINGS[2].y1); pocketCenters.push([cx, RINGS[2].y1]); }
  for (let i = 0; i < 2; i++) { const cx=rng(RINGS[2].x1+1, RINGS[2].x2-1); carveV(cx, RINGS[2].y2, RINGS[1].y2); pocketCenters.push([cx, RINGS[2].y2]); }
  { const cy=rng(RINGS[2].y1+1, RINGS[2].y2-1); carveH(cy, RINGS[1].x1, RINGS[2].x1); pocketCenters.push([RINGS[2].x1, cy]); }
  { const cy=rng(RINGS[2].y1+1, RINGS[2].y2-1); carveH(cy, RINGS[2].x2, RINGS[1].x2); pocketCenters.push([RINGS[2].x2, cy]); }

  /* 階段：SU=外周ランダム位置, SD=内周ランダム位置 */
  const collectRingTiles = ({ x1, y1, x2, y2 }) => {
    const t = [];
    for (let x = x1; x <= x2; x++) {
      if (map[y1][x] === T.FLOOR) t.push([x, y1]);
      if (y2 !== y1 && map[y2][x] === T.FLOOR) t.push([x, y2]);
    }
    for (let y = y1+1; y < y2; y++) {
      if (map[y][x1] === T.FLOOR) t.push([x1, y]);
      if (x2 !== x1 && map[y][x2] === T.FLOOR) t.push([x2, y]);
    }
    return t;
  };
  const outerTiles = collectRingTiles(RINGS[0]);
  const innerTiles = collectRingTiles(RINGS[2]);
  const [suX, suY] = pick(outerTiles.length ? outerTiles : [[RINGS[0].x1, RINGS[0].y1]]);
  const [sdX, sdY] = pick(innerTiles.length ? innerTiles : [[RINGS[2].x1, RINGS[2].y1]]);

  /* 階段周辺もポケットリストに追加 */
  pocketCenters.push([suX, suY], [sdX, sdY]);

  /* ── 9×9のポケット空間を生成（部屋扱いなし、罠専用配置ゾーン） ── */
  const pocketTileSet = new Set();
  for (const [cx, cy] of pocketCenters) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const px = cx + dx, py = cy + dy;
        if (px >= 1 && px < MW-1 && py >= 1 && py < MH-1) {
          map[py][px] = T.FLOOR;
          pocketTileSet.add(`${px},${py}`);
        }
      }
    }
  }

  /* 階段をポケット生成後に配置（T.FLOORを上書き） */
  map[suY][suX] = T.SU; map[sdY][sdX] = T.SD;
  const su = { x: suX, y: suY }, sd = { x: sdX, y: sdY };

  const rooms = [
    { x: suX-1, y: suY-1, w: 3, h: 3, cx: suX, cy: suY },
    { x: sdX-1, y: sdY-1, w: 3, h: 3, cx: sdX, cy: sdY },
  ];

  /* 全床タイル（モンスター・アイテム配置用） */
  const corTiles = [];
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++)
      if (map[y][x] === T.FLOOR) corTiles.push([x, y]);

  /* ポケット内タイル（罠配置専用） */
  const pocketTilesArr = [...pocketTileSet]
    .map(k => k.split(',').map(Number))
    .filter(([x,y]) => map[y][x] === T.FLOOR);

  const mons = [], items = [], traps = [], springs = [], bigboxes = [];
  const _ringPick = buildUniPool(depth, dungeonType);
  const occ = mkOcc(items, mons, traps, springs, bigboxes);
  const rndCor   = () => { for(let a=0;a<60;a++){const[x,y]=pick(corTiles);if(!occ(x,y)&&!(x===su.x&&y===su.y)&&!(x===sd.x&&y===sd.y))return[x,y];}return null; };
  /* 罠はポケット空間にのみ配置 */
  const rndPocket = () => {
    if (!pocketTilesArr.length) return null;
    for(let a=0;a<120;a++){const[x,y]=pick(pocketTilesArr);if(!occ(x,y)&&!(x===su.x&&y===su.y)&&!(x===sd.x&&y===sd.y))return[x,y];}
    return null;
  };

  for(let i=0;i<rng(5,9)+depth;i++){const p=rndCor();if(p)mons.push(mkMon(depth,p[0],p[1],0.12,null,null,dungeonType,{ existingMonsters: mons }));}
  for(let i=0;i<rng(8,14)+depth;i++){const p=rndCor();if(p){items.push(Object.assign(applyStdMods(_ringPick(), depth), { x:p[0], y:p[1] }));}}
  for(let i=0;i<rng(4,8)+depth;i++){const p=rndPocket();if(p)traps.push({...pickTrapFor(depth, dungeonType),id:uid(),x:p[0],y:p[1],revealed:false});}
  for(let i=0;i<rng(1,2);i++){const p=rndCor();if(p)springs.push(createSpring(p[0],p[1]));}
  const { visible, explored } = mkVis();
  return { map, rooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [], monsterHouseRoom: null, waterItems: [], floorType: "ringCorridorFloor" };
}

/* ===== CAVE FLOOR (洞窟の間) ===== */
function genCaveFloor(depth, dungeonType = null) {
  let map, mainTiles;

  for (let attempt = 0; attempt < 5; attempt++) {
    map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));

    /* 初期配置（内側のみ、境界はWALL固定） */
    for (let y = 1; y < MH-1; y++)
      for (let x = 1; x < MW-1; x++)
        if (Math.random() < 0.44) map[y][x] = T.FLOOR;

    /* セルオートマトン4回：5個以上の隣接フロアがあればフロア */
    for (let iter = 0; iter < 4; iter++) {
      const tmp = map.map(r => [...r]);
      for (let y = 1; y < MH-1; y++) {
        for (let x = 1; x < MW-1; x++) {
          let f = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++)
              if ((dx||dy) && map[y+dy]?.[x+dx] === T.FLOOR) f++;
          tmp[y][x] = f >= 5 ? T.FLOOR : T.WALL;
        }
      }
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) map[y][x] = tmp[y][x];
    }

    /* 最大連結成分を抽出 */
    const seen = new Uint8Array(MW * MH);
    let best = [];
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const idx = y*MW+x;
        if (map[y][x] !== T.FLOOR || seen[idx]) continue;
        const comp = [], stk = [[x, y]];
        while (stk.length) {
          const [cx, cy] = stk.pop();
          const ci = cy*MW+cx;
          if (cx<0||cx>=MW||cy<0||cy>=MH||seen[ci]||map[cy][cx]!==T.FLOOR) continue;
          seen[ci] = 1; comp.push([cx, cy]);
          stk.push([cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]);
        }
        if (comp.length > best.length) best = comp;
      }
    }

    /* 連結成分外をWALLに */
    const flSet = new Set(best.map(([x,y]) => y*MW+x));
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++)
        if (map[y][x] === T.FLOOR && !flSet.has(y*MW+x)) map[y][x] = T.WALL;

    mainTiles = best;
    if (mainTiles.length >= 280) break;
  }

  if (!mainTiles || mainTiles.length < 50) return genBigRoom(depth, dungeonType); // フォールバック

  /* 階段配置：左40%にSU、右40%にSD */
  const lt = mainTiles.filter(([x]) => x < MW * 0.4);
  const rt = mainTiles.filter(([x]) => x > MW * 0.6);
  const [suX, suY] = pick(lt.length ? lt : mainTiles);
  let sdCandidate = null;
  if (rt.length) { for(let a=0;a<100;a++){const[x,y]=pick(rt);if(x!==suX||y!==suY){sdCandidate=[x,y];break;}} }
  if (!sdCandidate) { const f=mainTiles.filter(([x,y])=>!(x===suX&&y===suY)); sdCandidate=pick(f.length?f:mainTiles); }
  const [sdX, sdY] = sdCandidate;
  map[suY][suX] = T.SU; map[sdY][sdX] = T.SD;
  const su = { x: suX, y: suY }, sd = { x: sdX, y: sdY };

  const corTiles = mainTiles.filter(([x,y]) => !(x===su.x&&y===su.y) && !(x===sd.x&&y===sd.y));
  const rooms = [
    { x: suX-1, y: suY-1, w: 3, h: 3, cx: suX, cy: suY },
    { x: sdX-1, y: sdY-1, w: 3, h: 3, cx: sdX, cy: sdY },
  ];

  const mons = [], items = [], traps = [], springs = [], bigboxes = [];
  const occ = mkOcc(items, mons, traps, springs, bigboxes);
  const rndCor = () => { for(let a=0;a<80;a++){const[x,y]=pick(corTiles);if(!occ(x,y))return[x,y];}return null; };
  const rndCorWide = () => { for(let a=0;a<160;a++){const[x,y]=pick(corTiles);if(!occ(x,y)&&!isNarrowPassage(map,x,y))return[x,y];}return null; };
  for(let i=0;i<rng(6,11)+depth;i++){const p=rndCor();if(p)mons.push(mkMon(depth,p[0],p[1],0.12,null,null,dungeonType,{ existingMonsters: mons }));}
  const _cvPick = buildUniPool(depth, dungeonType);
  for(let i=0;i<rng(12,20)+depth;i++){const p=rndCor();if(p){items.push(Object.assign(applyStdMods(_cvPick(),depth),{x:p[0],y:p[1]}));}}
  for(let i=0;i<rng(5,10)+depth;i++){const p=rndCorWide();if(p)traps.push({...pickTrapFor(depth, dungeonType),id:uid(),x:p[0],y:p[1],revealed:false});}
  for(let i=0;i<rng(1,3);i++){const p=rndCor();if(p)springs.push(createSpring(p[0],p[1]));}
  const { visible, explored } = mkVis();
  return { map, rooms, monsters: mons, items, traps, springs, bigboxes, stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [], monsterHouseRoom: null, waterItems: [], floorType: "caveFloor" };
}

function paintDry(map, x, y) {
  if (y > 0 && y < MH - 1 && x > 0 && x < MW - 1 && map[y][x] !== T.WALL) map[y][x] = T.FLOOR;
}
function carveDryL(map, x1, y1, x2, y2) {
  const xA = Math.min(x1, x2), xB = Math.max(x1, x2);
  const yA = Math.min(y1, y2), yB = Math.max(y1, y2);
  for (let x = xA; x <= xB; x++) paintDry(map, x, y1);
  for (let y = yA; y <= yB; y++) paintDry(map, x2, y);
}
function islandHits(a, b, pad = 2) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

/* ===== 水浸しフロア ===== */
export function genFloodedFloor(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rx = 2, ry = 2, rw = MW - 4, rh = MH - 4;
  fillRect(map, rx, ry, rw, rh, T.WATER);
  const islands = [];
  const addIsland = (ix, iy, iw, ih) => {
    const next = { x: ix, y: iy, w: iw, h: ih, cx: ix + Math.floor(iw / 2), cy: iy + Math.floor(ih / 2) };
    if (ix < rx + 1 || iy < ry + 1 || ix + iw > rx + rw - 1 || iy + ih > ry + rh - 1) return null;
    if (islands.some((other) => islandHits(next, other))) return null;
    fillRect(map, ix, iy, iw, ih, T.FLOOR);
    islands.push(next);
    return next;
  };
  const startY = rng(ry + 3, ry + 8);
  const endY = rng(ry + rh - 9, ry + rh - 5);
  const start = addIsland(rx + 1, startY, rng(3, 5), rng(3, 4));
  const end = addIsland(rx + rw - 6, endY, rng(3, 5), rng(3, 4));
  const midLow = addIsland(rx + 16, ry + rh - 8, rng(3, 5), rng(3, 4));
  const midHigh = addIsland(rx + 34, ry + 3, rng(3, 5), rng(3, 4));
  const midHub = addIsland(rx + 24, ry + Math.floor(rh / 2) - 2, rng(3, 4), rng(3, 4));
  for (let n = 0; n < 12 && islands.length < 14; n++) {
    addIsland(
      rng(rx + 4, rx + rw - 8),
      rng(ry + 3, ry + rh - 7),
      rng(2, 4),
      rng(2, 4),
    );
  }
  const connectChain = (chain) => {
    for (let i = 0; i < chain.length - 1; i++) {
      carveDryL(map, chain[i].cx, chain[i].cy, chain[i + 1].cx, chain[i + 1].cy);
    }
  };
  const lowRoute = [start, midLow, end].filter(Boolean);
  const highRoute = [start, midHigh, end].filter(Boolean);
  const hubRoute = [midLow, midHub, midHigh].filter(Boolean);
  connectChain(lowRoute);
  connectChain(highRoute);
  if (hubRoute.length >= 2) connectChain(hubRoute);
  const routed = new Set([...lowRoute, ...highRoute, ...hubRoute]);
  const extras = islands.filter((island) => !routed.has(island));
  for (const island of extras) {
    const ranked = [...routed].sort((a, b) =>
      (Math.abs(island.cx - a.cx) + Math.abs(island.cy - a.cy)) -
      (Math.abs(island.cx - b.cx) + Math.abs(island.cy - b.cy)),
    );
    if (ranked[0]) carveDryL(map, island.cx, island.cy, ranked[0].cx, ranked[0].cy);
    if (ranked[1] && Math.random() < 0.6) {
      carveDryL(map, island.cx, island.cy, ranked[1].cx, ranked[1].cy);
    }
  }
  const dryCell = (x, y) => {
    const t = map[y]?.[x];
    return t === T.FLOOR || t === T.SU || t === T.SD;
  };
  const isolated = [];
  for (let n = 0; n < 24 && isolated.length < 2; n++) {
    const iw = rng(2, 4), ih = rng(2, 4);
    const ix = rng(rx + 3, rx + rw - iw - 3);
    const iy = rng(ry + 3, ry + rh - ih - 3);
    let clear = true;
    for (let y = iy - 2; y < iy + ih + 2 && clear; y++) {
      for (let x = ix - 2; x < ix + iw + 2 && clear; x++) {
        if (dryCell(x, y)) clear = false;
      }
    }
    if (!clear) continue;
    const isle = addIsland(ix, iy, iw, ih);
    if (isle) isolated.push(isle);
  }
  if (isolated.length === 0) {
    outerIso:
    for (let y = ry + 2; y < ry + rh - 4; y++) {
      for (let x = rx + 2; x < rx + rw - 4; x++) {
        let clear = true;
        for (let yy = y - 2; yy < y + 4 && clear; yy++) {
          for (let xx = x - 2; xx < x + 4 && clear; xx++) {
            if (dryCell(xx, yy)) clear = false;
          }
        }
        if (!clear) continue;
        const isle = addIsland(x, y, 2, 2);
        if (isle) {
          isolated.push(isle);
          break outerIso;
        }
      }
    }
  }
  const su = { x: start?.cx ?? rx + 2, y: start?.cy ?? ry + 4 };
  const sd = { x: end?.cx ?? rx + rw - 3, y: end?.cy ?? ry + rh - 5 };
  map[su.y][su.x] = T.SU;
  map[sd.y][sd.x] = T.SD;
  const rooms = [{ x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) }];
  const dryTiles = [], waterTiles = [], islandTiles = [];
  for (let y = ry; y < ry + rh; y++) {
    for (let x = rx; x < rx + rw; x++) {
      if ((x === su.x && y === su.y) || (x === sd.x && y === sd.y)) continue;
      if (map[y][x] === T.FLOOR) dryTiles.push([x, y]);
      else if (map[y][x] === T.WATER) waterTiles.push([x, y]);
    }
  }
  for (const island of islands) {
    for (let y = island.y; y < island.y + island.h; y++)
      for (let x = island.x; x < island.x + island.w; x++)
        if (map[y][x] === T.FLOOR) islandTiles.push([x, y]);
  }
  const mons = [], items = [], traps = [], springs = [], bigboxes = [];
  const altars = [];
  const gachaMachines = [];
  const occ = mkOcc(items, mons, traps, springs, bigboxes, altars, gachaMachines);
  const rnd = (pool) => {
    for (let a = 0; a < 80; a++) {
      const p = pick(pool);
      if (p && !occ(p[0], p[1])) return p;
    }
    return null;
  };
  const lootPick = buildUniPool(depth, dungeonType);
  for (const island of isolated) {
    const spots = [];
    for (let y = island.y; y < island.y + island.h; y++) {
      for (let x = island.x; x < island.x + island.w; x++) {
        if (map[y][x] !== T.FLOOR) continue;
        if ((x === su.x && y === su.y) || (x === sd.x && y === sd.y)) continue;
        spots.push([x, y]);
      }
    }
    const p = spots.length ? pick(spots) : null;
    if (!p) continue;
    const kind = pick(["item", "item", "item", "bigbox", "bigbox", "spring", "altar", "gacha"]);
    if (kind === "item") {
      const it = pickRareItem(depth, dungeonType) || lootPick();
      items.push(Object.assign(applyStdMods({ ...it }, depth), { x: p[0], y: p[1] }));
    } else if (kind === "bigbox") {
      const bbt = pickBB([], dungeonType, depth);
      bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
    } else if (kind === "spring") {
      springs.push(createSpring(p[0], p[1]));
    } else if (kind === "altar") {
      altars.push(makeAltar(p[0], p[1]));
    } else {
      gachaMachines.push({
        id: uid(), x: p[0], y: p[1], tile: TI.GACHA,
        type: "gacha", kind: "gacha_machine", name: "ガチャマシーン", box: createGachaBox(),
      });
    }
  }
  for (let i = 0; i < rng(4, 7) + Math.floor(depth / 2); i++) {
    const p = rnd(dryTiles);
    if (p) mons.push(mkMon(depth, p[0], p[1], 0.12, map, springs, dungeonType, { existingMonsters: mons }));
  }
  for (let i = 0; i < rng(3, 6) + Math.floor(depth / 3); i++) {
    const p = rnd(waterTiles);
    const pickedWaterMonster = pickFloodedWaterMonsterDef(depth, dungeonType, { existingMonsters: mons });
    if (!p || !pickedWaterMonster) continue;
    mons.push(makeMonsterFromBase(
      pickedWaterMonster.base,
      pickedWaterMonster.spawnLevel,
      p[0],
      p[1],
      { dormant: Math.random() < 0.12 },
    ));
  }
  const itemTiles = islandTiles.length ? islandTiles : dryTiles;
  for (let i = 0; i < rng(8, 14); i++) {
    const p = rnd(Math.random() < 0.75 ? itemTiles : dryTiles);
    if (p) items.push(Object.assign(applyStdMods(lootPick(), depth), { x: p[0], y: p[1] }));
  }
  const trapTiles = dryTiles.filter(([x, y]) => !isNarrowPassage(map, x, y));
  for (let i = 0; i < rng(3, 6) + Math.floor(depth / 2); i++) {
    const p = rnd(trapTiles);
    if (p) traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: p[0], y: p[1], revealed: false });
  }
  for (let i = 0; i < rng(1, 2); i++) {
    const p = rnd(dryTiles);
    if (p) springs.push(createSpring(p[0], p[1]));
  }
  for (let i = 0; i < rng(1, 3); i++) {
    const p = rnd(itemTiles);
    if (!p) continue;
    const bbt = pickBB([], dungeonType, depth);
    bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
  }
  const dryWalk = (tile) => tile === T.FLOOR || tile === T.SU || tile === T.SD;
  const reachable = new Set([`${su.x},${su.y}`]);
  const rq = [{ x: su.x, y: su.y }];
  while (rq.length) {
    const cur = rq.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (reachable.has(key) || !dryWalk(map[ny]?.[nx])) continue;
      reachable.add(key);
      rq.push({ x: nx, y: ny });
    }
  }
  const rewardAt = (x, y) =>
    items.some((it) => it.x === x && it.y === y) ||
    bigboxes.some((box) => box.x === x && box.y === y) ||
    springs.some((sp) => sp.x === x && sp.y === y) ||
    altars.some((al) => al.x === x && al.y === y) ||
    gachaMachines.some((g) => g.x === x && g.y === y);
  const leftover = [];
  const leftoverUsed = new Set();
  for (let y = ry; y < ry + rh; y++) {
    for (let x = rx; x < rx + rw; x++) {
      if (!dryWalk(map[y][x]) || reachable.has(`${x},${y}`)) continue;
      leftover.push([x, y]);
    }
  }
  for (const [sx, sy] of leftover) {
    const key0 = `${sx},${sy}`;
    if (leftoverUsed.has(key0)) continue;
    const cells = [];
    const lq = [[sx, sy]];
    leftoverUsed.add(key0);
    while (lq.length) {
      const [cx, cy] = lq.pop();
      cells.push([cx, cy]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        const nkey = `${nx},${ny}`;
        if (leftoverUsed.has(nkey) || !leftover.some(([x, y]) => x === nx && y === ny)) continue;
        leftoverUsed.add(nkey);
        lq.push([nx, ny]);
      }
    }
    if (cells.some(([x, y]) => rewardAt(x, y))) continue;
    const p = cells.find(([x, y]) => !occ(x, y));
    if (!p) continue;
    items.push({ name: "金貨", type: "gold", value: rng(100, 220), tile: 22, id: uid(), x: p[0], y: p[1] });
  }
  const { visible, explored } = mkVis();
  return {
    map, rooms, monsters: mons, items, traps, springs, bigboxes,
    stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [],
    monsterHouseRoom: null, waterItems: [], altars, gachaMachines,
    isBigRoom: true, floorType: "floodedFloor",
  };
}

/* ===== 二翼フロア ===== */
export function genTwinWingFloor(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const midX = Math.floor(MW / 2);
  const leftRooms = [
    { x: 2, y: 2, w: 14, h: 12, cx: 9, cy: 8 },
    { x: 5, y: 16, w: 16, h: 11, cx: 13, cy: 21 },
  ];
  const rightRooms = [
    { x: midX + 3, y: 3, w: 14, h: 11, cx: midX + 10, cy: 8 },
    { x: midX + 6, y: 16, w: 18, h: 11, cx: midX + 15, cy: 21 },
  ];
  for (const r of [...leftRooms, ...rightRooms]) fillRect(map, r.x, r.y, r.w, r.h, T.FLOOR);
  carveL(map, leftRooms[0].cx, leftRooms[0].cy, leftRooms[1].cx, leftRooms[1].cy);
  carveL(map, rightRooms[0].cx, rightRooms[0].cy, rightRooms[1].cx, rightRooms[1].cy);
  const wingPair = Math.random() < 0.5
    ? [leftRooms[0], rightRooms[0]]
    : [leftRooms[1], rightRooms[1]];
  const gapY = rng(
    Math.max(wingPair[0].y + 1, wingPair[1].y + 1),
    Math.min(wingPair[0].y + wingPair[0].h - 2, wingPair[1].y + wingPair[1].h - 2),
  );
  for (let x = wingPair[0].x + wingPair[0].w - 1; x <= wingPair[1].x; x++) map[gapY][x] = T.FLOOR;
  const su = { x: leftRooms[0].x + 1, y: leftRooms[0].cy };
  const sd = { x: rightRooms[1].x + rightRooms[1].w - 2, y: rightRooms[1].cy };
  map[su.y][su.x] = T.SU;
  map[sd.y][sd.x] = T.SD;
  const rooms = [...leftRooms, ...rightRooms];
  const roomFloorTiles = (room) => {
    const tiles = [];
    for (let y = room.y; y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++)
        if (map[y][x] === T.FLOOR) tiles.push([x, y]);
    return tiles;
  };
  /* 宝（アイテム・大箱）・泉・罠・敵は階段のない部屋（leftRooms[1], rightRooms[0]）にのみ配置する */
  const leftTiles = roomFloorTiles(leftRooms[1]);
  const rightTiles = roomFloorTiles(rightRooms[0]);
  const mons = [], items = [], traps = [], springs = [], bigboxes = [];
  const occ = mkOcc(items, mons, traps, springs, bigboxes);
  const rnd = (pool) => {
    for (let a = 0; a < 80; a++) {
      const p = pick(pool);
      if (p && !occ(p[0], p[1])) return p;
    }
    return null;
  };
  for (let i = 0; i < rng(3, 5); i++) {
    const p = rnd(leftTiles);
    if (p) mons.push(mkMon(depth, p[0], p[1], 0.12, map, springs, dungeonType, { existingMonsters: mons }));
  }
  for (let i = 0; i < rng(5, 8) + Math.floor(depth / 2); i++) {
    const p = rnd(rightTiles);
    if (p) mons.push(mkMon(depth, p[0], p[1], 0.12, map, springs, dungeonType, { existingMonsters: mons }));
  }
  const lootPick = buildUniPool(depth, dungeonType);
  for (let i = 0; i < rng(2, 4); i++) {
    const p = rnd(leftTiles);
    if (p) items.push(Object.assign(applyStdMods(lootPick(), depth), { x: p[0], y: p[1] }));
  }
  for (let i = 0; i < rng(8, 14); i++) {
    const p = rnd(rightTiles);
    if (p) items.push(Object.assign(applyStdMods(lootPick(), depth), { x: p[0], y: p[1] }));
  }
  for (let i = 0; i < rng(2, 4); i++) {
    const p = rnd(leftTiles);
    if (p) traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: p[0], y: p[1], revealed: false });
  }
  for (let i = 0; i < rng(4, 8) + Math.floor(depth / 2); i++) {
    const p = rnd(rightTiles);
    if (p) traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: p[0], y: p[1], revealed: false });
  }
  {
    const p = rnd(leftTiles);
    if (p) springs.push(createSpring(p[0], p[1]));
  }
  for (let i = 0; i < rng(1, 3); i++) {
    const p = rnd(rightTiles);
    if (!p) continue;
    const bbt = pickBB([], dungeonType, depth);
    bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
  }
  const { visible, explored } = mkVis();
  return {
    map, rooms, monsters: mons, items, traps, springs, bigboxes,
    stairUp: su, stairDown: sd, visible, explored, shop: null, hiddenRooms: [],
    monsterHouseRoom: null, waterItems: [], floorType: "twinWingFloor",
  };
}

/* ===== 水地形生成 ===== */
function addWaterPools(map, rooms, su, sd, monsters = []) {
  for (const r of rooms) {
    if (r.hasFloatingIsland) continue; /* 浮島部屋には水溜まりを重複配置しない */
    if (r.w < 6 || r.h < 5) continue; /* 小さい部屋はスキップ */
    if (Math.random() >= 0.45) continue; /* 45%の確率で水溜まり（池）を配置 */

    const inRoom = (pt) => pt && pt.x >= r.x && pt.x < r.x + r.w && pt.y >= r.y && pt.y < r.y + r.h;
    const hasStair = inRoom(su) || inRoom(sd);

    /* 部屋の広さに応じた池の大きさ（最大6×5） */
    const maxPw = Math.min(6, Math.max(2, r.w - 3));
    const maxPh = Math.min(5, Math.max(2, r.h - 3));
    const pw = rng(2, maxPw);
    const ph = rng(2, maxPh);

    for (let attempt = 0; attempt < 6; attempt++) {
      let px, py;
      const roll = Math.random();
      if (!hasStair && roll < 0.60) {
        /* 階段のない部屋なら、積極的に部屋の真ん中あたりに池を配置 */
        px = r.x + Math.floor((r.w - pw) / 2) + rng(-1, 1);
        py = r.y + Math.floor((r.h - ph) / 2) + rng(-1, 1);
      } else if (roll < 0.70) {
        /* 部屋の内側ランダム（端から1マス以上空ける） */
        px = rng(r.x + 1, r.x + r.w - 1 - pw);
        py = rng(r.y + 1, r.y + r.h - 1 - ph);
      } else {
        /* 端・四隅寄り */
        const corner = rng(0, 3);
        px = (corner % 2 === 0) ? r.x + 1 : r.x + r.w - 1 - pw;
        py = (corner < 2) ? r.y + 1 : r.y + r.h - 1 - ph;
      }

      px = clamp(px, r.x + 1, r.x + r.w - 1 - pw);
      py = clamp(py, r.y + 1, r.y + r.h - 1 - ph);

      const waterCells = [];
      for (let wy = py; wy < py + ph; wy++) {
        for (let wx = px; wx < px + pw; wx++) {
          /* 階段の直上および階段の隣接マス（周囲1マス）は水にしない */
          if (su && Math.abs(wx - su.x) <= 1 && Math.abs(wy - su.y) <= 1) continue;
          if (sd && Math.abs(wx - sd.x) <= 1 && Math.abs(wy - sd.y) <= 1) continue;
          /* 3×3以上の池は四隅を少し削って自然な楕円・丸み形状にする */
          if (pw >= 3 && ph >= 3) {
            const isCorner = (wx === px || wx === px + pw - 1) && (wy === py || wy === py + ph - 1);
            if (isCorner && Math.random() < 0.30) continue;
          }
          if (map[wy]?.[wx] === T.FLOOR && !monsters.some(monster => monsterOccupiesCell(monster, wx, wy))) {
            waterCells.push({ x: wx, y: wy });
          }
        }
      }

      if (waterCells.length < 2) continue;

      /* 部屋内の全通路口および階段との導通をBFSで検証 */
      if (!canCirculateRoom(map, r, waterCells, su, sd)) continue;

      /* 水マスを配置 */
      for (const wc of waterCells) {
        map[wc.y][wc.x] = T.WATER;
      }
      break;
    }
  }
}

/* 水タイルの周囲を通って部屋内の全通路口および階段が相互到達可能かを検証するBFSチェック */
function canCirculateRoom(map, r, candidateWaterCells, su = null, sd = null) {
  const entries = [];
  for (let x = r.x; x < r.x + r.w; x++) {
    if (map[r.y - 1]?.[x] === T.FLOOR) entries.push({ x, y: r.y });
    if (map[r.y + r.h]?.[x] === T.FLOOR) entries.push({ x, y: r.y + r.h - 1 });
  }
  for (let y = r.y; y < r.y + r.h; y++) {
    if (map[y]?.[r.x - 1] === T.FLOOR) entries.push({ x: r.x, y });
    if (map[y]?.[r.x + r.w] === T.FLOOR) entries.push({ x: r.x + r.w - 1, y });
  }

  /* 部屋内に階段がある場合は、その階段からも通路口へ歩いて出られることを保証 */
  const inRoom = (pt) => pt && pt.x >= r.x && pt.x < r.x + r.w && pt.y >= r.y && pt.y < r.y + r.h;
  const roomSu = inRoom(su) ? su : null;
  const roomSd = inRoom(sd) ? sd : null;

  const targets = [...entries];
  if (roomSu) targets.push(roomSu);
  if (roomSd) targets.push(roomSd);

  if (targets.length <= 1) return true;

  const waterSet = new Set(candidateWaterCells.map(c => `${c.x},${c.y}`));
  const start = targets[0];
  if (waterSet.has(`${start.x},${start.y}`)) return false;

  const visited = new Set();
  const q = [start];
  visited.add(`${start.x},${start.y}`);
  while (q.length > 0) {
    const cur = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < r.x || nx >= r.x + r.w || ny < r.y || ny >= r.y + r.h) continue;
      const k = `${nx},${ny}`;
      if (visited.has(k)) continue;
      if (waterSet.has(k)) continue;
      const tile = map[ny]?.[nx];
      /* 床・階段・ドアを通行可能と判定 */
      if (tile !== T.FLOOR && tile !== T.SU && tile !== T.SD && tile !== T.DOOR) continue;
      visited.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  return targets.every(t => visited.has(`${t.x},${t.y}`));
}

/* ===== FLOATING ISLANDS ===== */
/* 稀に部屋中央に水で囲まれた浮島を生成（浮遊の指輪なしでは到達不可） */
function addFloatingIslands(map, rooms, depth, items, bigboxes, traps, monsters, su, sd, dungeonType = null, waterItems = [], springs = []) {
  const permSpin = { name: "回転板", effect: "spin", tile: 29, permanent: true };
  /* 通常フロアで約20%の確率（5フロアに1回程度）で浮島を1部屋生成 */
  if (Math.random() >= 0.20) return;

  const candidates = rooms.filter(r => r.w >= 7 && r.h >= 7 && !r.isL);
  if (!candidates.length) return;

  // 階段のない部屋を優先してシャッフル
  const prioritized = shuffle(candidates).sort((a, b) => {
    const aHasStair = (a.x <= su.x && su.x < a.x + a.w && a.y <= su.y && su.y < a.y + a.h) ||
                      (a.x <= sd.x && sd.x < a.x + a.w && a.y <= sd.y && sd.y < a.y + a.h);
    const bHasStair = (b.x <= su.x && su.x < b.x + b.w && b.y <= su.y && su.y < b.y + b.h) ||
                      (b.x <= sd.x && sd.x < b.x + b.w && b.y <= sd.y && sd.y < b.y + b.h);
    return (aHasStair ? 1 : 0) - (bHasStair ? 1 : 0);
  });

  for (const r of prioritized) {
    /* 島のサイズ：最小2×2、部屋が大きければ3×3まで */
    const iw = rng(2, Math.min(3, r.w - 4));
    const ih = rng(2, Math.min(3, r.h - 4));
    const cx = r.x + Math.floor(r.w / 2) - Math.floor(iw / 2);
    const cy = r.y + Math.floor(r.h / 2) - Math.floor(ih / 2);
    /* 水リング + 島が部屋内に収まり、外周に全方位で1マス以上の陸地余裕があること */
    if (cx - 1 <= r.x || cx + iw >= r.x + r.w - 1 ||
        cy - 1 <= r.y || cy + ih >= r.y + r.h - 1) continue;
    /* 階段が水リング/島エリアに被らないこと */
    const inIslandArea = (x, y) =>
      x >= cx - 1 && x <= cx + iw && y >= cy - 1 && y <= cy + ih;
    if (inIslandArea(su.x, su.y) || inIslandArea(sd.x, sd.y)) continue;

    /* 水リングマスの座標リスト */
    const waterCells = [];
    for (let wy = cy - 1; wy <= cy + ih; wy++) {
      for (let wx = cx - 1; wx <= cx + iw; wx++) {
        if (wx >= cx && wx < cx + iw && wy >= cy && wy < cy + ih) continue; /* 島内 */
        waterCells.push({ x: wx, y: wy });
      }
    }

    /* 通路導通チェック：水リングを置いても部屋外周を通ってすべての通路口間を移動できること */
    if (!canCirculateRoom(map, r, waterCells, su, sd)) continue;

    /* 外周の空いている床マス（退避用）を取得するヘルパー */
    const getSafeFloorCell = (mon = null) => {
      for (let attempt = 0; attempt < 50; attempt++) {
        const fx = rng(r.x, r.x + r.w - 1);
        const fy = rng(r.y, r.y + r.h - 1);
        const cells = mon ? monsterBodyCells({ ...mon, x: fx, y: fy }) : [{ x: fx, y: fy }];
        const ok = cells.every(({ x: cx2, y: cy2 }) =>
          cx2 >= r.x && cx2 < r.x + r.w && cy2 >= r.y && cy2 < r.y + r.h &&
          !inIslandArea(cx2, cy2) &&
          map[cy2]?.[cx2] === T.FLOOR &&
          !(cx2 === su.x && cy2 === su.y) &&
          !(cx2 === sd.x && cy2 === sd.y) &&
          !items.some(i => i.x === cx2 && i.y === cy2) &&
          !traps.some(t => t.x === cx2 && t.y === cy2) &&
          !bigboxes.some(b => b.x === cx2 && b.y === cy2) &&
          !springs.some(s => s.x === cx2 && s.y === cy2) &&
          !monsters.some(m => m !== mon && monsterOccupiesCell(m, cx2, cy2))
        );
        if (ok) return { x: fx, y: fy };
      }
      return null;
    };

    /* 水リングマスの既存オブジェクトを安全に退避または水没処理 */
    for (const wc of waterCells) {
      const ti = traps.findIndex(t => t.x === wc.x && t.y === wc.y);
      if (ti >= 0) traps.splice(ti, 1);

      const bi = bigboxes.findIndex(b => b.x === wc.x && b.y === wc.y);
      if (bi >= 0) {
        const safe = getSafeFloorCell();
        if (safe) {
          bigboxes[bi].x = safe.x;
          bigboxes[bi].y = safe.y;
        } else {
          bigboxes.splice(bi, 1);
        }
      }

      const mon = monsters.find(m => monsterOccupiesCell(m, wc.x, wc.y));
      if (mon) {
        const safe = getSafeFloorCell(mon);
        if (safe) {
          mon.x = safe.x;
          mon.y = safe.y;
        }
      }

      for (let ii = items.length - 1; ii >= 0; ii--) {
        const it = items[ii];
        if (it.x === wc.x && it.y === wc.y) {
          let sunk = it;
          if (it.type === "scroll") sunk = { ...it, effect: "blank", name: "白紙の巻物" };
          else if (it.type === "spellbook") { const { spell, ...rest } = it; sunk = { ...rest, name: "白紙の魔法書" }; }
          waterItems.push({ x: it.x, y: it.y, item: sunk });
          items.splice(ii, 1);
        }
      }
    }

    /* 水リングを生成（退避できなかった敵が残っているマスは水没させない） */
    for (const wc of waterCells) {
      if (monsters.some(m => monsterOccupiesCell(m, wc.x, wc.y))) continue;
      if (map[wc.y]?.[wc.x] === T.FLOOR) map[wc.y][wc.x] = T.WATER;
    }

    /* 島タイルを確実にフロアに */
    for (let wy = cy; wy < cy + ih; wy++)
      for (let wx = cx; wx < cx + iw; wx++)
        map[wy][wx] = T.FLOOR;

    /* 島タイル一覧 */
    const islandTiles = [];
    for (let wy = cy; wy < cy + ih; wy++)
      for (let wx = cx; wx < cx + iw; wx++)
        islandTiles.push([wx, wy]);
    const isOcc = (x, y) =>
      items.some(i => i.x === x && i.y === y) ||
      traps.some(t => t.x === x && t.y === y) ||
      bigboxes.some(b => b.x === x && b.y === y) ||
      springs.some(s => s.x === x && s.y === y);

    /* 永続回転板を1つ配置 */
    for (let a = 0; a < 30; a++) {
      const [tx2, ty2] = pick(islandTiles);
      if (isOcc(tx2, ty2)) continue;
      traps.push({ ...permSpin, id: uid(), x: tx2, y: ty2, revealed: false });
      break;
    }
    /* アイテムを3〜5個（B/A/Sレアリティ限定、祝福30%呪い10%） */
    const itemCount = rng(3, Math.max(3, Math.min(5, islandTiles.length - 1)));
    let iPlaced = 0;
    for (let a = 0; a < itemCount * 40 && iPlaced < itemCount; a++) {
      const [ix2, iy2] = pick(islandTiles);
      if (isOcc(ix2, iy2)) continue;
      items.push(Object.assign(applyRareMods(pickRareItem(depth, dungeonType), depth), { x: ix2, y: iy2 })); iPlaced++;
    }
    /* 大箱（60%） */
    if (Math.random() < 0.6) {
      for (let a = 0; a < 40; a++) {
        const [bx2, by2] = pick(islandTiles);
        if (isOcc(bx2, by2)) continue;
        const bbt = pickBB([], dungeonType, depth);
        bigboxes.push({ id: uid(), x: bx2, y: by2, tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
        break;
      }
    }

    r.hasFloatingIsland = true;
    break; /* 1フロア最大1部屋 */
  }
}

function carveBossRect(map, x, y, w, h, tile = T.FLOOR) {
  const x0 = clamp(x, 1, MW - 2);
  const y0 = clamp(y, 1, MH - 2);
  const x1 = clamp(x + w - 1, 1, MW - 2);
  const y1 = clamp(y + h - 1, 1, MH - 2);
  for (let yy = y0; yy <= y1; yy++)
    for (let xx = x0; xx <= x1; xx++) map[yy][xx] = tile;
}

function placeBossPillars(map, cells) {
  for (const [px, py] of cells) {
    if (map[py]?.[px] === T.FLOOR) map[py][px] = T.BWALL;
  }
}

function bossRoom(x, y, w, h) {
  return { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) };
}

/** ボスの大部屋と、幅6マス以上の退避通路を組み合わせた複数レイアウト。 */
function carveBossLayout(map, layout) {
  if (layout === "arena_ew") {
    carveBossRect(map, 14, 6, 32, 16);
    carveBossRect(map, 1, 12, 14, 6);
    carveBossRect(map, 45, 12, 14, 6);
    placeBossPillars(map, [
      [18, 9], [19, 9], [18, 10], [19, 10],
      [40, 9], [41, 9], [40, 10], [41, 10],
      [18, 17], [19, 17], [18, 18], [19, 18],
      [40, 17], [41, 17], [40, 18], [41, 18],
    ]);
    return {
      rooms: [bossRoom(14, 6, 32, 16)],
      main: bossRoom(14, 6, 32, 16),
      su: { x: 2, y: 14 },
      sd: { x: 57, y: 14 },
      escapeCorridors: [{ x: 1, y: 12, w: 14, h: 6, width: 6, axis: "horizontal" }, { x: 45, y: 12, w: 14, h: 6, width: 6, axis: "horizontal" }],
    };
  }
  if (layout === "four_gate") {
    carveBossRect(map, 12, 7, 36, 16);
    carveBossRect(map, 26, 1, 8, 7);
    carveBossRect(map, 26, 22, 8, 7);
    carveBossRect(map, 1, 12, 12, 6);
    carveBossRect(map, 47, 12, 12, 6);
    placeBossPillars(map, [
      [16, 10], [17, 10], [16, 11], [17, 11],
      [42, 10], [43, 10], [42, 11], [43, 11],
      [16, 18], [17, 18], [16, 19], [17, 19],
      [42, 18], [43, 18], [42, 19], [43, 19],
      [28, 13], [29, 13], [30, 13], [31, 13],
      [28, 17], [29, 17], [30, 17], [31, 17],
    ]);
    return {
      rooms: [bossRoom(12, 7, 36, 16)],
      main: bossRoom(12, 7, 36, 16),
      su: { x: 29, y: 2 },
      sd: { x: 30, y: 27 },
      escapeCorridors: [
        { x: 26, y: 1, w: 8, h: 7, width: 8, axis: "vertical" }, { x: 26, y: 22, w: 8, h: 7, width: 8, axis: "vertical" },
        { x: 1, y: 12, w: 12, h: 6, width: 6, axis: "horizontal" }, { x: 47, y: 12, w: 12, h: 6, width: 6, axis: "horizontal" },
      ],
    };
  }
  if (layout === "L_shape") {
    carveBossRect(map, 4, 14, 16, 12);
    carveBossRect(map, 20, 17, 14, 6);
    carveBossRect(map, 34, 3, 22, 23);
    placeBossPillars(map, [
      [40, 8], [41, 8], [40, 9], [41, 9],
      [40, 19], [41, 19], [40, 20], [41, 20],
    ]);
    return {
      rooms: [bossRoom(4, 14, 16, 12), bossRoom(34, 3, 22, 23)],
      main: bossRoom(34, 3, 22, 23),
      su: { x: 8, y: 20 },
      sd: { x: 45, y: 6 },
      escapeCorridors: [{ x: 20, y: 17, w: 14, h: 6, width: 6, axis: "horizontal" }],
    };
  }
  if (layout === "two_stage") {
    carveBossRect(map, 20, 2, 20, 8);
    carveBossRect(map, 26, 10, 8, 4);
    carveBossRect(map, 12, 14, 36, 13);
    placeBossPillars(map, [
      [16, 17], [17, 17], [16, 18], [17, 18],
      [42, 17], [43, 17], [42, 18], [43, 18],
    ]);
    return {
      rooms: [bossRoom(20, 2, 20, 8), bossRoom(12, 14, 36, 13)],
      main: bossRoom(12, 14, 36, 13),
      su: { x: 29, y: 3 },
      sd: { x: 29, y: 25 },
      escapeCorridors: [{ x: 26, y: 10, w: 8, h: 4, width: 8, axis: "vertical" }],
    };
  }
  if (layout === "T_wide") {
    carveBossRect(map, 24, 1, 12, 8);
    carveBossRect(map, 8, 9, 44, 17);
    placeBossPillars(map, [
      [12, 12], [13, 12], [12, 13], [13, 13],
      [46, 12], [47, 12], [46, 13], [47, 13],
      [12, 21], [13, 21], [12, 22], [13, 22],
      [46, 21], [47, 21], [46, 22], [47, 22],
    ]);
    return {
      rooms: [bossRoom(8, 9, 44, 17)],
      main: bossRoom(8, 9, 44, 17),
      su: { x: 29, y: 2 },
      sd: { x: 29, y: 24 },
      escapeCorridors: [{ x: 24, y: 1, w: 12, h: 9, width: 12, axis: "vertical" }],
    };
  }
  /* arena_ns：従来の中央アリーナ＋南北の広い通路 */
  carveBossRect(map, 10, 8, 40, 14);
  carveBossRect(map, 27, 1, 6, 7);
  carveBossRect(map, 27, 22, 6, 7);
  placeBossPillars(map, [
    [13, 10], [14, 10], [13, 11], [14, 11],
    [45, 10], [46, 10], [45, 11], [46, 11],
    [13, 18], [14, 18], [13, 19], [14, 19],
    [45, 18], [46, 18], [45, 19], [46, 19],
    [22, 13], [22, 14], [22, 15],
    [37, 13], [37, 14], [37, 15],
  ]);
  return {
    rooms: [bossRoom(10, 8, 40, 14)],
    main: bossRoom(10, 8, 40, 14),
    su: { x: 29, y: 1 },
    sd: { x: 29, y: MH - 2 },
    escapeCorridors: [{ x: 27, y: 1, w: 6, h: 7, width: 6, axis: "vertical" }, { x: 27, y: 22, w: 6, h: MH - 2 - 22, width: 6, axis: "vertical" }],
  };
}

const BOSS_LAYOUTS = ["arena_ns", "arena_ew", "four_gate", "L_shape", "two_stage", "T_wide"];

function isBossDryWalk(tile) {
  return tile === T.FLOOR || tile === T.SU || tile === T.SD;
}

function bossDryPathExists(map, su, sd) {
  if (!isBossDryWalk(map[su.y]?.[su.x]) || !isBossDryWalk(map[sd.y]?.[sd.x])) return false;
  const seen = new Set([`${su.x},${su.y}`]);
  const q = [{ x: su.x, y: su.y }];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const cur = q.shift();
    if (cur.x === sd.x && cur.y === sd.y) return true;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || !isBossDryWalk(map[ny]?.[nx])) continue;
      seen.add(key);
      q.push({ x: nx, y: ny });
    }
  }
  return false;
}

function paintBossWaterRect(map, x, y, w, h, su, sd) {
  const painted = [];
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if ((xx === su.x && yy === su.y) || (xx === sd.x && yy === sd.y)) continue;
      if (map[yy]?.[xx] !== T.FLOOR) continue;
      map[yy][xx] = T.WATER;
      painted.push([xx, yy]);
    }
  }
  if (painted.length && bossDryPathExists(map, su, sd)) return painted.length;
  for (const [px, py] of painted) map[py][px] = T.FLOOR;
  return 0;
}

/** クラーケン用の水場。部屋の外周は床のまま残し、上りから下りへ水を踏まずに迂回できる位置に置く。 */
function carveKrakenWater(map, main, su, sd, reservedRects = []) {
  const margin = 2;
  const innerX = main.x + margin;
  const innerY = main.y + margin;
  const innerW = main.w - margin * 2;
  const innerH = main.h - margin * 2;
  if (innerW < 6 || innerH < 4) return;
  const sizes = [[11, 5], [9, 5], [7, 4], [7, 3], [5, 3]];
  const shifts = [[0, 0], [0, -2], [0, 2], [-3, 0], [3, 0], [-2, -2], [2, 2]];
  for (const [wW, wH] of sizes) {
    if (wW > innerW - 2 || wH > innerH - 2) continue;
    for (const [sx, sy] of shifts) {
      let wX = main.cx - Math.floor(wW / 2) + sx;
      let wY = main.cy - Math.floor(wH / 2) + sy;
      wX = clamp(wX, innerX, innerX + innerW - wW);
      wY = clamp(wY, innerY, innerY + innerH - wH);
      const overlapsReserved = reservedRects.some((rect) =>
        wX < rect.x + rect.w && wX + wW > rect.x &&
        wY < rect.y + rect.h && wY + wH > rect.y,
      );
      if (overlapsReserved) continue;
      if (paintBossWaterRect(map, wX, wY, wW, wH, su, sd)) return;
    }
  }
}

/* ===== ボスフロア生成 ===== */
function genBossFloor(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const bossLayout = pick(BOSS_LAYOUTS);
  const carved = carveBossLayout(map, bossLayout);
  const rooms = carved.rooms;
  const main = carved.main;
  const suX = carved.su.x, suY = carved.su.y;
  const sdX = carved.sd.x, sdY = carved.sd.y;
  map[suY][suX] = T.SU;
  map[sdY][sdX] = T.SD;

  /* ボス配置 */
  const _bossPool = dungeonType === "intermediate" ? INTERMEDIATE_BOSSES : BOSSES;
  const bossIdx = Math.min(Math.floor(depth / 5), _bossPool.length - 1);
  const isOmegaShinryuFloor = dungeonType === "legend" && depth === 44;
  const bt = isOmegaShinryuFloor ? OMEGA_BOSS
    : dungeonType === "legend" && depth === 49 ? ABSOLUTE_VIRTUE_BOSS
    : dungeonType === "legend" && depth === 39 ? HEXACHROMATIC_BOSS
    : dungeonType === "legend" && depth === 34 ? KRAKEN_BIO_BOSS
    : dungeonType === "legend" && depth === 29 ? PYROBOLOS_BOSS
    : dungeonType === "legend" && depth === 24 ? FLOCK_REVENGE_BOSS
    : dungeonType === "legend" && depth === 19 ? GWEN_VETERAN_BOSS
    : dungeonType === "legend" && depth === 9 ? FLOCK_BOSS
    : dungeonType === "legend" && depth === 14 ? KORGON_BOSS
    : dungeonType === "legend" && depth === 4 ? GWEN_BOSS
    : dungeonType === "advanced" && depth === 29 ? MIREU
    : dungeonType === "advanced" && depth === 24 ? OHPLENTY
    : dungeonType === "advanced" && depth === 19 ? KING_BEHINMOS
    : dungeonType === "advanced" && depth === 14 ? CHIRANIKUTSUNNOKU
    : dungeonType === "advanced" && depth === 9 ? TAISAIJIN
    : dungeonType === "advanced" && depth === 4 ? BATTERING_RAM
    : _bossPool[bossIdx];
  let bossX = main.cx;
  let bossY = main.cy;
  if (map[bossY]?.[bossX] !== T.FLOOR) {
    outerBoss: for (let r = 1; r <= 6; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const bx = main.cx + dx, by = main.cy + dy;
        if (map[by]?.[bx] === T.FLOOR) { bossX = bx; bossY = by; break outerBoss; }
      }
    }
  }

  let shinryuSpawn = null;
  if (isOmegaShinryuFloor) {
    const pairCandidates = [];
    for (let y = main.y + 1; y < main.y + main.h - 1; y++) {
      for (let x = main.x + 1; x < main.x + main.w - 3; x++) {
        const omegaCells = monsterBodyCells({ ...OMEGA_BOSS, x, y });
        const shinryuCells = monsterBodyCells({ ...SHINRYU_BOSS, x: x + 3, y });
        if (![...omegaCells, ...shinryuCells].every(cell => map[cell.y]?.[cell.x] === T.FLOOR)) continue;
        const centerX = x + 1.5;
        const score = Math.abs(centerX - main.cx) + Math.abs(y - main.cy) * 2;
        pairCandidates.push({ x, y, shinryuX: x + 3, score });
      }
    }
    pairCandidates.sort((a, b) => a.score - b.score);
    const pair = pairCandidates[0];
    if (pair) {
      bossX = pair.x;
      bossY = pair.y;
      shinryuSpawn = { x: pair.shinryuX, y: pair.y };
    }
  }

  /* クラーケン専用：迂回できる位置に水場を置く */
  if (bt.baseKind === "im_boss_kraken" || bt.baseKind === "boss_krakenbio") {
    carveKrakenWater(map, main, { x: suX, y: suY }, { x: sdX, y: sdY }, carved.escapeCorridors);
    if (bt.baseKind === "boss_krakenbio") {
      const bioWaterSpawns = [];
      for (let y = main.y; y < main.y + main.h - 1; y++) for (let x = main.x; x < main.x + main.w - 1; x++) {
        if (map[y]?.[x] === T.WATER && map[y]?.[x + 1] === T.WATER &&
            map[y + 1]?.[x] === T.WATER && map[y + 1]?.[x + 1] === T.WATER) {
          bioWaterSpawns.push({ x, y, distance: Math.max(Math.abs(x - main.cx), Math.abs(y - main.cy)) });
        }
      }
      bioWaterSpawns.sort((a, b) => a.distance - b.distance);
      if (bioWaterSpawns[0]) { bossX = bioWaterSpawns[0].x; bossY = bioWaterSpawns[0].y; }
    }
  }

  const boss = {
    ...bt,
    id: uid(),
    maxHp: bt.hp,
    x: bossX,
    y: bossY,
    baseSpeed: bt.speed || 1,
    turnAccum: 0,
    aware: false,
    dormant: true,
    dir: { x: 0, y: 0 },
    lastPx: bossX,
    lastPy: bossY,
    patrolTarget: null,
    ...((bt.baseKind === "boss_flock" || bt.baseKind === "boss_flock_revenge" || bt.baseKind === "boss_flock_stalker") ? { _flockHpDialogueSnapshot: bt.hp } : {}),
    ...(bt.baseKind === "boss_darkbullet" ? { _sionHpDialogueSnapshot: bt.hp } : {}),
    ...(bt.baseKind === "boss_gwen_veteran" ? { projectileAmmo: makePiercingArrow(12) } : {}),
  };
  const pairedShinryu = shinryuSpawn ? {
    ...SHINRYU_BOSS,
    id: uid(),
    maxHp: SHINRYU_BOSS.hp,
    x: shinryuSpawn.x,
    y: shinryuSpawn.y,
    baseSpeed: SHINRYU_BOSS.speed || 1,
    turnAccum: 0,
    aware: false,
    dormant: true,
    dir: { x: 0, y: 0 },
    lastPx: shinryuSpawn.x,
    lastPy: shinryuSpawn.y,
    patrolTarget: null,
  } : null;
  const bossEntities = pairedShinryu ? [boss, pairedShinryu] : [boss];
  const pyrobolosGroupId = bt.baseKind === "boss_pyrobolos" ? uid() : null;
  if (pyrobolosGroupId) {
    boss.pyrobolosGroupId = pyrobolosGroupId;
    boss.pyrobolosMemberIndex = 0;
  }

  /* 取り巻き：ボスごとに固定種を配置 */
  /* { baseKind, level }[] の配列でボスごとに取り巻き種を定義 */
  const _minionSpec = (() => {
    switch (bt.baseKind) {
      case "boss_gwen":          return [{ bk: "zombie", lv: 1 }, { bk: "slime", lv: 1 }, { bk: "wokka", lv: 1 }];
      case "boss_gwen_veteran":  return [];
      case "boss_flock":         return [];
      case "boss_flock_revenge": return [];
      case "boss_flock_stalker": return [];
      case "boss_korgon":        return [];
      case "boss_pyrobolos":    return [];
      case "boss_krakenbio":    return [
        { bk: "wateri", lv: 2 }, { bk: "wateri", lv: 2 }, { bk: "wateri", lv: 2 }, { bk: "wateri", lv: 2 },
        { bk: "waterFlower", lv: 2 }, { bk: "waterFlower", lv: 2 },
        { bk: "giantEel", lv: 2 }, { bk: "giantEel", lv: 2 },
      ];
      case "boss_omega":          return [];
      case "im_boss_salamander": return [{ bk: "skeleton", lv: 1 }, { bk: "skeleton", lv: 1 }];
      case "im_boss_titan":      return [{ bk: "crystalslime", lv: 1 }, { bk: "crystalslime", lv: 1 }, { bk: "crystalslime", lv: 1 }];
      case "im_boss_kraken":     return [{ bk: "wateri", lv: 2 }, { bk: "wateri", lv: 2 }, { bk: "wateri", lv: 2 }, { bk: "wateri", lv: 2 }];
      case "im_boss_twohead":    return [{ bk: "monsterthrow", lv: 1 }, { bk: "monsterthrow", lv: 1 }, { bk: "grabber", lv: 2 }, { bk: "grabber", lv: 2 }, { bk: "grabber", lv: 2 }];
      default: return null;
    }
  })();
  const minionCount = _minionSpec ? _minionSpec.length : (bt.bossTier || 1) + 1;
  const minionMonsters = [];
  const DIRS8 = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const _occ = (x, y) => bossEntities.some(entity => monsterOccupiesCell(entity, x, y)) ||
    minionMonsters.some(mn => monsterOccupiesCell(mn, x, y));

  if (_minionSpec) {
    /* 固定種取り巻き：spec1体ずつ配置 */
    const _baseCache = {};
    for (const spec of _minionSpec) {
      const _base = (_baseCache[spec.bk] ??= MONS.find(m => m.baseKind === spec.bk));
      const _wantTile = _base?.waterOnly ? T.WATER : T.FLOOR;
      for (let _mi = 0; _mi < 80; _mi++) {
        const [_ddx, _ddy] = DIRS8[Math.floor(Math.random() * DIRS8.length)];
        const _mx = bossX + _ddx * (1 + Math.floor(_mi / 8));
        const _my = bossY + _ddy * (1 + Math.floor(_mi / 8));
        if (map[_my]?.[_mx] !== _wantTile) continue;
        if (_occ(_mx, _my)) continue;
        minionMonsters.push(makeMonsterFromBase(_base, spec.lv, _mx, _my, {
          dormant: true, aware: true, lastPx: bossX, lastPy: bossY,
        }));
        break;
      }
    }
  } else {
    const minionDepth = Math.max(0, depth - 2);
    for (let _mi = 0; _mi < minionCount * 20 && minionMonsters.length < minionCount; _mi++) {
      const [_ddx, _ddy] = DIRS8[Math.floor(Math.random() * DIRS8.length)];
      const _mx = bossX + _ddx * (1 + Math.floor(_mi / 8));
      const _my = bossY + _ddy * (1 + Math.floor(_mi / 8));
      if (map[_my]?.[_mx] !== T.FLOOR) continue;
      if (_occ(_mx, _my)) continue;
      minionMonsters.push(makeMonster(minionDepth, _mx, _my, { dormant: true, aware: true, lastPx: bossX, lastPy: bossY, dungeonType }));
    }
  }

  /* 超上級B30Fのピュロボロスは、同じステータスの個体を合わせて6体配置する。 */
  if (pyrobolosGroupId) {
    const occupiedByGroup = (x, y) => monsterOccupiesCell(boss, x, y) ||
      minionMonsters.some(monster => monster.pyrobolosGroupId === pyrobolosGroupId && monster.x === x && monster.y === y);
    const floorCells = [];
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      if (map[y]?.[x] === T.FLOOR && !(x === suX && y === suY) && !(x === sdX && y === sdY)) floorCells.push({ x, y });
    }
    const mainFloorCells = [];
    for (const cell of floorCells) {
      if (cell.x >= main.x && cell.x < main.x + main.w && cell.y >= main.y && cell.y < main.y + main.h) mainFloorCells.push(cell);
    }
    for (let memberIndex = 1; memberIndex < 6; memberIndex++) {
      let candidates = shuffle(mainFloorCells.filter(cell => !occupiedByGroup(cell.x, cell.y)));
      if (candidates.length === 0) candidates = shuffle(floorCells.filter(cell => !occupiedByGroup(cell.x, cell.y)));
      const spaced = candidates.find(cell => ![boss, ...minionMonsters].some(monster =>
        monster.pyrobolosGroupId === pyrobolosGroupId && Math.max(Math.abs(monster.x - cell.x), Math.abs(monster.y - cell.y)) < 2,
      ));
      const cell = spaced || candidates[0];
      if (!cell) break;
      minionMonsters.push({
        ...boss, id: uid(), x: cell.x, y: cell.y,
        dir: { x: 0, y: 0 }, lastPx: cell.x, lastPy: cell.y,
        pyrobolosMemberIndex: memberIndex,
      });
    }
  }

  /* ── フロアポピュレーション ── */
  const allMons = [...bossEntities, ...minionMonsters];
  const isOccMon = (x, y) => allMons.some(mn => monsterOccupiesCell(mn, x, y));
  const isStair = (x, y) => (x === suX && y === suY) || (x === sdX && y === sdY);
  const inBossRoom = (x, y) => rooms.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  const inBossEscapeCorridor = (x, y) => (carved.escapeCorridors || []).some((corridor) =>
    x >= corridor.x && x < corridor.x + corridor.w && y >= corridor.y && y < corridor.y + corridor.h,
  );
  const rndBossFloor = (occ, roomOnly = false) => {
    for (let a = 0; a < 160; a++) {
      const x = rng(1, MW - 2), y = rng(1, MH - 2);
      if (map[y][x] !== T.FLOOR || occ(x, y) || inBossEscapeCorridor(x, y)) continue;
      if (roomOnly && !inBossRoom(x, y)) continue;
      return [x, y];
    }
    return null;
  };

  /* オープレンティのボス階は、初期位置の周囲に大箱4個を先に確保する。 */
  const bigboxes = [];
  const isOhplentyBossFloor = bt.baseKind === "boss_ohplenty";
  const initialBigboxOcc = (x, y) => isOccMon(x, y) || isStair(x, y) || bigboxes.some(b => b.x === x && b.y === y);
  const rndNearBoss = (occ) => {
    const candidates = [];
    for (let y = main.y; y < main.y + main.h; y++) {
      for (let x = main.x; x < main.x + main.w; x++) {
        const distance = Math.max(Math.abs(x - bossX), Math.abs(y - bossY));
        if (distance < 2 || distance > 5 || map[y]?.[x] !== T.FLOOR || occ(x, y) || inBossEscapeCorridor(x, y)) continue;
        candidates.push([x, y]);
      }
    }
    return candidates.length > 0 ? pick(candidates) : null;
  };
  const rndBossRoomFloor = (occ) => {
    const candidates = [];
    for (let y = main.y; y < main.y + main.h; y++) {
      for (let x = main.x; x < main.x + main.w; x++) {
        if (map[y]?.[x] === T.FLOOR && !occ(x, y) && !inBossEscapeCorridor(x, y)) candidates.push([x, y]);
      }
    }
    return candidates.length > 0 ? pick(candidates) : null;
  };
  if (isOhplentyBossFloor) {
    for (let _bi = 0; _bi < 4; _bi++) {
      const p = rndNearBoss(initialBigboxOcc) || rndBossRoomFloor(initialBigboxOcc);
      if (!p) break;
      const bbt = pickBB([], dungeonType, depth);
      bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
    }
  }

  /* アイテム */
  const items = [];
  const _bossPick = buildUniPool(depth, dungeonType);
  const itemOcc = (x, y) => isOccMon(x, y) || isStair(x, y) || bigboxes.some(b => b.x === x && b.y === y) || items.some(i => i.x === x && i.y === y);
  for (let _ii = 0; _ii < rng(8, 14); _ii++) {
    const p = rndBossFloor(itemOcc, true);
    if (!p) break;
    const _it = Object.assign(applyStdMods(_bossPick(), depth), { x: p[0], y: p[1] });
    if (_it.type === "gold") _it.value = rng(100, 100 + depth * 30);
    items.push(_it);
  }

  /* 罠 */
  const traps = [];
  const trapOcc = (x, y) => isOccMon(x, y) || isStair(x, y) || itemOcc(x, y) || traps.some(t => t.x === x && t.y === y);
  for (let _ti = 0; _ti < rng(4, 8) + depth; _ti++) {
    const p = rndBossFloor(trapOcc, true);
    if (!p) break;
    traps.push({ ...pickTrapFor(depth, dungeonType), id: uid(), x: p[0], y: p[1], revealed: false });
  }

  /* 泉 */
  const springs = [];
  const springOcc = (x, y) => trapOcc(x, y) || springs.some(s => s.x === x && s.y === y);
  for (let _si = 0; _si < rng(1, 3); _si++) {
    const p = rndBossFloor(springOcc, true);
    if (!p) break;
    springs.push(createSpring(p[0], p[1]));
  }

  /* 大箱 */
  const bbOcc = (x, y) => springOcc(x, y) || bigboxes.some(b => b.x === x && b.y === y);
  if (!isOhplentyBossFloor) {
    for (let _bi = 0; _bi < rng(2, 4); _bi++) {
      const p = rndBossFloor(bbOcc, true);
      if (!p) break;
      const bbt = pickBB([], dungeonType, depth);
      bigboxes.push({ id: uid(), x: p[0], y: p[1], tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
    }
  }

  /* 隠し部屋用の追加オブジェクト */
  const statues = [];
  const gachaMachines = [];
  const altars = [];
  /* 隠し部屋（50%の確率で1部屋） */
  const hiddenRooms = Math.random() < 0.5 ? genHiddenRooms(map, depth) : [];
  for (const hr of hiddenRooms) populateHiddenRoom(hr, map, depth, items, bigboxes, springs, traps, dungeonType, { statues, gachaMachines, altars });

  const vis = Array.from({ length: MH }, () => Array(MW).fill(false));
  const exp = Array.from({ length: MH }, () => Array(MW).fill(false));

  return {
    map, rooms,
    monsters: [...bossEntities, ...minionMonsters],
    items, traps, springs, bigboxes,
    stairUp:   { x: suX, y: suY },
    stairDown: { x: sdX, y: sdY },
    visible: vis, explored: exp,
    shop: null, pentacles: [], waterItems: [],
    hiddenRooms, monsterHouseRoom: null,
    floorType: "bossFloor",
    isBossFloor: true,
    bossLayout,
    statues,
    gachaMachines,
    altars,
    bossEscapeCorridors: carved.escapeCorridors,
    ...(pyrobolosGroupId ? {
      pyrobolosBossGroup: {
        id: pyrobolosGroupId, name: bt.name, baseKind: bt.baseKind, bossTier: bt.bossTier,
        rewardX: bossX, rewardY: bossY, rewardFloor: depth + 1, rewardGranted: false, initialCount: 6,
      },
    } : {}),
  };
}

/** ガチャマシーンを床へ1台だけ配置する（約20フロアに1回）。 */
export function placeGachaMachine(dg, randomFn = Math.random) {
  if (!dg?.map || ["tutorialFloor", "debugDungeon", "treasureRoom"].includes(dg.floorType) || dg.dungeonType === "tutorial" || dg.isTreasureRoom) return null;
  dg.gachaMachines ||= [];
  if (dg.gachaMachines.length > 0 || randomFn() >= GACHA_SPAWN_RATE) return null;
  const shops = getShops(dg).filter((shop) => shop?.room);
  const occupied = (x, y) =>
    dg.map[y]?.[x] !== T.FLOOR ||
    dg.monsters?.some((m) => m.x === x && m.y === y) ||
    dg.items?.some((item) => item.x === x && item.y === y) ||
    dg.traps?.some((trap) => trap.x === x && trap.y === y) ||
    dg.springs?.some((spring) => spring.x === x && spring.y === y) ||
    dg.bigboxes?.some((box) => box.x === x && box.y === y) ||
    dg.pentacles?.some((pentacle) => pentacle.x === x && pentacle.y === y) ||
    dg.statues?.some((statue) => statue.x === x && statue.y === y) ||
    dg.vents?.some((vent) => vent.x === x && vent.y === y) ||
    dg.gachaMachines.some((machine) => machine.x === x && machine.y === y) ||
    dg.altars?.some((altar) => altar.x === x && altar.y === y) ||
    dg.dimensionalVaults?.some((vault) => (vault.x === x && vault.y === y) ||
      (vault.room && x >= vault.room.x && x < vault.room.x + vault.room.w && y >= vault.room.y && y < vault.room.y + vault.room.h)) ||
    (dg.stairUp && dg.stairUp.x === x && dg.stairUp.y === y) ||
    (dg.stairDown && dg.stairDown.x === x && dg.stairDown.y === y);
  const inRoom = (room, x, y) => x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
  const cellsIn = (room = null) => {
    const cells = [];
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      if (room && !inRoom(room, x, y)) continue;
      if (!occupied(x, y)) cells.push({ x, y });
    }
    return cells;
  };
  /* 店内個体も発生させる。店内に空きがなければ通常の床へフォールバック。 */
  let shop = null;
  let cells = [];
  if (shops.length > 0 && randomFn() < 0.25) {
    const shuffledShops = shuffle([...shops]);
    for (const candidate of shuffledShops) {
      cells = cellsIn(candidate.room);
      if (cells.length > 0) { shop = candidate; break; }
    }
  }
  if (cells.length === 0) cells = cellsIn();
  if (cells.length === 0) return null;
  const cell = cells[Math.floor(randomFn() * cells.length)];
  const machine = {
    id: uid(), x: cell.x, y: cell.y, tile: TI.GACHA,
    type: "gacha", kind: "gacha_machine", name: "ガチャマシーン",
    shopId: shop?.id ?? null,
    box: createGachaBox(randomFn),
  };
  dg.gachaMachines.push(machine);
  return machine;
}

function isInsideRoom(room, x, y) {
  return !!room && x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
}

/* 次元宝物庫は既存の部屋の内側に、未発動時は床だけの区画として予約する。 */
function shapeDimensionalVaultRoom(dg, room, occupied, randomFn = Math.random) {
  /* 部屋の大きさに応じて内部区画を広げる。大型部屋では、宝物庫も
   * 11×9まで拡張して複数の迂回路を作れるようにする。 */
  const innerSize = room.w >= 18 && room.h >= 14
    ? { w: 11, h: 9 }
    : room.w >= 14 && room.h >= 11
      ? { w: 9, h: 7 }
      : room.w >= 11 && room.h >= 9
        ? { w: 7, h: 7 }
        : room.w >= 9 && room.h >= 7
          ? { w: 5, h: 5 }
          : { w: 3, h: 3 };
  const innerW = innerSize.w;
  const innerH = innerSize.h;
  const outer = {
    x: room.x + Math.floor((room.w - innerW - 2) / 2),
    y: room.y + Math.floor((room.h - innerH - 2) / 2),
    w: innerW + 2,
    h: innerH + 2,
  };
  const inner = { x: outer.x + 1, y: outer.y + 1, w: innerW, h: innerH };
  const entrance = { x: outer.x, y: outer.y + Math.floor(outer.h / 2) };
  const walls = [];
  const wallKeys = new Set();
  const water = [];
  const waterKeys = new Set();
  const key = (x, y) => `${x},${y}`;
  const inOuter = (x, y) => x >= outer.x && x < outer.x + outer.w && y >= outer.y && y < outer.y + outer.h;
  const inInner = (x, y) => x >= inner.x && x < inner.x + inner.w && y >= inner.y && y < inner.y + inner.h;
  const canReserve = (x, y) => dg.map[y]?.[x] === T.FLOOR && !occupied(x, y);
  /* 区画同士をつなぐ開口。水場はこの床を塞がない。 */
  const branchKeys = new Set([key(inner.x, entrance.y)]);
  const protectOpening = (x, y) => {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inInner(x + dx, y + dy)) branchKeys.add(key(x + dx, y + dy));
    }
  };
  const addWall = (x, y) => {
    if (!inOuter(x, y) || (x === entrance.x && y === entrance.y) || !canReserve(x, y)) return false;
    const k = key(x, y);
    if (wallKeys.has(k)) return true;
    wallKeys.add(k);
    walls.push({ x, y });
    return true;
  };
  const addWater = (x, y) => {
    if (!inInner(x, y) || wallKeys.has(key(x, y)) || branchKeys.has(key(x, y)) || !canReserve(x, y)) return false;
    const k = key(x, y);
    if (waterKeys.has(k)) return true;
    waterKeys.add(k);
    water.push({ x, y });
    return true;
  };

  /* 外周は入口1マスだけ開ける。ここではまだマップを書き換えない。 */
  for (let x = outer.x; x < outer.x + outer.w; x++) {
    if (!addWall(x, outer.y) || !addWall(x, outer.y + outer.h - 1)) return null;
  }
  for (let y = outer.y + 1; y < outer.y + outer.h - 1; y++) {
    if (y !== entrance.y && !addWall(outer.x, y)) return null;
    if (!addWall(outer.x + outer.w - 1, y)) return null;
  }

  /* 内部を区画に分け、開口を分岐状にする。各区画はどこか1か所から
   * 入れるため完全な袋小路にはならず、一本道で全区画をなぞる構造にもならない。 */
  const openings = [];
  const layoutStyle = randomFn() < 0.34
    ? "wall_branch"
    : randomFn() < 0.50
      ? "water_gates"
      : "edge_detour";
  const verticalOffsets = [];
  const horizontalOffsets = [];
  if (innerW >= 5 && innerH >= 5) {
    for (let offset = 2; offset < innerW - 1; offset += 4) verticalOffsets.push(offset);
    for (let offset = 2; offset < innerH - 1; offset += 4) horizontalOffsets.push(offset);
    const rowSegments = [];
    let rowStart = inner.y;
    for (const offset of horizontalOffsets) {
      rowSegments.push({ start: rowStart, end: inner.y + offset - 1 });
      rowStart = inner.y + offset + 1;
    }
    rowSegments.push({ start: rowStart, end: inner.y + inner.h - 1 });
    const firstColSegment = { start: inner.x, end: inner.x + verticalOffsets[0] - 1 };
    const pickGap = (segment, edgeBias = false) => {
      if (edgeBias && randomFn() < 0.72) {
        return randomFn() < 0.5 ? segment.start : segment.end;
      }
      return rng(segment.start, segment.end, randomFn);
    };
    const rowGapYs = rowSegments.map((segment) => pickGap(segment, layoutStyle === "edge_detour"));
    const horizontalGapXs = horizontalOffsets.map(() => pickGap(firstColSegment, layoutStyle === "edge_detour"));
    const barrierUsesWater = (axisIndex) => layoutStyle === "water_gates"
      ? randomFn() < 0.72
      : layoutStyle === "edge_detour"
        ? randomFn() < 0.35
        : randomFn() < 0.16;
    const addBarrier = (x, y, useWater) => useWater ? addWater(x, y) : addWall(x, y);
    for (let i = 0; i < verticalOffsets.length; i++) {
      const x = inner.x + verticalOffsets[i];
      for (const y of rowGapYs) {
        protectOpening(x, y);
        openings.push({ x, y });
      }
      const useWater = barrierUsesWater(i);
      for (let y = inner.y; y < inner.y + inner.h; y++) {
        if (rowGapYs.includes(y) || (useWater && branchKeys.has(key(x, y)))) continue;
        if (!addBarrier(x, y, useWater)) return null;
      }
    }
    for (let i = 0; i < horizontalOffsets.length; i++) {
      const y = inner.y + horizontalOffsets[i];
      const gapX = horizontalGapXs[i];
      protectOpening(gapX, y);
      openings.push({ x: gapX, y });
      const useWater = barrierUsesWater(verticalOffsets.length + i);
      for (let x = inner.x; x < inner.x + inner.w; x++) {
        if (x === gapX || (useWater && branchKeys.has(key(x, y)))) continue;
        if (!addBarrier(x, y, useWater)) return null;
      }
    }
  } else {
    /* 3×3区画でも、入口から見通せない最低限の遮蔽を入れる。 */
    if (!addWall(inner.x + 1, inner.y + 1)) return null;
    openings.push({ x: inner.x + 1, y: inner.y });
  }

  /* 水は区画ごとに複数置く。壁と組み合わせて、単純な直進では
   * 全部を拾えない配置にする。 */
  const waterCandidates = innerW >= 9 && innerH >= 7
    ? [
      { x: inner.x + 1, y: inner.y + 1 },
      { x: inner.x + 4, y: inner.y + 1 },
      { x: inner.x + inner.w - 2, y: inner.y + 1 },
      { x: inner.x + 1, y: inner.y + inner.h - 2 },
      { x: inner.x + 4, y: inner.y + inner.h - 2 },
      { x: inner.x + inner.w - 2, y: inner.y + inner.h - 2 },
      { x: inner.x + inner.w - 2, y: inner.y + 3 },
    ]
    : innerW >= 7 && innerH >= 7
      ? [
        { x: inner.x + 1, y: inner.y + 1 },
        { x: inner.x + inner.w - 2, y: inner.y + 1 },
        { x: inner.x + 1, y: inner.y + inner.h - 2 },
        { x: inner.x + inner.w - 2, y: inner.y + inner.h - 2 },
        { x: inner.x + 3, y: inner.y + 3 },
      ]
      : innerW >= 5 && innerH >= 5
        ? [
          { x: inner.x + inner.w - 2, y: inner.y + 1 },
          { x: inner.x + 1, y: inner.y + inner.h - 2 },
          { x: inner.x + inner.w - 2, y: inner.y + inner.h - 2 },
        ]
    : [
      { x: inner.x + inner.w - 1, y: inner.y },
      { x: inner.x, y: inner.y + inner.h - 1 },
    ];
  /* 水の仕切り主体だけでなく、他の型にも小さな水場を追加する。
   * ただし入口や開口は addWater 側で保護され、歩行可能な道は残す。 */
  const extraWaterCandidates = innerW >= 7 && innerH >= 7
    ? layoutStyle === "water_gates"
      ? [
        { x: inner.x + 2, y: inner.y + 3 },
        { x: inner.x + inner.w - 3, y: inner.y + 3 },
        { x: inner.x + 2, y: inner.y + inner.h - 4 },
        { x: inner.x + inner.w - 3, y: inner.y + inner.h - 4 },
        { x: inner.x + Math.floor(inner.w / 2), y: inner.y + 1 },
        { x: inner.x + Math.floor(inner.w / 2), y: inner.y + inner.h - 2 },
      ]
      : layoutStyle === "edge_detour"
        ? [
          { x: inner.x + 1, y: inner.y + 3 },
          { x: inner.x + inner.w - 2, y: inner.y + 3 },
          { x: inner.x + 3, y: inner.y + 1 },
          { x: inner.x + 3, y: inner.y + inner.h - 2 },
        ]
        : [
          { x: inner.x + 2, y: inner.y + 1 },
          { x: inner.x + inner.w - 3, y: inner.y + inner.h - 2 },
        ]
    : [];
  for (const pos of [...waterCandidates, ...extraWaterCandidates]) addWater(pos.x, pos.y);

  /* 入口側の連結した枝だけを宝物候補にする。区画ごとの入口は
   * 残したまま、ひとつの一本道で全てを回収できない構造にする。 */
  const collectReachableCells = () => {
    const start = { x: inner.x, y: entrance.y };
    const canWalk = (x, y) => inInner(x, y) && dg.map[y]?.[x] === T.FLOOR &&
      !wallKeys.has(key(x, y)) && !waterKeys.has(key(x, y)) && canReserve(x, y);
    if (!canWalk(start.x, start.y)) return [];
    const seen = new Set([key(start.x, start.y)]);
    const queue = [start];
    for (let qi = 0; qi < queue.length; qi++) {
      const current = queue[qi];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = current.x + dx;
        const y = current.y + dy;
        const k = key(x, y);
        if (seen.has(k) || !canWalk(x, y)) continue;
        seen.add(k);
        queue.push({ x, y });
      }
    }
    return queue;
  };
  const removeWaterAt = (x, y) => {
    const k = key(x, y);
    if (!waterKeys.delete(k)) return false;
    const index = water.findIndex((cell) => cell.x === x && cell.y === y);
    if (index >= 0) water.splice(index, 1);
    return true;
  };
  let itemCells = collectReachableCells();
  /* 入口から続く本線だけは水で切断しない。区画の開口は残し、
   * 上側・下側のどちらを狙うかという選択を残す。 */
  for (let repair = 0; repair < water.length && itemCells.length < 4; repair++) {
    const reachableKeys = new Set(itemCells.map((cell) => key(cell.x, cell.y)));
    let bridge = null;
    /* 水を1マス外して、入口側の宝物候補を4マス以上確保する。 */
    for (const current of itemCells) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = current.x + dx;
        const y = current.y + dy;
        const beyondX = x + dx;
        const beyondY = y + dy;
        if (!inInner(x, y) || !waterKeys.has(key(x, y)) ||
            !inInner(beyondX, beyondY) || !canReserve(beyondX, beyondY) ||
            wallKeys.has(key(beyondX, beyondY)) || waterKeys.has(key(beyondX, beyondY)) ||
            reachableKeys.has(key(beyondX, beyondY))) continue;
        bridge = { x, y, kind: "water" };
        break;
      }
      if (bridge) break;
    }
    if (!bridge) break;
    removeWaterAt(bridge.x, bridge.y);
    openings.push({ x: bridge.x, y: bridge.y });
    itemCells = collectReachableCells();
  }
  if (itemCells.length < 4) return null;
  /* まず各区画の中央付近を候補に並べ、実際の宝物配置でも上・下・
   * 左右の枝へ分散する。小区画では通常の全候補にフォールバックする。 */
  const makeSegments = (start, size, offsets) => {
    const segments = [];
    let segmentStart = start;
    for (const offset of offsets) {
      segments.push({ start: segmentStart, end: start + offset - 1 });
      segmentStart = start + offset + 1;
    }
    segments.push({ start: segmentStart, end: start + size - 1 });
    return segments;
  };
  const rowSegments = makeSegments(inner.y, inner.h, horizontalOffsets);
  const colSegments = makeSegments(inner.x, inner.w, verticalOffsets);
  const reachableKeys = new Set(itemCells.map((cell) => key(cell.x, cell.y)));
  const treasureSeeds = [];
  for (const row of rowSegments) {
    for (const col of colSegments) {
      const cell = {
        x: Math.floor((col.start + col.end) / 2),
        y: Math.floor((row.start + row.end) / 2),
      };
      if (reachableKeys.has(key(cell.x, cell.y))) treasureSeeds.push(cell);
    }
  }
  return {
    layout: "enclosed_maze",
    style: layoutStyle,
    outer,
    room: inner,
    entrance,
    walls,
    water,
    itemCells,
    treasureSeeds,
    openings: [entrance, ...openings],
  };
}

function makeMerchantStock(depth, dungeonType = null) {
  const pool = [
    ...ITEMS.filter((item) => item.type !== "gold" && item.type !== "goal"),
    ...WANDS,
    ...POTS,
    ...RINGS,
    ...SPELLBOOKS,
  ].filter((item) => lootAllowedInDungeon(item, dungeonType, depth + 1));
  const stock = [];
  for (let i = 0; i < rng(6, 9); i++) {
    const template = pickLootFromPool(pool, "shop") || pick(pool) || genFood();
    const item = { ...template, id: uid() };
    if (item.type === "food") {
      /* 食料は各商品を個別生成し、同名でも別の品として扱う。 */
      Object.assign(item, genFood(), { id: item.id });
    }
    if (item.type === "pot") {
      item.capacity = randPotCapacity(item.potEffect);
      item.contents = [];
    }
    if (item.type === "wand") {
      item.charges = item.effect === "curse_wand" || item.effect === "bless_wand" || item.effect === "wish" || item.noChargeBoost
        ? 1
        : Math.max(1, (item.charges ?? 5) + rng(-1, 1));
    }
    if (item.type === "pen") item.charges = penInitialCharges(item);
    if (item.type === "arrow") item.count = rollArrowBundleCount(item.name, "shop") ?? rng(5, 20);
    if (item.type === "ring") applyGeneratedRingPlus(item);
    applyGeneratedBlessCurse(item, 0.10, 0.25);
    stock.push(item);
  }
  return stock;
}

function dimensionalVaultOccupied(dg) {
  return (x, y) =>
    dg.map[y]?.[x] !== T.FLOOR ||
    dg.monsters?.some((monster) => monster.x === x && monster.y === y) ||
    dg.items?.some((item) => item.x === x && item.y === y) ||
    dg.traps?.some((trap) => trap.x === x && trap.y === y) ||
    dg.springs?.some((spring) => spring.x === x && spring.y === y) ||
    dg.bigboxes?.some((box) => box.x === x && box.y === y) ||
    dg.gachaMachines?.some((machine) => machine.x === x && machine.y === y) ||
    dg.pentacles?.some((pentacle) => pentacle.x === x && pentacle.y === y) ||
    dg.statues?.some((statue) => statue.x === x && statue.y === y) ||
    dg.vents?.some((vent) => vent.x === x && vent.y === y) ||
    dg.altars?.some((altar) => altar.x === x && altar.y === y) ||
    dg.dimensionalVaults?.some((vault) => vault.x === x && vault.y === y) ||
    (dg.stairUp && dg.stairUp.x === x && dg.stairUp.y === y) ||
    (dg.stairDown && dg.stairDown.x === x && dg.stairDown.y === y);
}

/** 予約した区画から次元宝物庫を作る。壁・水・アイテムは入室時まで生成しない。 */
export function createDimensionalVaultAt(dg, room, depth, randomFn = Math.random, plannedLayout = null) {
  if (!dg?.map || !room) return null;
  dg.dimensionalVaults ||= [];
  const occupied = dimensionalVaultOccupied(dg);
  const layout = plannedLayout || shapeDimensionalVaultRoom(dg, room, occupied, randomFn);
  if (!layout) return null;
  const vaultId = uid();
  const pendingItems = [];
  const seededPositions = [...(layout.treasureSeeds || [])];
  for (let i = seededPositions.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [seededPositions[i], seededPositions[j]] = [seededPositions[j], seededPositions[i]];
  }
  const seededKeys = new Set(seededPositions.map((cell) => `${cell.x},${cell.y}`));
  const remainingPositions = [...layout.itemCells].filter((cell) => !seededKeys.has(`${cell.x},${cell.y}`));
  for (let i = remainingPositions.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [remainingPositions[i], remainingPositions[j]] = [remainingPositions[j], remainingPositions[i]];
  }
  const positions = [...seededPositions, ...remainingPositions];
  const count = Math.min(positions.length, rng(4, 7, randomFn));
  const itemPositions = positions.splice(0, count);
  /* 罠は宝物と同じ到達可能な床から少数だけ選ぶ。宝物が4個未満に
   * ならないよう、候補が少ない小区画では罠を置かない。 */
  const trapCount = positions.length >= 6
    ? (randomFn() < 0.20 ? 2 : randomFn() < 0.35 ? 1 : 0)
    : 0;
  const trapPositions = positions.splice(0, trapCount);
  const pendingTraps = [];
  const vaultTrapTemplates = TRAPS.filter((trap) => ["blowback_trap", "shadow_stitch", "confuse_trap"].includes(trap.effect));
  for (let i = 0; i < trapPositions.length; i++) {
    const template = pick(vaultTrapTemplates, randomFn);
    if (!template) continue;
    pendingTraps.push({
      ...template,
      id: uid(),
      x: trapPositions[i].x,
      y: trapPositions[i].y,
      dimensionalVaultId: vaultId,
      revealed: false,
    });
  }
  const pickVaultItem = buildUniPool(depth, dg.dungeonType);
  /* 宝物庫には最低1個、B以上の品を保証する。候補は通常の道具から
   * 抽選するため、同じ景品の固定配置にはしない。 */
  const guaranteedHighPool = ITEMS.filter((item) =>
    ["B", "A", "S"].includes(item.rarity) &&
    !["food", "gold", "goal"].includes(item.type) &&
    lootAllowedInDungeon(item, dg.dungeonType, depth + 1)
  );
  const guaranteedHighItem = pickLootFromPool(guaranteedHighPool, "floor", randomFn);
  for (let i = 0; i < itemPositions.length; i++) {
    const template = i === 0
      ? (guaranteedHighItem || pickVaultItem())
      : pickVaultItem();
    const item = template ? applyStdMods({ ...template }, depth) : null;
    if (!item || item.type === "goal") continue;
    item.id = uid();
    item.x = itemPositions[i].x;
    item.y = itemPositions[i].y;
    item.dimensionalVaultId = vaultId;
    maybeDisguiseAsHitokuibako(item, depth, dg.dungeonType, 0.04);
    pendingItems.push(item);
  }
  const vault = {
    id: vaultId,
    x: layout.entrance.x,
    y: layout.entrance.y,
    room: layout.room,
    tile: TI.DIMENSIONAL_VAULT,
    name: "次元宝物庫",
    desc: "区画に入ると宝物の消滅カウントが始まる。残りターン以内に拾わないと消える。",
    active: false,
    layout: layout.layout,
    layoutStyle: layout.style || "wall_branch",
    layoutOpenings: layout.openings,
    outerRoom: layout.outer,
    entrance: layout.entrance,
    walls: layout.walls,
    water: layout.water,
    reachableCells: layout.itemCells,
    treasureSeeds: layout.treasureSeeds || [],
    pendingItems,
    pendingTraps,
    treasureItemIds: pendingItems.map((item) => item.id),
  };
  dg.dimensionalVaults.push(vault);
  return vault;
}

/** 次元宝物庫を既存の部屋1つに予約配置する。入室時に内部を実体化する。 */
export function placeDimensionalVault(dg, depth, randomFn = Math.random) {
  if (!dg?.map || dg.dungeonType === "tutorial" || dg.isTreasureRoom) return null;
  dg.dimensionalVaults ||= [];
  if (dg.dimensionalVaults.length > 0 || randomFn() >= specialFixtureRate("dimensionalVault", dg)) return null;
  const shops = getShops(dg);
  const candidates = (dg.rooms || []).filter((room) =>
    room && room.w >= 11 && room.h >= 9 &&
    !shops.some((shop) => isInsideRoom(shop.room, room.cx, room.cy)) &&
    !room.isDimensionalVault,
  );
  const planned = candidates
    .map((room) => ({ room, layout: shapeDimensionalVaultRoom(dg, room, dimensionalVaultOccupied(dg), randomFn) }))
    .filter((entry) => entry.layout);
  const selected = planned.length ? pick(planned, randomFn) : null;
  const room = selected?.room || null;
  if (!room) return null;
  const vault = createDimensionalVaultAt(dg, room, depth, randomFn, selected.layout);
  if (!vault) return null;
  room.isDimensionalVault = true;
  return vault;
}

/** 行商人を部屋内へ配置する。商品は床には置かず、話しかけた時に売買する。 */
export function placeWanderingMerchant(dg, depth, randomFn = Math.random) {
  if (!dg?.map || dg.dungeonType === "tutorial" || dg.isTreasureRoom) return null;
  dg.merchantShops ||= [];
  if (dg.merchantShops.length > 0 || randomFn() >= specialFixtureRate("wanderingMerchant", dg)) return null;
  const shops = getShops(dg);
  const rooms = (dg.rooms || []).filter((room) => room && !room.isDimensionalVault &&
    !shops.some((shop) => isInsideRoom(shop.room, room.cx, room.cy)));
  const allCells = [];
  for (const room of rooms.length ? rooms : [{ x: 1, y: 1, w: MW - 2, h: MH - 2 }]) {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (dg.map[y]?.[x] !== T.FLOOR) continue;
        if (dg.monsters?.some((monster) => monsterOccupiesCell(monster, x, y))) continue;
        if (dg.items?.some((item) => item.x === x && item.y === y)) continue;
        if (dg.traps?.some((trap) => trap.x === x && trap.y === y)) continue;
        if (dg.springs?.some((spring) => spring.x === x && spring.y === y)) continue;
        if (dg.bigboxes?.some((box) => box.x === x && box.y === y)) continue;
        if (dg.altars?.some((altar) => altar.x === x && altar.y === y)) continue;
        if (dg.statues?.some((statue) => statue.x === x && statue.y === y)) continue;
        if (dg.gachaMachines?.some((machine) => machine.x === x && machine.y === y)) continue;
        if (dg.pentacles?.some((pentacle) => pentacle.x === x && pentacle.y === y)) continue;
        if (dg.vents?.some((vent) => vent.x === x && vent.y === y)) continue;
        if (dg.oilyTiles?.some((tile) => tile.x === x && tile.y === y)) continue;
        allCells.push({ x, y });
      }
    }
  }
  if (!allCells.length) return null;
  const cell = pick(allCells, randomFn);
  const merchantId = uid();
  const shop = { id: uid(), merchantId, merchant: true, stock: makeMerchantStock(depth, dg.dungeonType) };
  for (const stockItem of shop.stock) maybeDisguiseAsHitokuibako(stockItem, depth, dg.dungeonType, 0.04);
  const merchant = {
    id: merchantId,
    name: "行商人",
    hp: 200,
    maxHp: 200,
    atk: 100,
    def: 50,
    exp: 0,
    speed: 0.5,
    baseSpeed: 0.5,
    tile: TI.SHOPKEEPER,
    type: "shopkeeper",
    state: "friendly",
    isWanderingMerchant: true,
    merchantShopId: shop.id,
    x: cell.x,
    y: cell.y,
    turnAccum: 0,
    aware: false,
    dir: { x: 0, y: 1 },
    lastPx: cell.x,
    lastPy: cell.y,
    patrolTarget: null,
    sleepTurns: 0,
  };
  shop.room = { x: cell.x, y: cell.y, w: 1, h: 1 };
  dg.merchantShops.push(shop);
  dg.monsters.push(merchant);
  return merchant;
}

/** 友好的な冒険者を1〜4階へ配置する。会話では合成または攻略情報を一つ教える。 */
export function placeWanderingAdventurer(dg, depth, randomFn = Math.random) {
  if (!dg?.map || dg.dungeonType === "tutorial" || dg.isTreasureRoom) return null;
  const floor = Math.floor(Number(depth)) + 1;
  if (!Number.isFinite(floor) || floor < 1 || floor > 4) return null;
  if (dg.monsters?.some((monster) => monster.isWanderingAdventurer) ||
      randomFn() >= specialFixtureRate("wanderingAdventurer", dg)) return null;
  const shops = getShops(dg);
  const rooms = (dg.rooms || []).filter((room) => room && !room.isDimensionalVault &&
    !shops.some((shop) => isInsideRoom(shop.room, room.cx, room.cy)));
  const allCells = [];
  for (const room of rooms.length ? rooms : [{ x: 1, y: 1, w: MW - 2, h: MH - 2 }]) {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (dg.map[y]?.[x] !== T.FLOOR) continue;
        if (dg.monsters?.some((monster) => monsterOccupiesCell(monster, x, y))) continue;
        if (dg.items?.some((item) => item.x === x && item.y === y)) continue;
        if (dg.traps?.some((trap) => trap.x === x && trap.y === y)) continue;
        if (dg.springs?.some((spring) => spring.x === x && spring.y === y)) continue;
        if (dg.bigboxes?.some((box) => box.x === x && box.y === y)) continue;
        if (dg.altars?.some((altar) => altar.x === x && altar.y === y)) continue;
        if (dg.gachaMachines?.some((machine) => machine.x === x && machine.y === y)) continue;
        if (dg.pentacles?.some((pentacle) => pentacle.x === x && pentacle.y === y)) continue;
        if (dg.statues?.some((statue) => statue.x === x && statue.y === y)) continue;
        if (dg.vents?.some((vent) => vent.x === x && vent.y === y)) continue;
        if (dg.stairUp?.x === x && dg.stairUp?.y === y) continue;
        if (dg.stairDown?.x === x && dg.stairDown?.y === y) continue;
        allCells.push({ x, y });
      }
    }
  }
  if (!allCells.length) return null;
  const cell = pick(allCells, randomFn);
  const stats = rollWanderingAdventurerStats(depth, randomFn);
  const identity = createWanderingAdventurerIdentity(randomFn);
  const adventurer = {
    id: uid(),
    ...identity,
    ...stats,
    maxHp: stats.hp,
    speed: 0.5,
    baseSpeed: 0.5,
    kind: "humanoid",
    baseKind: "wandering_adventurer",
    type: "shopkeeper",
    state: "friendly",
    isWanderingAdventurer: true,
    desc: "フロアを巡回する冒険者。話しかけると合成や攻略の情報を一つ教え、ときどき道具をくれる。",
    adventurerGiftChecked: false,
    x: cell.x,
    y: cell.y,
    turnAccum: 0,
    aware: false,
    dir: { x: 0, y: 1 },
    lastPx: cell.x,
    lastPy: cell.y,
    patrolTarget: null,
    sleepTurns: 0,
  };
  assignWanderingAdventurerKnowledge(adventurer, randomFn);
  assignWanderingAdventurerPersonality(adventurer, randomFn);
  dg.monsters.push(adventurer);
  return adventurer;
}

/** デバッグダンジョン用に祭壇を1つ配置する（通常の他ギミック抽選は増やさない）。 */
function placeDebugAltar(dg, randomFn = Math.random) {
  if (!dg?.map || !dg.isDebugDungeon || dg.isTreasureRoom || dg.isBossFloor || dg.floorType === "bossFloor") return null;
  dg.altars ||= [];
  if (dg.altars.length > 0 || randomFn() >= specialFixtureRate("altar", dg)) return null;
  const shops = getShops(dg);
  const candidates = [];
  for (const room of dg.rooms || []) {
    if (!room || shops.some((shop) => isInsideRoom(shop.room, room.cx, room.cy))) continue;
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (dg.map[y]?.[x] !== T.FLOOR) continue;
        if (dg.stairUp && x === dg.stairUp.x && y === dg.stairUp.y) continue;
        if (dg.stairDown && x === dg.stairDown.x && y === dg.stairDown.y) continue;
        if (dg.monsters?.some((monster) => monster.x === x && monster.y === y)) continue;
        if (dg.items?.some((item) => item.x === x && item.y === y)) continue;
        if (dg.traps?.some((trap) => trap.x === x && trap.y === y)) continue;
        if (dg.springs?.some((spring) => spring.x === x && spring.y === y)) continue;
        if (dg.bigboxes?.some((box) => box.x === x && box.y === y)) continue;
        if (dg.altars.some((altar) => altar.x === x && altar.y === y)) continue;
        candidates.push({ x, y });
      }
    }
  }
  if (!candidates.length) return null;
  const cell = pick(candidates, randomFn);
  const altar = makeAltar(cell.x, cell.y);
  dg.altars.push(altar);
  if (!placeAltarPriest(dg, altar, randomFn)) {
    dg.altars = dg.altars.filter((entry) => entry !== altar);
    return null;
  }
  return altar;
}

/** デバッグダンジョンの固定テストフロアにも、対象の特殊要素を高確率で追加する。 */
function attachDebugSpecialFixtures(dg, depth) {
  if (!dg) return dg;
  dg.isDebugDungeon = true;
  dg.altars ||= [];
  dg.dimensionalVaults ||= [];
  dg.merchantShops ||= [];
  placeDebugAltar(dg, Math.random);
  ensureAltarPriests(dg, Math.random);
  placeDimensionalVault(dg, depth, Math.random);
  placeWanderingMerchant(dg, depth, Math.random);
  placeWanderingAdventurer(dg, depth, Math.random);
  return dg;
}

function legendOpenFloorTiles(dg) {
  const shopRooms = [dg.shop?.room, ...(dg.shops || []).map(shop => shop?.room)].filter(Boolean);
  const twinStairRooms = dg.floorType === "twinWingFloor"
    ? (dg.rooms || []).filter(room =>
        (dg.stairUp && isInsideRoom(room, dg.stairUp.x, dg.stairUp.y)) ||
        (dg.stairDown && isInsideRoom(room, dg.stairDown.x, dg.stairDown.y)))
    : [];
  const reservedRooms = [
    ...(dg.hiddenRooms || []),
    ...(dg.dimensionalVaults || []).map(vault => vault?.room),
    ...twinStairRooms,
  ].filter(Boolean);
  const blockers = [
    dg.items, dg.traps, dg.springs, dg.bigboxes, dg.pentacles, dg.statues,
    dg.vents, dg.oilyTiles, dg.gachaMachines, dg.altars, dg.dimensionalVaults,
  ];
  const tiles = [];
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      if (dg.map?.[y]?.[x] !== T.FLOOR) continue;
      if (shopRooms.some(room => isInsideRoom(room, x, y))) continue;
      if (reservedRooms.some(room => isInsideRoom(room, x, y))) continue;
      if (blockers.some(list => list?.some(object => object.x === x && object.y === y))) continue;
      const occupant = (dg.monsters || []).find(monster => monsterOccupiesCell(monster, x, y));
      if (occupant && (monsterBodySize(occupant) > 1 || !isReplaceableLegendMonster(occupant))) continue;
      const roomIndex = (dg.rooms || []).findIndex(room => isInsideRoom(room, x, y));
      tiles.push({ x, y, roomIndex, occupant });
    }
  }
  return tiles;
}

function isReplaceableLegendMonster(monster) {
  return !!monster && monsterBodySize(monster) <= 1 && !monster.type && monster.state !== "friendly" && !monster.isNpc;
}

function pickLegendWeighted(candidates, floor) {
  if (!candidates.length) return null;
  const total = candidates.reduce((sum, base) => sum + legendMonsterSpawnWeight(base.baseKind, floor), 0);
  let roll = Math.random() * total;
  for (const base of candidates) {
    roll -= legendMonsterSpawnWeight(base.baseKind, floor);
    if (roll < 0) return base;
  }
  return candidates[candidates.length - 1];
}

/** B3F以降は初期配置に特技敵を最低1体含め、通常は既存個体と置き換える。 */
function ensureLegendSpecialSpawn(dg, floor) {
  if ((dg.monsters || []).some(monster => monster.hp > 0 && LEGEND_ACTIVE_SPECIAL_KINDS.has(monster.baseKind))) return true;
  const candidates = MONS.filter(base =>
    LEGEND_ACTIVE_SPECIAL_KINDS.has(base.baseKind) &&
    legendMonsterKindsAtFloor(floor).includes(base.baseKind) &&
    !base.penaltyOnly && !base.floodedOnly && !base.waterOnly &&
    (!base.dungeons || base.dungeons.includes("legend")) && monsterBodySize(base) <= 1,
  );
  const base = pickLegendWeighted(candidates, floor);
  if (!base) return false;
  const spawnLevel = legendMonsterSpawnLevel(base, floor);
  const replaceIndex = (dg.monsters || []).findIndex(isReplaceableLegendMonster);
  if (replaceIndex >= 0) {
    const old = dg.monsters[replaceIndex];
    dg.monsters[replaceIndex] = makeMonsterFromBase(base, spawnLevel, old.x, old.y, {
      dormant: !!old.dormant,
    });
    return true;
  }
  const tile = pick(legendOpenFloorTiles(dg));
  if (!tile) return false;
  dg.monsters.push(makeMonsterFromBase(base, spawnLevel, tile.x, tile.y));
  return true;
}

/** 特技同士の連携ペアを、設定確率で同室の近距離へ配置する。 */
function placeLegendSynergyPair(dg, floor) {
  const group = legendMonsterSynergyGroupsAtFloor(floor).find(entry =>
    entry.kinds.every(kind => legendMonsterKindsAtFloor(floor).includes(kind)),
  );
  if (!group || Math.random() >= group.chance) return false;
  const bases = group.kinds.map(kind => MONS.find(base => base.baseKind === kind));
  if (bases.some(base => !base || base.penaltyOnly || base.floodedOnly || base.waterOnly)) return false;
  const tiles = legendOpenFloorTiles(dg);
  if (tiles.length < 2 || (dg.monsters || []).filter(isReplaceableLegendMonster).length < 2) return false;

  const tileByKey = new Map(tiles.map(tile => [`${tile.x},${tile.y}`, tile]));
  let pair = null;
  let pairCount = 0;
  for (const first of tiles) {
    for (let dy = -group.maxDistance; dy <= group.maxDistance; dy++) {
      for (let dx = -group.maxDistance; dx <= group.maxDistance; dx++) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        if (distance === 0 || distance > group.maxDistance) continue;
        const second = tileByKey.get(`${first.x + dx},${first.y + dy}`);
        if (!second) continue;
        if (group.sameRoom && (first.roomIndex < 0 || first.roomIndex !== second.roomIndex)) continue;
        if (first.y > second.y || (first.y === second.y && first.x >= second.x)) continue;
        pairCount++;
        if (Math.random() < 1 / pairCount) pair = [first, second];
      }
    }
  }
  if (!pair) return false;

  if (pair.some(tile => tile.occupant && !isReplaceableLegendMonster(tile.occupant))) return false;
  const removed = new Set(pair.map(tile => tile.occupant).filter(isReplaceableLegendMonster));
  const replaceable = (dg.monsters || []).filter(monster => isReplaceableLegendMonster(monster) && !removed.has(monster));
  while (removed.size < 2 && replaceable.length) removed.add(replaceable.splice(rng(0, replaceable.length - 1), 1)[0]);
  if (removed.size < 2) return false;
  dg.monsters = dg.monsters.filter(monster => !removed.has(monster));

  for (let i = 0; i < 2; i++) {
    const tile = pair[i];
    const spawnLevel = legendMonsterSpawnLevel(bases[i], floor);
    dg.monsters.push(makeMonsterFromBase(bases[i], spawnLevel, tile.x, tile.y));
  }
  return true;
}

/** 偽階段・風穴・石像・固定転送・ガチャマシーンをフロアにばら撒く */
function attachFloorGimmicks(dg, depth) {
  if (!dg) return dg;
  settleLargeMonsterSpawns(dg);
  if (Array.isArray(dg.items)) {
    for (const item of dg.items) {
      maybeDisguiseAsHitokuibako(item, depth, dg.dungeonType, 0.04);
    }
  }
  if (dg.dungeonType === "legend" && depth % 5 !== 4) {
    const floor = depth + 1;
    if (floor >= 3) {
      placeLegendSynergyPair(dg, floor);
      ensureLegendSpecialSpawn(dg, floor);
      settleLargeMonsterSpawns(dg);
    }
  }
  dg.vents = dg.vents || [];
  dg.statues = dg.statues || [];
  dg.pentacles = dg.pentacles || [];
  dg.traps = dg.traps || [];
  dg.gachaMachines = dg.gachaMachines || [];
  dg.altars = dg.altars || [];
  dg.dimensionalVaults = dg.dimensionalVaults || [];
  dg.merchantShops = dg.merchantShops || [];
  const g = scatterFloorGimmicks(dg.map, dg.rooms || [], depth, {
    traps: dg.traps,
    springs: dg.springs || [],
    bigboxes: dg.bigboxes || [],
    pentacles: dg.pentacles,
    items: dg.items || [],
    altars: dg.altars,
    altarRate: dg.isBossFloor || dg.floorType === "bossFloor" ? 0 : specialFixtureRate("altar", dg),
    stairUp: dg.stairUp,
    stairDown: dg.stairDown,
    dungeonType: dg.dungeonType,
    occ: (x, y) => (dg.monsters || []).some((m) => m.hp > 0 && monsterOccupiesCell(m, x, y)),
    shopRooms: [dg.shop?.room, ...(dg.shops || []).map((s) => s?.room)].filter(Boolean),
  });
  if (g.traps?.length) dg.traps.push(...g.traps);
  if (g.vents?.length) dg.vents.push(...g.vents);
  if (g.statues?.length) dg.statues.push(...g.statues);
  if (g.pentacles?.length) dg.pentacles.push(...g.pentacles);
  if (g.altars?.length) dg.altars.push(...g.altars);
  ensureAltarPriests(dg, Math.random);
  placeDimensionalVault(dg, depth);
  placeWanderingMerchant(dg, depth);
  placeWanderingAdventurer(dg, depth);
  placeGachaMachine(dg);
  return dg;
}

export function genDungeon(depth, dungeonType = "beginner", _retries = 0) {
  /* ボスフロア：5の倍数階 (B5F=depth4, B10F=depth9, ...) */
  if (depth % 5 === 4) {
    const _bf = genBossFloor(depth, dungeonType);
    _bf.dungeonType = dungeonType;
    attachFloorGimmicks(_bf, depth);
    return _bf;
  }

  /* 特殊フロア選択（25%の確率でいずれかの特殊フロアになる） */
  /* B1F（depth=0）は特殊フロア一切なし（通常フロア確定） */
  if (depth > 0 && Math.random() < 0.25) {
    const specials = [genBigRoom, genMiddleRoom, genMiniRoom, genShoppingMall, genSpinFloor, genCorridorFloor, genGridRoom, genRingCorridorFloor, genCaveFloor, ...(dungeonType === "beginner" || dungeonType === "tutorial" ? [] : [genFloodedFloor]), genTwinWingFloor];
    const _sf = pick(specials)(depth, dungeonType);
    _sf.dungeonType = dungeonType;
    attachFloorGimmicks(_sf, depth);
    return _sf;
  }
  const normalLayout = chooseNormalLayout();
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rooms = [];
  const tgt = normalLayout === "wideRooms" ? rng(5, 8) : rng(4, 7);
  for (let i = 0; i < tgt * 80 && rooms.length < tgt; i++) {
    const roll = Math.random();
    let rw,
      rh,
      isL = false;
    if (normalLayout === "wideRooms") {
      if (roll < 0.15) {
        /* 変則レイアウトでも大型の宝物庫候補を稀に確保する。 */
        rw = rng(16, Math.min(24, MW - 4));
        rh = rng(11, Math.min(16, MH - 4));
      } else if (roll < 0.50) {
        rw = rng(11, Math.min(16, MW - 4));
        rh = rng(8, Math.min(12, MH - 4));
      } else if (roll < 0.70) {
        isL = true;
        rw = rng(8, 13);
        rh = rng(7, 10);
      } else {
        rw = rng(7, 12);
        rh = rng(6, 9);
      }
    } else if (roll < 0.12) {
      /* 通常フロアにも、宝物庫や浮島を成立させられる大型部屋を一定確率で混ぜる。 */
      rw = rng(14, Math.min(20, MW - 4));
      rh = rng(9, Math.min(13, MH - 4));
    } else if (roll < 0.50) {
      /* 中広部屋（浮島や水溜まりがゆったり入るメインの広さ） */
      rw = rng(9, 14);
      rh = rng(7, 10);
    } else if (roll < 0.75) {
      /* 中部屋（標準的な広さ） */
      rw = rng(7, 10);
      rh = rng(5, 7);
    } else if (roll < 0.88) {
      /* L字部屋 */
      isL = true;
      rw = rng(8, 12);
      rh = rng(6, 9);
    } else {
      /* 小部屋（アクセントとしての狭い部屋） */
      rw = rng(5, 7);
      rh = rng(4, 6);
    }
    const rx = rng(1, MW - rw - 2),
      ry = rng(1, MH - rh - 2);
    if (rx < 1 || ry < 1 || rx + rw > MW - 1 || ry + rh > MH - 1) continue;
    if (
      rooms.some(
        (r) =>
          rx < r.x + r.w && rx + rw > r.x && ry < r.y + r.h && ry + rh > r.y,
      )
    )
      continue;
    let rcx, rcy;
    if (isL) {
      const qx = rng(0, 1),
        qy = rng(0, 1),
        hw = Math.floor(rw / 2),
        hh = Math.floor(rh / 2);
      rcx = qx === 0 ? Math.floor(rx + (rw * 3) / 4) : Math.floor(rx + rw / 4);
      rcy = qy === 0 ? Math.floor(ry + (rh * 3) / 4) : Math.floor(ry + rh / 4);
      rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rcx, cy: rcy, isL: true });
      for (let dy = 0; dy < rh; dy++)
        for (let dx = 0; dx < rw; dx++) {
          const inQX = qx === 0 ? dx < hw : dx >= rw - hw;
          const inQY = qy === 0 ? dy < hh : dy >= rh - hh;
          if (!(inQX && inQY)) map[ry + dy][rx + dx] = T.FLOOR;
        }
    } else {
      rcx = Math.floor(rx + rw / 2);
      rcy = Math.floor(ry + rh / 2);
      rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rcx, cy: rcy, isL: false });
      for (let dy = 0; dy < rh; dy++)
        for (let dx = 0; dx < rw; dx++) map[ry + dy][rx + dx] = T.FLOOR;
    }
  }
  if (rooms.length < 2) {
    if (_retries > 10) {
      /* フォールバックでも通常フロアと同じ後付け（種別・ギミック）を欠かさない */
      const _fb = genBigRoom(depth, dungeonType);
      _fb.dungeonType = dungeonType;
      attachFloorGimmicks(_fb, depth);
      return _fb;
    }
    return genDungeon(depth, dungeonType, _retries + 1);
  }
  const conn = new Set([0]),
    pairs = [];
  while (conn.size < rooms.length) {
    let best = Infinity,
      fromI = -1,
      toJ = -1;
    for (const i of conn)
      for (let j = 0; j < rooms.length; j++) {
        if (conn.has(j)) continue;
        const d =
          Math.abs(rooms[i].cx - rooms[j].cx) +
          Math.abs(rooms[i].cy - rooms[j].cy);
        if (d < best) {
          best = d;
          fromI = i;
          toJ = j;
        }
      }
    if (fromI === -1) break;
    pairs.push([fromI, toJ]);
    conn.add(toJ);
  }
  for (const [ai, bi] of pairs) {
    let { cx: x1, cy: y1 } = rooms[ai],
      { cx: x2, cy: y2 } = rooms[bi];
    if (Math.random() < 0.15) {
      const mx = clamp(x1 + rng(-5, 5), 2, MW - 3),
        my = clamp(y1 + rng(-5, 5), 2, MH - 3);
      let tx = x1,
        ty = y1;
      while (tx !== mx) {
        map[ty][tx] = T.FLOOR;
        tx += tx < mx ? 1 : -1;
      }
      while (ty !== my) {
        map[ty][tx] = T.FLOOR;
        ty += ty < my ? 1 : -1;
      }
      while (tx !== x2) {
        map[ty][tx] = T.FLOOR;
        tx += tx < x2 ? 1 : -1;
      }
      while (ty !== y2) {
        map[ty][tx] = T.FLOOR;
        ty += ty < y2 ? 1 : -1;
      }
    } else if (Math.random() < 0.5) {
      while (x1 !== x2) {
        map[y1][x1] = T.FLOOR;
        x1 += x1 < x2 ? 1 : -1;
      }
      while (y1 !== y2) {
        map[y1][x1] = T.FLOOR;
        y1 += y1 < y2 ? 1 : -1;
      }
    } else {
      while (y1 !== y2) {
        map[y1][x1] = T.FLOOR;
        y1 += y1 < y2 ? 1 : -1;
      }
      while (x1 !== x2) {
        map[y1][x1] = T.FLOOR;
        x1 += x1 < x2 ? 1 : -1;
      }
    }
  }
  applyNormalLayoutVariant(map, rooms, pairs, normalLayout);
  /* 部屋の壁に出っ張りを追加（アイテム埋め込み候補となる怪しい壁を生成） */
  const suspiciousWalls = genProtrusions(map, rooms);

  const roomConn = Array(rooms.length).fill(0);
  for (const [ai2, bi2] of pairs) {
    roomConn[ai2]++;
    roomConn[bi2]++;
  }
  /* 出入り口が1つだけの部屋のみ店候補にする（店主1人で塞げる条件） */
  const shopPool = rooms
    .map((_, i) => i)
    .filter((i) => i !== 0 && i !== rooms.length - 1
      && roomConn[i] === 1
      && countRoomEntrances(rooms[i], map) === 1);
  /* 店出現確率40%（B1Fは50%） */
  const _shopChance = depth === 0 ? 0.50 : 0.40;
  let shopRoomIdx =
    shopPool.length > 0 && Math.random() < _shopChance ? pick(shopPool) : -1;
  const inShop = (x, y) =>
    shopRoomIdx >= 0 &&
    rooms[shopRoomIdx] &&
    x >= rooms[shopRoomIdx].x &&
    x < rooms[shopRoomIdx].x + rooms[shopRoomIdx].w &&
    y >= rooms[shopRoomIdx].y &&
    y < rooms[shopRoomIdx].y + rooms[shopRoomIdx].h;
  const su = { x: rooms[0].cx, y: rooms[0].cy };
  map[su.y][su.x] = T.SU;
  const sd = { x: rooms[rooms.length - 1].cx, y: rooms[rooms.length - 1].cy };
  map[sd.y][sd.x] = T.SD;
  const mons = [];
  for (let i = 0; i < rng(6, 10) + depth; i++) {
    const rm = rooms[rng(1, rooms.length - 1)];
    if (!rm || rm === rooms[shopRoomIdx]) continue;
    const mx = rng(rm.x + 1, rm.x + rm.w - 2),
      my = rng(rm.y + 1, rm.y + rm.h - 2);
    if (
      map[my]?.[mx] === T.FLOOR &&
      !mons.some((m) => m.x === mx && m.y === my)
    ) {
      mons.push(mkMon(depth, mx, my, 0.12, null, null, dungeonType, { existingMonsters: mons }));
    }
  }
  const items = [];
  const traps = [];
  const occ = (x, y) =>
    inShop(x, y) || items.some((i) => i.x === x && i.y === y) || mons.some(m => m.x === x && m.y === y) || traps.some(t => t.x === x && t.y === y);
  const lootFloor = depth + 1;
  const _ITEMS_POOL = lootPoolForDungeon(ITEMS.filter((it) => it.type !== "pen"), dungeonType, lootFloor);
  const _SB_POOL = lootPoolForDungeon(SPELLBOOKS, dungeonType, lootFloor);
  const _WAND_POOL = lootPoolForDungeon(WANDS, dungeonType, lootFloor);
  const _POT_POOL = lootPoolForDungeon(POTS, dungeonType, lootFloor);
  const _RING_POOL = lootPoolForDungeon(RINGS, dungeonType, lootFloor);
  const _BB_EXCLUDE = dungeonType === "beginner" ? ["identify"] : [];
  /* ── アイテム生成（統合重みプール・完全ランダム個数） ── */
  const _penPool = lootPoolForDungeon(ITEMS.filter((i) => i.type === "pen"), dungeonType, lootFloor);
  const _ugArrowPool = lootPoolForDungeon([ARROW_T, ...ITEMS.filter((i) => i.type === "arrow"), STONE_T, MAGIC_STONE_T], dungeonType, lootFloor);
  const _ugGens = [
    { w: 10, fn: () => ({ ...genFood(), id: uid() }) },
    { w: 10, fn: () => lootOrFood(_ITEMS_POOL.filter(i => i.type === "potion")) },
    { w:  8, fn: () => lootOrFood(_ITEMS_POOL.filter(i => i.type === "scroll")) },
    { w:  8, fn: () => {
      const t = pickLootFromPool(_WAND_POOL);
      if (!t) return { ...genFood(), id: uid() };
      return { ...t, id: uid(), charges: rollGeneratedWandCharges(t) };
    } },
    { w:  6, fn: () => lootOrFood(_ITEMS_POOL.filter(i => i.type === "weapon")) },
    { w:  5, fn: () => lootOrFood(_ITEMS_POOL.filter(i => i.type === "armor")) },
    { w:  6, fn: () => {
      const t = pickLootFromPool(_ugArrowPool);
      if (!t) return { ...ARROW_T, id: uid(), count: rollArrowBundleCount("矢", "floor") ?? rng(5, 12) };
      if (t.stone) return makeStone(rng(3, 8));
      if (t.magicStone) return makeMagicStone(rng(3, 8));
      const c = rollArrowBundleCount(t.name, "floor");
      return { ...t, id: uid(), count: c ?? rng(3, 8) };
    } },
    { w: 14, fn: () => {
      const range = ordinaryFloorGoldRange(depth + 1);
      return { name:"金貨", type:"gold", value: rng(range.min, range.max), tile:22, id: uid() };
    } },
    { w:  4, fn: () => lootOrFood(_SB_POOL) },
    { w:  4, fn: () => {
      const t = pickLootFromPool(_POT_POOL);
      if (!t) return { ...genFood(), id: uid() };
      const pot = { ...t, id: uid(), contents: [], capacity: randPotCapacity(t.potEffect) };
      if (t.potEffect === "imprison") pot.confinedMonsters = [];
      return pot;
    } },
    { w:  2, fn: () => {
      const t = pickLootFromPool(_RING_POOL);
      if (!t) return { ...genFood(), id: uid() };
      const ring = { ...t, id: uid() };
      applyGeneratedRingPlus(ring);
      return ring;
    } },
    { w:  2, fn: () => { if (!_penPool.length) return { ...genFood(), id: uid() }; const t = pickLootFromPool(_penPool); if (!t) return { ...genFood(), id: uid() }; return { ...t, id: uid(), charges: penInitialCharges(t) }; } },
    { w:  1, fn: () => (lootAllowedInDungeon(MAGIC_MARKER, dungeonType, lootFloor) ? { ...MAGIC_MARKER, id: uid(), charges: rng(1, 2) } : { ...genFood(), id: uid() }) },
  ];
  const _ugTotal = _ugGens.reduce((s, g) => s + g.w, 0);
  const _pickUG = () => {
    let r = Math.random() * _ugTotal;
    for (const g of _ugGens) { r -= g.w; if (r <= 0) return g.fn(); }
    return _ugGens[_ugGens.length - 1].fn();
  };
  /* 最序盤の通常フロアは、超上級を7〜8個にし、他難易度も現行より増やす。 */
  const _earlyFloor = depth <= 2;
  const _totalItems = _earlyFloor
    ? dungeonType === "legend" ? rng(7, 8)
      : dungeonType === "advanced" ? rng(5, 8)
        : dungeonType === "intermediate" ? rng(6, 11)
          : rng(6, 10)
    : dungeonType === "advanced" || dungeonType === "legend"
      ? rng(3, 6) : dungeonType === "intermediate" ? rng(4, 9) : rng(4, 8);
  for (let i = 0; i < _totalItems; i++) {
    const rm = pick(rooms);
    for (let _a = 0; _a < 30; _a++) {
      const ix = rng(rm.x, rm.x + rm.w - 1);
      const iy = rng(rm.y, rm.y + rm.h - 1);
      if (map[iy][ix] !== T.FLOOR || occ(ix, iy)) continue;
      const it = _pickUG();
      it.x = ix; it.y = iy;
      applyGeneratedBlessCurse(it, 0.10, 0.25);
      if (it.type === "weapon" || it.type === "armor") {
        const pr = Math.random();
        if (pr < 0.05 + depth * 0.01) it.plus = rng(2, 3);
        else if (pr < 0.2 + depth * 0.02) it.plus = 1;
        else it.plus = 0;
        maybeApplyInitialNegativeEquipmentPlus(it);
        maybeAttachRandomEquipmentAbility(it, 0.10);
      }
      items.push(it);
      break;
    }
  }
  /* 罠数：深さに比例して増加。浅い階は少なめ */
  const _trapBase = dungeonType === "advanced" || dungeonType === "legend" ? 0.5 : dungeonType === "intermediate" ? 0.3 : 0.2;
  const _trapGrowth = dungeonType === "advanced" || dungeonType === "legend" ? 1.0 : dungeonType === "intermediate" ? 0.7 : 0.4;
  const _trapMax = dungeonType === "advanced" || dungeonType === "legend" ? 20 : dungeonType === "intermediate" ? 14 : 8;
  const tc = Math.min(_trapMax, Math.max(0, Math.round(rooms.length * _trapBase + depth * _trapGrowth)));
  for (let i = 0; i < tc; i++) {
    const rm = pick(rooms);
    const tx = rng(rm.x + 1, rm.x + rm.w - 2),
      ty = rng(rm.y + 1, rm.y + rm.h - 2);
    if (
      map[ty][tx] === T.FLOOR &&
      !(tx === su.x && ty === su.y) &&
      !(tx === sd.x && ty === sd.y) &&
      !traps.some((t) => t.x === tx && t.y === ty) &&
      !occ(tx, ty)
    ) {
      const t = pickTrapFor(depth, dungeonType);
      traps.push({ ...t, id: uid(), x: tx, y: ty, revealed: false });
    }
  }
  /* 泉: 通常は60%→0個, 28%→1個, 9%→2個, 3%→3-4個。超上級は66%→0, 24%→1, 8%→2, 2%→3-4 */
  const _springRoll = Math.random();
  const _springCount = dungeonType === "legend"
    ? (_springRoll < 0.02 ? rng(3, 4) : _springRoll < 0.10 ? 2 : _springRoll < 0.34 ? 1 : 0)
    : (_springRoll < 0.03 ? rng(3, 4) : _springRoll < 0.12 ? 2 : _springRoll < 0.40 ? 1 : 0);
  const springs = [];
  for (let _si = 0; _si < _springCount; _si++) {
    for (let _sa = 0; _sa < 60; _sa++) {
      const rm = pick(rooms);
      const sx2 = rng(rm.x + 1, rm.x + rm.w - 2),
        sy2 = rng(rm.y + 1, rm.y + rm.h - 2);
      if (
        map[sy2][sx2] === T.FLOOR &&
        !(sx2 === su.x && sy2 === su.y) &&
        !(sx2 === sd.x && sy2 === sd.y) &&
        !traps.some((t) => t.x === sx2 && t.y === sy2) &&
        !occ(sx2, sy2) &&
        !springs.some((s) => s.x === sx2 && s.y === sy2)
      ) {
        springs.push(createSpring(sx2, sy2));
        break;
      }
    }
  }
  /* B1〜3の通常フロアは大箱を出やすくする。B4以降は難易度別の従来抽選。 */
  const _bbRoll = Math.random();
  const _bbCount = depth <= 2
    ? (_bbRoll < 0.05 ? rng(3, 4) : _bbRoll < 0.20 ? 2 : _bbRoll < 0.55 ? 1 : 0)
    : dungeonType === "legend"
      ? (_bbRoll < 0.04 ? rng(3, 4) : _bbRoll < 0.12 ? 2 : _bbRoll < 0.38 ? 1 : 0)
      : (_bbRoll < 0.05 ? rng(3, 4) : _bbRoll < 0.15 ? 2 : _bbRoll < 0.45 ? 1 : 0);
  const bigboxes = [];
  for (let bi = 0; bi < _bbCount; bi++) {
    const br = pick(rooms);
    for (let ba = 0; ba < 60; ba++) {
      const bx = rng(br.x + 1, br.x + br.w - 2),
        by = rng(br.y + 1, br.y + br.h - 2);
      if (map[by][bx] !== T.FLOOR) continue;
      if (bx === su.x && by === su.y) continue;
      if (bx === sd.x && by === sd.y) continue;
      if (traps.some((t) => t.x === bx && t.y === by)) continue;
      if (springs.some((s) => s.x === bx && s.y === by)) continue;
      if (items.some((i) => i.x === bx && i.y === by)) continue;
      if (bigboxes.some((b) => b.x === bx && b.y === by)) continue;
      if (occ(bx, by)) continue;
      const bbt = pickBB(_BB_EXCLUDE, dungeonType, depth);
      bigboxes.push({ id: uid(), x: bx, y: by, tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
      break;
    }
  }
  const vis = Array.from({ length: MH }, () => Array(MW).fill(false));
  const exp = Array.from({ length: MH }, () => Array(MW).fill(false));
  let shopData = null;
  if (shopRoomIdx >= 0) {
    const sr2 = rooms[shopRoomIdx];
    shopData = setupShopRoom(sr2, map, depth, items, mons, dungeonType);
    shopData.roomIdx = shopRoomIdx;
  }
  /* 隠し部屋・フロア用の追加オブジェクト */
  const statues = [];
  const gachaMachines = [];
  const altars = [];
  /* 隠し部屋を生成してアイテム等を配置 */
  const hiddenRooms = genHiddenRooms(map, depth);
  for (const hr of hiddenRooms) populateHiddenRoom(hr, map, depth, items, bigboxes, springs, traps, dungeonType, { statues, gachaMachines, altars });
  /* 壁埋めアイテムを生成（突起コーナーは高確率） */
  genWallItems(map, depth, items, suspiciousWalls, 0.70, dungeonType);
  /* 水地形を生成 — 店の部屋は除外 */
  const nonShopRooms = shopRoomIdx >= 0 ? rooms.filter((_, i) => i !== shopRoomIdx) : rooms;
  const waterItems = [];
  /* 浮島を先に生成（水リングマスのアイテムを waterItems に水没処理、島アイテム・回転板配置） */
  addFloatingIslands(map, nonShopRooms, depth, items, bigboxes, traps, mons, su, sd, dungeonType, waterItems, springs);
  /* 水溜まりを生成（浮島部屋はスキップ、中央を避けてコーナーに配置） */
  addWaterPools(map, nonShopRooms, su, sd, mons);
  /* 水タイルに被った罠・アイテムを後処理 */
  for (let ti = traps.length - 1; ti >= 0; ti--) {
    if (map[traps[ti].y][traps[ti].x] === T.WATER) traps.splice(ti, 1);
  }
  for (let ii = items.length - 1; ii >= 0; ii--) {
    const it = items[ii];
    if (map[it.y]?.[it.x] !== T.WATER) continue;
    if (!waterItems.some(wi => wi.x === it.x && wi.y === it.y)) {
      let sunk = it;
      if (it.type === "scroll")   sunk = { ...it, effect: "blank", name: "白紙の巻物" };
      else if (it.type === "spellbook") { const { spell, ...rest } = it; sunk = { ...rest, name: "白紙の魔法書" }; }
      waterItems.push({ x: it.x, y: it.y, item: sunk });
    }
    items.splice(ii, 1);
  }
  /* 水タイルになった大箱を削除 */
  for (let bi = bigboxes.length - 1; bi >= 0; bi--) {
    if (map[bigboxes[bi].y]?.[bigboxes[bi].x] === T.WATER) bigboxes.splice(bi, 1);
  }
  /* 水タイルになった泉は近くの空いた床へ移す（移せなければ削除） */
  for (let si = springs.length - 1; si >= 0; si--) {
    const sp = springs[si];
    if (map[sp.y]?.[sp.x] !== T.WATER) continue;
    let moved = false;
    for (let r = 1; r <= 6 && !moved; r++) {
      for (let yy = sp.y - r; yy <= sp.y + r && !moved; yy++) {
        for (let xx = sp.x - r; xx <= sp.x + r && !moved; xx++) {
          if (map[yy]?.[xx] !== T.FLOOR) continue;
          if ((xx === su.x && yy === su.y) || (xx === sd.x && yy === sd.y)) continue;
          if (items.some((i) => i.x === xx && i.y === yy)) continue;
          if (traps.some((t) => t.x === xx && t.y === yy)) continue;
          if (bigboxes.some((b) => b.x === xx && b.y === yy)) continue;
          if (springs.some((s) => s !== sp && s.x === xx && s.y === yy)) continue;
          if (mons.some((m) => monsterOccupiesCell(m, xx, yy))) continue;
          sp.x = xx; sp.y = yy; moved = true;
        }
      }
    }
    if (!moved) springs.splice(si, 1);
  }
  /* 浮島・水溜まりともに canCirculateRoom（BFS）により部屋外周・通路口間の導通が保証されているため、中央水タイルの強制床戻しは不要 */
  /* waterOnlyモンスター（わてり等）を水タイルに配置 — 全水面操作の後に行う */
  {
    const _waterTiles = [];
    for (let _wy = 0; _wy < MH; _wy++)
      for (let _wx = 0; _wx < MW; _wx++)
        if (map[_wy][_wx] === T.WATER && !mons.some(mn => mn.x === _wx && mn.y === _wy))
          _waterTiles.push([_wx, _wy]);
    const _wCount = Math.min(Math.floor(_waterTiles.length / 4), rng(0, 2) + (depth >= 5 ? 1 : 0));
    for (let _wi = 0; _wi < _wCount; _wi++) {
      if (_waterTiles.length === 0) break;
      const _idx = rng(0, _waterTiles.length - 1);
      const [_wx, _wy] = _waterTiles.splice(_idx, 1)[0];
      if (mons.some(mn => mn.x === _wx && mn.y === _wy)) continue;
      const pickedWaterMonster = pickWaterOnlyMonsterDef(depth, dungeonType, { existingMonsters: mons });
      if (!pickedWaterMonster) continue;
      mons.push(makeMonsterFromBase(
        pickedWaterMonster.base,
        pickedWaterMonster.spawnLevel,
        _wx,
        _wy,
        { dormant: false },
      ));
    }
  }
  const monsterHouseRoom = tryGenerateFloorMonsterHouse({
    rooms, depth, map, mons, items, traps, springs, bigboxes, su, sd, dungeonType,
    chance: MONSTER_HOUSE_FLOOR_CHANCE.normal,
    shopRoomIdx,
  });
  const _floor = {
    map,
    rooms,
    monsters: mons,
    items,
    traps,
    springs,
    bigboxes,
    stairUp: su,
    stairDown: sd,
    visible: vis,
    explored: exp,
    shop: shopData,
    pentacles: [],
    waterItems,
    monsterHouseRoom,
    hiddenRooms,
    dungeonType,
    vents: [],
    statues,
    gachaMachines,
    altars,
    layoutVariant: normalLayout,
  };
  attachFloorGimmicks(_floor, depth);
  return _floor;
}

/* ===== 最下層変換 ===== */
export const GOAL_ITEMS = {
  tutorial:     { name:"訓練の証",         type:"goal", desc:"最深部で手に入れ、B1Fの上り階段から地上へ持ち帰ればチュートリアル完了。", tile:190 },
  beginner:     { name:"輝く宝玉",       type:"goal", desc:"地上に持ち帰ればダンジョン踏破の証となる。", tile:190 },
  intermediate: { name:"深紅の魔石",     type:"goal", desc:"強大な魔力を秘めた石。地上に持ち帰ろう。",   tile:191 },
  advanced:     { name:"伝説の王冠",     type:"goal", desc:"かつての王が残した冠。地上に持ち帰ろう。",   tile:192 },
  legend:       { name:"深淵の禁書",     type:"goal", desc:"深淵の底に封じられた禁断の書。地上に持ち帰れば真の伝説の冒険者だ。", tile:193 },
};

/** 最終フロアの目標アイテムを置く座標（本来の下り階段位置） */
export function getLastFloorGoalPosition(dg) {
  if (dg?.stairDown) return { x: dg.stairDown.x, y: dg.stairDown.y };
  if (dg?.lastFloorGoalPos) return { x: dg.lastFloorGoalPos.x, y: dg.lastFloorGoalPos.y };
  const gr = dg?.rooms?.[dg.rooms.length - 1];
  return gr
    ? { x: gr.cx ?? (gr.x + Math.floor(gr.w / 2)), y: gr.cy ?? (gr.y + Math.floor(gr.h / 2)) }
    : { x: 0, y: 0 };
}

/** キーアイテム周囲2マス（チェビシェフ距離1〜2）の床を壊せる壁で囲う。 */
export function buildGoalBarrier(dg, goalPos, { avoidPos = null } = {}) {
  if (!dg?.map || !goalPos || dg.dungeonType === "tutorial" || dg.floorType === "tutorialFloor") return [];
  const gx = goalPos.x;
  const gy = goalPos.y;
  const shops = getShops(dg);
  const inBarrierZone = (x, y) => Math.max(Math.abs(x - gx), Math.abs(y - gy)) <= 2;
  const inShopRoom = (x, y) => shops.some((shop) => {
    const r = shop?.room;
    return r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  });
  const isAvoidPos = (x, y) =>
    (dg.stairUp && x === dg.stairUp.x && y === dg.stairUp.y) ||
    (avoidPos && x === avoidPos.x && y === avoidPos.y);
  const hasAltarAt = (x, y) => Array.isArray(dg.altars) && dg.altars.some((a) => a.x === x && a.y === y);

  const candidates = [];
  const candidateKeys = new Set();
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = gx + dx;
      const y = gy + dy;
      if (x < 1 || x >= MW - 1 || y < 1 || y >= MH - 1) continue;
      if (dg.map[y]?.[x] !== T.FLOOR) continue;
      if (isAvoidPos(x, y) || inShopRoom(x, y) || hasAltarAt(x, y)) continue;
      candidates.push({ x, y });
      candidateKeys.add(`${x},${y}`);
    }
  }
  if (candidates.length === 0) return [];

  const goalRoom = dg.rooms?.find((r) => gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h) || null;
  const isInGoalRoom = (x, y) => !!goalRoom && x >= goalRoom.x && x < goalRoom.x + goalRoom.w && y >= goalRoom.y && y < goalRoom.y + goalRoom.h;
  const objectLists = [
    dg.items, dg.traps, dg.springs, dg.bigboxes, dg.statues, dg.altars,
    dg.gachaMachines, dg.vents, dg.dimensionalVaults, dg.pentacles, dg.oilyTiles,
  ];
  const isObjectAt = (x, y) => objectLists.some((list) => Array.isArray(list) && list.some((obj) => obj && obj.x === x && obj.y === y));
  const isMonsterAt = (x, y) => Array.isArray(dg.monsters) && dg.monsters.some((m) => monsterOccupiesCell(m, x, y));

  const findFreeOutsideCell = (prefX, prefY, { avoidObjects = true } = {}) => {
    let best = null;
    let bestScore = Infinity;
    for (let y = 1; y < MH - 1; y++) {
      for (let x = 1; x < MW - 1; x++) {
        if (dg.map[y]?.[x] !== T.FLOOR) continue;
        if (inBarrierZone(x, y) || isAvoidPos(x, y) || inShopRoom(x, y)) continue;
        if (isMonsterAt(x, y)) continue;
        if (avoidObjects && isObjectAt(x, y)) continue;
        const dist = Math.max(Math.abs(x - prefX), Math.abs(y - prefY));
        const score = (isInGoalRoom(x, y) ? 0 : 10000) + dist;
        if (score < bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    return best;
  };

  const blockedKeys = new Set();

  /* 結界予定マスに重なるモンスターを範囲外の空き床へ退避 */
  for (const m of (dg.monsters || [])) {
    const overlapping = candidates.some((c) => monsterOccupiesCell(m, c.x, c.y));
    if (!overlapping) continue;
    let dest = null;
    if (monsterBodySize(m) > 1) {
      let bestScore = Infinity;
      for (let y = 1; y < MH - 1; y++) {
        for (let x = 1; x < MW - 1; x++) {
          if (!canSpawnLargeMonsterAt(dg, m, x, y)) continue;
          const bodyCells = monsterBodyCells(m, x, y);
          const ok = bodyCells.every((cell) =>
            dg.map[cell.y]?.[cell.x] === T.FLOOR &&
            !inBarrierZone(cell.x, cell.y) &&
            !isAvoidPos(cell.x, cell.y) &&
            !inShopRoom(cell.x, cell.y),
          );
          if (!ok) continue;
          const dist = Math.max(Math.abs(x - m.x), Math.abs(y - m.y));
          const score = (isInGoalRoom(x, y) ? 0 : 10000) + dist;
          if (score < bestScore) {
            bestScore = score;
            dest = { x, y };
          }
        }
      }
    } else {
      dest = findFreeOutsideCell(m.x, m.y, { avoidObjects: true }) || findFreeOutsideCell(m.x, m.y, { avoidObjects: false });
    }
    if (dest) {
      m.x = dest.x;
      m.y = dest.y;
      if (m.lastPx !== undefined) m.lastPx = dest.x;
      if (m.lastPy !== undefined) m.lastPy = dest.y;
      if (m.disguisedAsItem) {
        const disguise = (dg.items || []).find((it) => it.itemMimicId === m.id);
        if (disguise) {
          disguise.x = dest.x;
          disguise.y = dest.y;
        }
      }
    } else {
      for (const cell of monsterBodyCells(m)) {
        const key = `${cell.x},${cell.y}`;
        if (candidateKeys.has(key)) blockedKeys.add(key);
      }
    }
  }

  /* 結界予定マスに重なるアイテム・罠・設備を範囲外の空き床へ退避 */
  for (const it of (dg.items || [])) {
    if (!it || it.type === "goal" || it.wallEmbedded || it.itemMimicId) continue;
    const key = `${it.x},${it.y}`;
    if (!candidateKeys.has(key) || blockedKeys.has(key)) continue;
    if (it.shopPrice) {
      blockedKeys.add(key);
      continue;
    }
    const dest = findFreeOutsideCell(it.x, it.y, { avoidObjects: true });
    if (dest) {
      it.x = dest.x;
      it.y = dest.y;
    }
  }

  for (const list of [dg.traps, dg.oilyTiles]) {
    for (const obj of (list || [])) {
      if (!obj) continue;
      const key = `${obj.x},${obj.y}`;
      if (!candidateKeys.has(key) || blockedKeys.has(key)) continue;
      const dest = findFreeOutsideCell(obj.x, obj.y, { avoidObjects: true });
      if (dest) {
        obj.x = dest.x;
        obj.y = dest.y;
      }
    }
  }

  const fixtureLists = [
    dg.springs, dg.bigboxes, dg.statues, dg.gachaMachines,
    dg.vents, dg.dimensionalVaults, dg.pentacles,
  ];
  for (const list of fixtureLists) {
    for (const obj of (list || [])) {
      if (!obj) continue;
      const key = `${obj.x},${obj.y}`;
      if (!candidateKeys.has(key) || blockedKeys.has(key)) continue;
      const dest = findFreeOutsideCell(obj.x, obj.y, { avoidObjects: true });
      if (dest) {
        obj.x = dest.x;
        obj.y = dest.y;
      } else {
        blockedKeys.add(key);
      }
    }
  }

  const placed = [];
  const existingKeys = new Set((dg.goalBarrierCells || []).map((c) => `${c.x},${c.y}`));
  const merged = Array.isArray(dg.goalBarrierCells) ? [...dg.goalBarrierCells] : [];
  for (const { x, y } of candidates) {
    const key = `${x},${y}`;
    if (blockedKeys.has(key)) continue;
    dg.map[y][x] = T.BWALL;
    placed.push({ x, y });
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      merged.push({ x, y });
    }
  }
  dg.goalBarrierCells = merged;
  return placed;
}

/** キーアイテム取得時に、残っている結界の壊せる壁を全て崩す。 */
export function shatterGoalBarrier(stateOrDungeon, messages = null, player = null) {
  if (!stateOrDungeon) return 0;
  const currentDg = stateOrDungeon.dungeon || stateOrDungeon;
  const floors = new Set([currentDg, ...Object.values(stateOrDungeon.floors || {})].filter(Boolean));
  const pl = player || stateOrDungeon.player || null;
  let brokenTotal = 0;
  let brokenCurrent = 0;
  for (const f of floors) {
    if (!Array.isArray(f.goalBarrierCells) || f.goalBarrierCells.length === 0) continue;
    for (const { x, y } of f.goalBarrierCells) {
      if (f.map?.[y]?.[x] === T.BWALL) {
        f.map[y][x] = T.FLOOR;
        brokenTotal++;
        if (f === currentDg) brokenCurrent++;
        for (const it of (f.items || [])) {
          if (it && it.x === x && it.y === y && it.wallEmbedded) {
            uncoverWallEmbeddedItem(it, f, pl);
          }
        }
      }
    }
    f.goalBarrierCells = [];
  }
  if (brokenCurrent > 0 && Array.isArray(messages)) {
    messages.push("キーアイテムの周りの壊せる壁が全て崩れ去った！");
  }
  return brokenTotal;
}

export function prepareLastFloor(dg, dungeonType) {
  const _goalPos = getLastFloorGoalPosition(dg);
  /* 下り階段を床に変更 */
  if (dg.stairDown) {
    dg.map[dg.stairDown.y][dg.stairDown.x] = T.FLOOR;
    dg.stairDown = null;
  }
  /* 本来の下り階段位置を記録し、そこへ目標アイテムを配置 */
  dg.lastFloorGoalPos = _goalPos;
  const tmpl = GOAL_ITEMS[dungeonType] || GOAL_ITEMS.beginner;
  const goalItem = { ...tmpl, id: uid(), x: _goalPos.x, y: _goalPos.y };
  markItemIdentifiedForDungeon(goalItem, dg);
  dg.items.push(goalItem);
  dg.isLastFloor = true;
  if (dungeonType !== "tutorial" && dg.floorType !== "tutorialFloor") {
    buildGoalBarrier(dg, _goalPos);
  }
}

/* ===== 隠し宝部屋（最下層の落とし穴で到達） ===== */
export function genTreasureRoom(depth, dungeonType = null) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const makeChamber = (x, y, w, h) => ({
    x, y, w, h,
    cx: x + Math.floor(w / 2),
    cy: y + Math.floor(h / 2),
  });
  const carveChamber = (chamber) => {
    for (let dy = 0; dy < chamber.h; dy++)
      for (let dx = 0; dx < chamber.w; dx++)
        map[chamber.y + dy][chamber.x + dx] = T.FLOOR;
  };

  /* 報酬密度が出るよう、宝物庫とレア部屋でサイズを分けてコンパクトにする。 */
  const isVault = Math.random() < 0.20;
  const roomW = isVault ? 5 : rng(4, 5), roomH = 4;
  const room = makeChamber(
    Math.floor(MW / 2) - Math.floor(roomW / 2),
    Math.floor(MH / 2) - Math.floor(roomH / 2),
    roomW,
    roomH,
  );
  room.preRolledVault = isVault;
  const rooms = [room];
  carveChamber(room);

  /* 上り階段のみ（最下層に戻る）。中心の報酬部屋から遠くならない位置に置く。 */
  const su = { x: room.cx + rng(-1, 1), y: room.cy + rng(-1, 1) };
  map[su.y][su.x] = T.SU;

  /* 固定品目は置かず、強化版の隠し部屋報酬を一つの広間にまとめる。 */
  const rewardArea = room;
  const items = [], bigboxes = [], springs = [], traps = [];
  populateHiddenRoom(rewardArea, map, depth, items, bigboxes, springs, traps, dungeonType, { luxury: true });
  const vis = Array.from({ length: MH }, () => Array(MW).fill(false));
  const exp = Array.from({ length: MH }, () => Array(MW).fill(false));
  return {
    map, rooms, monsters: [], items, traps, springs, bigboxes,
    stairUp: su, stairDown: null, visible: vis, explored: exp,
    shop: null, pentacles: [], waterItems: [], hiddenRooms: [], monsterHouseRoom: null,
    floorType: "treasureRoom", isTreasureRoom: true,
    noNaturalSpawn: true,
    /* 自然湧きはしないが、召喚罠・召喚の巻物用に最下層の敵プールを載せる */
    dungeonType: dungeonType || null,
    spawnFloor: depth,
    maxFloors: depth,
    maxReachedFloor: depth,
  };
}

/* ===== DEBUG DUNGEON SHARED HELPERS ===== */
/* アイテム部屋（上半分）とモンスター部屋（下半分）を分けた2部屋レイアウトを生成 */
function makeDebugLayout() {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));

  /* アイテム部屋: rows 1-17, cols 1-(MW-2) */
  const IR = { x: 1, y: 1, w: MW - 2, h: 17 };
  for (let dy = 0; dy < IR.h; dy++)
    for (let dx = 0; dx < IR.w; dx++) map[IR.y + dy][IR.x + dx] = T.FLOOR;

  /* モンスター部屋: rows 19-28, cols 1-(MW-2) — row 18は壁で隔離 */
  const MR = { x: 1, y: 19, w: MW - 2, h: 10 };
  for (let dy = 0; dy < MR.h; dy++)
    for (let dx = 0; dx < MR.w; dx++) map[MR.y + dy][MR.x + dx] = T.FLOOR;
  /* デバッグB1Fでは、全モンスターを実際に見に行けるよう中央に通路を1本だけ開ける */
  map[18][Math.floor(MW / 2)] = T.FLOOR;

  const su = { x: IR.x + 1, y: IR.y + 1 };
  map[su.y][su.x] = T.SU;
  const sd = { x: IR.x + IR.w - 2, y: IR.y + IR.h - 2 };
  map[sd.y][sd.x] = T.SD;

  /* アイテム部屋用nextPos */
  const items = [], traps = [], springs = [], bigboxes = [], mons = [];
  const occI = (x, y) =>
    items.some(i => i.x === x && i.y === y) ||
    traps.some(t => t.x === x && t.y === y) ||
    springs.some(s => s.x === x && s.y === y) ||
    bigboxes.some(b => b.x === x && b.y === y);
  let ic = IR.x + 2, ir = IR.y + 2;
  const nextItemPos = () => {
    while (occI(ic, ir) || (ic === su.x && ir === su.y) || (ic === sd.x && ir === sd.y)) {
      ic++;
      if (ic >= IR.x + IR.w - 1) { ic = IR.x + 2; ir++; }
      if (ir >= IR.y + IR.h - 1) break;
    }
    const pos = { x: ic, y: ir };
    ic++;
    if (ic >= IR.x + IR.w - 1) { ic = IR.x + 2; ir++; }
    return pos;
  };

  /* モンスター部屋用nextPos */
  const occM = (x, y) => mons.some(m => m.x === x && m.y === y);
  let mc = MR.x + 2, mr = MR.y + 1;
  const nextMonPos = () => {
    while (occM(mc, mr)) {
      mc++;
      if (mc >= MR.x + MR.w - 1) { mc = MR.x + 2; mr++; }
      if (mr >= MR.y + MR.h - 1) break;
    }
    const pos = { x: mc, y: mr };
    mc++;
    if (mc >= MR.x + MR.w - 1) { mc = MR.x + 2; mr++; }
    return pos;
  };

  const IR_room = { x: IR.x, y: IR.y, w: IR.w, h: IR.h, cx: IR.x + Math.floor(IR.w / 2), cy: IR.y + Math.floor(IR.h / 2) };
  const MR_room = { x: MR.x, y: MR.y, w: MR.w, h: MR.h, cx: MR.x + Math.floor(MR.w / 2), cy: MR.y + Math.floor(MR.h / 2) };
  return { map, su, sd, items, traps, springs, bigboxes, mons, nextItemPos, nextMonPos, rooms: [IR_room, MR_room] };
}

/* モンスター部屋に全MONSを配置（休眠状態） */
function placeDebugMons(mons, nextMonPos) {
  for (const tmpl of MONS) {
    const p = nextMonPos();
    mons.push({
      ...tmpl, id: uid(), x: p.x, y: p.y, maxHp: tmpl.hp,
      hp: tmpl.hp, turnAccum: 0, aware: false,
      dir: { x: 1, y: 0 }, lastPx: 0, lastPy: 0, patrolTarget: null,
      dormant: true, dormantHouse: true,
    });
  }
}

/* ===== DEBUG DUNGEON B1F (全アイテム・全杖・壺・魔法書・全罠 + 敵は隔離部屋) ===== */
export function genDebugDungeon() {
  const { map, su, sd, items, traps, springs, bigboxes, mons, nextItemPos, nextMonPos, rooms } = makeDebugLayout();

  /* アイテム部屋: ITEMS + WANDS + SPELLBOOKS + POTS + TRAPS + 泉 */
  for (const tmpl of ITEMS) {
    const p = nextItemPos();
    const it = { ...tmpl, id: uid(), x: p.x, y: p.y };
    if (it.type === 'gold') it.value = 9999;
    if (it.type === 'pen') it.charges = penInitialCharges(it);
    items.push(it);
  }
  for (const tmpl of WANDS) {
    const p = nextItemPos();
    items.push({ ...tmpl, charges: tmpl.maxCharges ?? tmpl.charges ?? 5, id: uid(), x: p.x, y: p.y });
  }
  for (const tmpl of SPELLBOOKS) {
    const p = nextItemPos();
    items.push({ ...tmpl, id: uid(), x: p.x, y: p.y });
  }
  for (const tmpl of POTS) {
    const p = nextItemPos();
    items.push({ ...tmpl, id: uid(), x: p.x, y: p.y, contents: [] });
  }
  for (const tmpl of TRAPS) {
    const p = nextItemPos();
    traps.push(createTrapInstance(tmpl, { id: uid(), x: p.x, y: p.y, revealed: true }));
  }
  /* 食料（生×4, 調理済み×4） */
  for (let i = 0; i < 8; i++) {
    const p = nextItemPos();
    items.push({ ...genFood(), id: uid(), x: p.x, y: p.y });
  }
  /* 泉×4 */
  for (let i = 0; i < 4; i++) {
    const sp = nextItemPos();
    springs.push(createSpring(sp.x, sp.y));
  }
  /* 大箱：各種1つずつ */
  for (const bbt of BB_TYPES) {
    const p = nextItemPos();
    bigboxes.push({ id: uid(), x: p.x, y: p.y, tile: TI.BIGBOX, kind: bbt.kind, name: bbt.name, capacity: bbt.cap(), contents: [] });
  }
  /* 指輪：全種類を1つずつ */
  for (const tmpl of RINGS) {
    const p = nextItemPos();
    const it = { ...tmpl, id: uid(), x: p.x, y: p.y };
    applyGeneratedRingPlus(it);
    items.push(it);
  }

  /* モンスター隔離部屋 */
  placeDebugMons(mons, nextMonPos);

  /* 水地形テスト用：アイテム部屋右下に5×5の水地形を設置 */
  for (let _wy = 12; _wy <= 16; _wy++)
    for (let _wx = 51; _wx <= 55; _wx++)
      if (map[_wy]?.[_wx] === T.FLOOR) map[_wy][_wx] = T.WATER;

  const { visible, explored } = mkVis();
  const dungeon = {
    map, rooms, monsters: mons, items, traps, springs, bigboxes,
    stairUp: su, stairDown: sd, visible, explored,
    shop: null, hiddenRooms: [], monsterHouseRoom: null, waterItems: [],
    isBigRoom: true, floorType: "debugDungeon",
    noNaturalSpawn: true,
  };
  return attachDebugSpecialFixtures(dungeon, 0);
}

/* ===== DEBUG DUNGEON B2F以降 (祝福・呪いアイテム + 敵は隔離部屋) ===== */
export function genDebugDungeonFloor2() {
  const { map, su, sd, items, traps, springs, bigboxes, mons, nextItemPos, nextMonPos, rooms } = makeDebugLayout();

  /* 祝福版・呪い版を各アイテム/杖/魔法書ごとに配置 */
  const blessedCursedTargets = [
    ...ITEMS.filter(t => t.type !== 'gold'),
    ...WANDS,
    ...SPELLBOOKS,
    ...RINGS,
  ];
  for (const variant of [{ blessed: true }, { cursed: true }]) {
    for (const tmpl of blessedCursedTargets) {
      const p = nextItemPos();
      const it = { ...tmpl, ...variant, id: uid(), x: p.x, y: p.y };
      if (tmpl.type === 'wand') it.charges = tmpl.maxCharges ?? tmpl.charges ?? 5;
      else if (tmpl.type === 'pen') it.charges = penInitialCharges(it);
      else if (tmpl.type === 'ring') applyGeneratedRingPlus(it);
      items.push(it);
    }
  }
  /* 壺（祝呪なし）*/
  for (const tmpl of POTS) {
    const p = nextItemPos();
    items.push({ ...tmpl, id: uid(), x: p.x, y: p.y, contents: [] });
  }
  /* 泉 */
  const sp = nextItemPos();
  springs.push(createSpring(sp.x, sp.y));

  /* モンスター隔離部屋 */
  /* 2階デバッグ：ワッカとウィンドメイジのLv1〜3のみ配置 */
  const _f2Kinds = ["wokka", "windmage"];
  const _f2Mons = MONS.filter(m => _f2Kinds.includes(m.baseKind));
  for (const tmpl of _f2Mons) {
    for (let lv = 1; lv <= 3; lv++) {
      const _mp = nextMonPos();
      const _base = lv === 1 ? { ...tmpl } : { ...tmpl, ...(MON_LEVELS[tmpl.baseKind]?.[lv - 2] || {}) };
      mons.push({
        ..._base, id: uid(), x: _mp.x, y: _mp.y, maxHp: _base.hp,
        hp: _base.hp, turnAccum: 0, aware: false, monLevel: lv,
        dir: { x: 1, y: 0 }, lastPx: 0, lastPy: 0, patrolTarget: null,
        dormant: true, dormantHouse: true,
        ...(tmpl.subtype ? { subtype: tmpl.subtype } : {}),
        ...(tmpl.wandEffect ? { wandEffect: tmpl.wandEffect } : {}),
        ...(tmpl.randomStatusWands ? { randomStatusWands: true } : {}),
        ...(tmpl.randomElementalWands ? { randomElementalWands: true } : {}),
      });
    }
  }

  const { visible, explored } = mkVis();
  const dungeon = {
    map, rooms, monsters: mons, items, traps, springs, bigboxes,
    stairUp: su, stairDown: sd, visible, explored,
    shop: null, hiddenRooms: [], monsterHouseRoom: null, waterItems: [],
    isBigRoom: true, floorType: "debugDungeon",
  };
  return attachDebugSpecialFixtures(dungeon, 1);
}

export const DEBUG_SPECIAL_FLOORS = Object.freeze([
  { id: "bigRoom", label: "ビッグルーム", gen: (depth, type) => genBigRoom(depth, type) },
  { id: "middleRoom", label: "中部屋", gen: (depth, type) => genMiddleRoom(depth, type) },
  { id: "miniRoom", label: "ミニ部屋", gen: (depth, type) => genMiniRoom(depth, type) },
  { id: "shoppingMall", label: "ショッピングモール", gen: (depth, type) => genShoppingMall(depth, type) },
  { id: "spinFloor", label: "回転板フロア", gen: (depth, type) => genSpinFloor(depth, type) },
  { id: "corridorFloor", label: "迷路廊下", gen: (depth, type) => genCorridorFloor(depth, type) },
  { id: "gridRoom", label: "格子の大部屋", gen: (depth, type) => genGridRoom(depth, type) },
  { id: "ringCorridorFloor", label: "環状回廊", gen: (depth, type) => genRingCorridorFloor(depth, type) },
  { id: "caveFloor", label: "洞窟フロア", gen: (depth, type) => genCaveFloor(depth, type) },
  { id: "floodedFloor", label: "水浸しフロア", gen: (depth, type) => genFloodedFloor(depth, type) },
  { id: "twinWingFloor", label: "二翼フロア", gen: (depth, type) => genTwinWingFloor(depth, type) },
  { id: "bossFloor", label: "ボスフロア", gen: (depth, type) => genBossFloor(Math.max(4, depth), type) },
]);

export function generateDebugSpecialFloor(id, depth = 3, dungeonType = "beginner") {
  const spec = DEBUG_SPECIAL_FLOORS.find((entry) => entry.id === id);
  if (!spec) return null;
  const d = spec.gen(Math.max(0, depth), dungeonType);
  d.dungeonType = dungeonType;
  if (spec.id !== "bossFloor") attachFloorGimmicks(d, Math.max(0, depth));
  return d;
}

/* ===== DEBUG DUNGEON フロア別生成 (2F=店, 3-4F=特殊, 5F=ボス) ===== */
export function genDebugFloorByDepth(nd, dungeonType = "beginner") {
  /* nd は実際の階数 (2,3,4,5...) */
  if (nd === 2) {
    const d = genShoppingMall(1, dungeonType); d.dungeonType = dungeonType; return attachDebugSpecialFixtures(d, nd - 1);
  }
  if (nd === 3 || nd === 4) {
    const specials = DEBUG_SPECIAL_FLOORS.filter((entry) => entry.id !== "bossFloor" && entry.id !== "shoppingMall");
    const d = pick(specials).gen(nd - 1, dungeonType); d.dungeonType = dungeonType; return attachDebugSpecialFixtures(d, nd - 1);
  }
  if (nd === 5) {
    const d = genBossFloor(4, dungeonType); d.dungeonType = dungeonType; return attachDebugSpecialFixtures(d, nd - 1);
  }
  /* 6階以降は通常生成 */
  const d = genDungeon(nd - 1, dungeonType);
  return attachDebugSpecialFixtures(d, nd - 1);
}

/* ===== TUTORIAL DUNGEON (全3階固定コンテンツ) ===== */

/* 3部屋＋L字通路でチュートリアルマップを組み立てるヘルパー */
function buildTutorialMap(rs, corrs) {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.WALL));
  const rooms = rs.map(r => {
    for (let ry = r.y; ry < r.y + r.h; ry++)
      for (let rx = r.x; rx < r.x + r.w; rx++)
        map[ry][rx] = T.FLOOR;
    return { x: r.x, y: r.y, w: r.w, h: r.h, cx: r.x + Math.floor(r.w / 2), cy: r.y + Math.floor(r.h / 2) };
  });
  for (const [i, j] of corrs) {
    const a = rooms[i], b = rooms[j];
    const xMin = Math.min(a.cx, b.cx), xMax = Math.max(a.cx, b.cx);
    for (let x = xMin; x <= xMax; x++) if (map[a.cy]?.[x] !== undefined) map[a.cy][x] = T.FLOOR;
    const yMin = Math.min(a.cy, b.cy), yMax = Math.max(a.cy, b.cy);
    for (let y = yMin; y <= yMax; y++) if (map[y]?.[b.cx] !== undefined) map[y][b.cx] = T.FLOOR;
  }
  return { map, rooms };
}

export function genTutorialFloor(floorNum, opts = {}) {
  const mb = opts.mobile ?? false;
  const RA = { x: 6, y: 4, w: 9, h: 6 };
  const RB = { x: 22, y: 4, w: 9, h: 6 };
  const RC = { x: 22, y: 15, w: 9, h: 6 };
  const RD = { x: 6, y: 15, w: 9, h: 6 };
  const isChoiceFloor = floorNum === 2;
  const isReturnFloor = floorNum >= 3;
  const { map, rooms } = isChoiceFloor
    ? buildTutorialMap([RA, RB, RC, RD], [[0, 1], [1, 2], [0, 3], [3, 2]])
    : isReturnFloor
      ? buildTutorialMap([RA, RB, RC, RD], [[0, 1], [1, 2], [2, 3]])
      : buildTutorialMap([RA, RB, RC], [[0, 1], [1, 2]]);

  const su = { x: 7, y: 5 };
  const sd = { x: 29, y: 19 };
  map[su.y][su.x] = T.SU;
  if (!isReturnFloor) map[sd.y][sd.x] = T.SD;

  const items = [];
  const monsters = [];
  const traps = [];
  const springs = [];
  const bigboxes = [];

  const mkSign = (x, y, text) => {
    items.push({ id: uid(), type: "sign", name: "看板", x, y, tile: TI.SIGN, text, noPickup: true, discovered: true });
  };
  const mkMon = (kind, x, y) => {
    const tmpl = MONS.find(m => m.baseKind === kind);
    if (!tmpl) return;
    monsters.push({ ...tmpl, id: uid(), x, y, maxHp: tmpl.hp, baseSpeed: tmpl.speed, turnAccum: 0, aware: false, dir: { x: 0, y: 0 }, lastPx: x, lastPy: y, dormant: true, monLevel: 1, spawnLevel: 1, patrolTarget: null });
  };

  if (floorNum === 1) {
    mkSign(10, 5, [
      mb
        ? "矢印ボタンで移動。敵の方向へ進むと攻撃する。"
        : "矢印キー・テンキーで移動。敵の方向へ進むと攻撃する。",
      "こちらが1回行動すると、敵も1回行動する。まずは床の装備を拾おう。",
      mb
        ? "袋ボタンから、床のロングソードと鎖帷子を装備してみよう。"
        : "Xキーで持ち物を開き、床のロングソードと鎖帷子を装備してみよう。",
    ]);
    const sword = ITEMS.find(i => i.name === "ロングソード");
    const armor = ITEMS.find(i => i.name === "鎖帷子");
    items.push({ ...sword, id: uid(), x: 9, y: 8, plus: 0, fullIdent: true, bcKnown: true });
    items.push({ ...armor, id: uid(), x: 12, y: 8, plus: 0, fullIdent: true, bcKnown: true });
    mkMon("rat", 24, 7);
    mkMon("rat", 27, 18);
    mkSign(23, 16, [
      "傷ついても、満腹なら歩くうちにHPが回復する。食料は空腹になるまで取っておいてもいい。",
      mb ? "「>」の上で足ボタンを押すと次の階へ進む。" : "「>」の上でFキーを押すと次の階へ進む。",
    ]);

  } else if (floorNum === 2) {
    mkSign(10, 5, [
      "正面のゴブリンは殴り合うと危険。眠りの杖を使うか、別の道を探そう。",
      mb ? "杖は袋から「振る」を選び、方向ボタンで狙う。" : "杖は持ち物から「振る」を選び、方向キーで狙う。",
      "敵を全部倒す必要はない。階段へ着けば十分だ。",
    ]);
    const sleepWand = WANDS.find(w => w.effect === "sleep");
    const healPot = ITEMS.find(i => i.effect === "heal");
    if (sleepWand) items.push({ ...sleepWand, id: uid(), x: 9, y: 8, charges: 2, preIdent: true, fullIdent: true, bcKnown: true });
    if (healPot) items.push({ ...healPot, id: uid(), x: 12, y: 8, preIdent: true, fullIdent: true, bcKnown: true });
    mkMon("goblin", 26, 7);
    mkMon("rat", 10, 18);

  } else {
    mkSign(10, 5, [
      "最深部に「訓練の証」がある。手に入れたら、この上り階段まで生きて戻ろう。",
      "鑑定の大箱に道具を投げ入れると識別されるが、そのままでは取り出せない。",
      "さらに道具を投げ入れて容量オーバーさせ、大箱を壊して中身を回収しよう。",
      "道具を残すか今使うか、自分で決めよう。",
    ]);
    const sleepPot = ITEMS.find(i => i.effect === "sleep");
    const teleportScroll = ITEMS.find(i => i.effect === "teleport");
    if (sleepPot) items.push({ ...sleepPot, id: uid(), x: 24, y: 7 });
    if (teleportScroll) items.push({ ...teleportScroll, id: uid(), x: 26, y: 7 });
    const identBB = BB_TYPES.find(b => b.kind === "identify");
    if (identBB) bigboxes.push({ id: uid(), x: 29, y: 7, tile: TI.BIGBOX, kind: identBB.kind, name: identBB.name, capacity: 2, contents: [], revealed: true });
    mkSign(26, 11, [
      "この先の廊下には見えない罠がある。踏むと発動し、姿を現す。",
      "一度姿を現した罠は、歩いて通っても作動しない。",
    ]);
    const arrowTrap = TRAPS.find(t => t.effect === "arrow_trap");
    if (arrowTrap) traps.push({ ...arrowTrap, id: uid(), x: 26, y: 12, revealed: false, permanent: true });
    items.push({ ...genFood(), id: uid(), x: 24, y: 18 });
    items.push({ ...GOAL_ITEMS.tutorial, id: uid(), x: 8, y: 18 });
    mkMon("kobold", 12, 18);
    mkSign(12, 16, [
      "訓練の証を拾ったら引き返そう。敵を倒し切る必要はない。",
      "B1Fの上り階段から地上へ戻れば完了だ。",
    ]);
  }

  const vis = Array.from({ length: MH }, () => Array(MW).fill(false));
  const exp = Array.from({ length: MH }, () => Array(MW).fill(false));
  return {
    map, rooms, monsters, items, traps, springs, bigboxes,
    stairUp: su, stairDown: isReturnFloor ? null : sd, visible: vis, explored: exp,
    shop: null, hiddenRooms: [], monsterHouseRoom: null, waterItems: [], pentacles: [],
    floorType: "tutorialFloor", tutorialFloor: floorNum, dungeonType: "tutorial",
    tutorialObjective: floorNum === 1
      ? "装備を拾い、敵を越えて下り階段へ進もう"
      : floorNum === 2
        ? "杖・迂回・逃走を使い、下り階段へたどり着こう"
        : "訓練の証を手に入れ、B1Fの上り階段から生還しよう",
    isLastFloor: isReturnFloor,
  };
}

export function purgeFlockBosses(state) {
  if (!state) return;
  state._abyssTomeAcquired = true;
  for (const f of [state.floors?.[10], state.floors?.[25], state.dungeon]) {
    if (f?.monsters) {
      f.monsters = f.monsters.filter(m => m.baseKind !== "boss_flock" && m.baseKind !== "boss_flock_revenge");
    }
  }
}

/** キーアイテムを新たに拾った時、他階層・床・水中・泉・大箱・壺・敵などが保持している別個体のキーアイテムを消す。 */
export function purgeDuplicateGoalItems(state, keptGoal) {
  if (!state || !keptGoal || keptGoal.type !== "goal") return 0;
  let removed = 0;
  const isDupGoal = (it) => !!it && it !== keptGoal && it.type === "goal";
  const stripFromArray = (arr) => {
    if (!Array.isArray(arr)) return;
    for (let i = arr.length - 1; i >= 0; i--) {
      const it = arr[i];
      if (isDupGoal(it)) {
        arr.splice(i, 1);
        removed++;
      } else if (it?.contents) {
        stripFromArray(it.contents);
      }
    }
  };
  const floors = new Set([state.dungeon, ...Object.values(state.floors || {})].filter(Boolean));
  for (const f of floors) {
    stripFromArray(f.items);
    if (Array.isArray(f.waterItems)) {
      for (let i = f.waterItems.length - 1; i >= 0; i--) {
        const wi = f.waterItems[i];
        if (isDupGoal(wi?.item)) {
          f.waterItems.splice(i, 1);
          removed++;
        } else if (wi?.item?.contents) {
          stripFromArray(wi.item.contents);
        }
      }
    }
    if (Array.isArray(f.springs)) {
      for (const spr of f.springs) stripFromArray(spr?.contents);
    }
    if (Array.isArray(f.bigboxes)) {
      for (const bb of f.bigboxes) stripFromArray(bb?.contents);
    }
    if (Array.isArray(f.monsters)) {
      for (const m of f.monsters) {
        if (isDupGoal(m?.stolenGoalItem)) {
          delete m.stolenGoalItem;
          delete m._hasStolenBook;
          removed++;
        }
        if (isDupGoal(m?.carriedItem)) {
          delete m.carriedItem;
          removed++;
        } else if (m?.carriedItem?.contents) {
          stripFromArray(m.carriedItem.contents);
        }
        if (isDupGoal(m?._stealthrowerHeldItem)) {
          delete m._stealthrowerHeldItem;
          removed++;
        } else if (m?._stealthrowerHeldItem?.contents) {
          stripFromArray(m._stealthrowerHeldItem.contents);
        }
        stripFromArray(m?.heldItems);
        stripFromArray(m?.synthBox?.contents);
      }
    }
    if (Array.isArray(f.fallenEntities)) {
      for (let i = f.fallenEntities.length - 1; i >= 0; i--) {
        const fe = f.fallenEntities[i];
        if (isDupGoal(fe?.entity)) {
          f.fallenEntities.splice(i, 1);
          removed++;
        } else if (fe?.entity?.contents) {
          stripFromArray(fe.entity.contents);
        }
      }
    }
  }
  if (isDupGoal(state._flockStalkerSnapshot?.stolenGoalItem)) {
    delete state._flockStalkerSnapshot.stolenGoalItem;
    delete state._flockStalkerSnapshot._hasStolenBook;
    removed++;
  }
  if (Array.isArray(state.player?.inventory)) {
    for (const invItem of state.player.inventory) {
      if (invItem?.contents) stripFromArray(invItem.contents);
    }
  }
  return removed;
}
