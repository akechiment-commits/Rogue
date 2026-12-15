import { monsterOccupiesCell } from "./monsterGeometry.js";
import { T } from "./utils.js";
import { meteorAt } from './meteor.js';
import { omegaShinryuAttackAt } from './omegaShinryu.js';

/**
 * 足元・正面を調べた時の魔方陣メッセージ。魔方陣が無ければ null。
 * 名称は描画時に付いたものを使う（未識別ペンは偽名のまま、祝福・呪いの
 * 接頭辞も含む）ため、識別状態以上の情報は出さない。
 */
export function pentacleExamineMessage(dungeon, x, y, { feet = false } = {}) {
  const pc = dungeon?.pentacles?.find((entry) => entry.x === x && entry.y === y);
  if (!pc) return null;
  const name = pc.name || (pc.kind === "fixed_portal" ? "転送の魔法陣" : "魔方陣");
  return feet ? `${name}の上にいる。` : `${name}がある。`;
}

/**
 * 足元・正面を調べた時の地形・床ギミックメッセージ。何も無ければ null。
 * 設備（泉・大箱・祭壇・ガチャ）・魔方陣・罠・アイテムは呼び出し側が
 * 先に処理するため、ここではそれ以外の「あるのに何もないと言われる」
 * 対象だけを報告する。未発見の罠など隠れた情報は含めない。
 */
export function terrainExamineMessage(dungeon, x, y, { feet = false } = {}) {
  if (!dungeon) return null;
  const names = [];
  const bomb = dungeon.pendingBombs?.find((entry) => entry.x === x && entry.y === y);
  if (bomb) names.push(`時限爆弾（あと${bomb.turnsLeft}ターン）`);
  if (dungeon.vents?.some((entry) => entry.x === x && entry.y === y)) names.push("風穴");
  if (dungeon.oilyTiles?.some((entry) => entry.x === x && entry.y === y)) names.push("油床");
  if (dungeon.statues?.some((entry) => entry.x === x && entry.y === y)) names.push("石像");
  const vault = dungeon.dimensionalVaults?.find((entry) => entry.x === x && entry.y === y);
  if (vault) names.push(vault.name || "次元宝物庫");
  const tile = dungeon.map?.[y]?.[x];
  if (tile === T.WATER) names.push("深い水");
  else if (tile === T.DOOR) names.push("扉");
  else if (tile === T.BWALL) names.push("壊せる壁");
  else if (tile === T.WALL) names.push("壁");
  const messages = [];
  if (names.length > 0) {
    const inWall = feet && (tile === T.WALL || tile === T.BWALL);
    messages.push(inWall ? `${names.join("と")}の中にいる。`
      : feet ? `${names.join("と")}の上にいる。` : `${names.join("と")}がある。`);
  }
  for (const meteor of meteorAt(dungeon, x, y)) {
    messages.push(`メテオの予兆（あと${meteor.turnsLeft}ターン）が出ている。`);
  }
  for (const attack of omegaShinryuAttackAt(dungeon, x, y)) {
    const label = attack.kind === "waveCannon" ? "波動砲"
      : attack.kind === "tidalWave" ? "タイダルウエイブ"
        : "悪魔の瞳";
    messages.push(`${attack.sourceName}の${label}の予兆（あと${attack.turnsLeft}ターン）が出ている。`);
  }
  return messages.length > 0 ? messages.join("") : null;
}

/**
 * 調べるモードで 1 マスに表示する説明を組み立てる。
 * 表示名の解決は呼び出し側から注入し、React の状態や UI には依存しない。
 */
export function describeLookCell({
  x,
  y,
  dungeon,
  session,
  itemDisplayName,
  bigboxDisplayName,
}) {
  if (!dungeon) return "";
  const tile = dungeon.map[y]?.[x];
  if (!dungeon.explored[y]?.[x] && !(dungeon.foodMapRevealTurns > 0)) return "未探索";

  if (tile === T.WALL || tile === T.BWALL) {
    if (dungeon.itemsRevealed) {
      const wallItem = dungeon.items.find((item) => item.x === x && item.y === y && item.wallEmbedded);
      if (wallItem) return `壁の中: ${itemDisplayName(wallItem)}`;
    }
    return tile === T.BWALL ? "壊せる壁" : "壁";
  }

  // 「見渡す」でも、マップに描画される地形を表示する。
  const floorLabels = [];
  if (tile === T.WATER) floorLabels.push("深い水");
  if (dungeon.oilyTiles?.some((entry) => entry.x === x && entry.y === y)) floorLabels.push("油床");
  /* 幻惑中は、画面上のオブジェクトが別のものに見えるのと同様に
     「見渡す」の識別情報も信頼できないようにする。壁・風穴・石像は
     グラフィックが変わらないため、通常どおり表示する。 */
  const bewitched = (session?.player?.bewitchedTurns || 0) > 0;
  if (bewitched) {
    const parts = [];
    const disguisedTrap = dungeon.traps?.find((trap) => trap.x === x && trap.y === y && trap.disguise && !trap.revealed);
    if (disguisedTrap) parts.push("階段のようなもの");

    const monster = dungeon.visible[y]?.[x] && dungeon.monsters.find((mon) => monsterOccupiesCell(mon, x, y));
    if (monster) parts.push("何かの影");

    const items = dungeon.items.filter((entry) => entry.x === x && entry.y === y && !entry.wallEmbedded);
    if (items.length > 0) parts.push("何かが落ちている");

    const trap = dungeon.traps.find((entry) => entry.x === x && entry.y === y && entry.revealed);
    if (trap) parts.push("床に何かある");

    const spring = dungeon.springs?.find((entry) => entry.x === x && entry.y === y);
    if (spring) parts.push("何かの水たまり");
    const bigbox = dungeon.bigboxes?.find((entry) => entry.x === x && entry.y === y);
    if (bigbox) parts.push("何か大きな箱のようなもの");
    if (dungeon.gachaMachines?.some((entry) => entry.x === x && entry.y === y)) parts.push("何かの機械");
    if (dungeon.altars?.some((entry) => entry.x === x && entry.y === y)) parts.push("何かの祭壇");
    if (dungeon.dimensionalVaults?.some((entry) => entry.x === x && entry.y === y)) parts.push("何かの宝物庫");
    if (dungeon.pentacles?.some((entry) => entry.x === x && entry.y === y)) parts.push("床の模様");
    if (dungeon.vents?.some((entry) => entry.x === x && entry.y === y)) parts.push("風穴");
    if (dungeon.statues?.some((entry) => entry.x === x && entry.y === y)) parts.push("石像");
    parts.push(...floorLabels);
    return parts.length > 0 ? parts.join(" / ") : "何もない";
  }

  const parts = [];
  for (const meteor of meteorAt(dungeon, x, y)) {
    parts.push(`メテオの予兆（あと${meteor.turnsLeft}ターン）`);
  }
  for (const attack of omegaShinryuAttackAt(dungeon, x, y)) {
    const label = attack.kind === "waveCannon" ? "波動砲"
      : attack.kind === "tidalWave" ? "タイダルウエイブ"
        : "悪魔の瞳";
    parts.push(`${attack.sourceName}の${label}の予兆（あと${attack.turnsLeft}ターン）`);
  }
  if (tile === T.SD) parts.push("下り階段");
  else if (tile === T.SU) parts.push("上り階段");
  else {
    const disguisedTrap = dungeon.traps?.find((trap) => trap.x === x && trap.y === y && trap.disguise && !trap.revealed);
    if (disguisedTrap) parts.push(disguisedTrap.disguise === "stair_up" ? "上り階段" : "下り階段");
  }

  const monster = dungeon.visible[y]?.[x] && dungeon.monsters.find((mon) => monsterOccupiesCell(mon, x, y));
  if (monster) {
    const mimicItem = monster.subtype === "itemMimic" && monster.disguisedAsItem !== false
      ? dungeon.items?.find((item) => item.itemMimicId === monster.id && item.x === x && item.y === y)
      : null;
    if (mimicItem || (monster.subtype === "itemMimic" && monster.disguisedAsItem !== false)) {
      parts.push(mimicItem?.disguiseName || monster.disguiseName || "アイテム");
    } else {
      parts.push(`${monster.name} HP:${monster.hp}/${monster.maxHp}`);
    }
  }

  for (const item of dungeon.items.filter((entry) =>
    entry.x === x && entry.y === y && !entry.wallEmbedded && !entry.itemMimicId)) {
    const name = itemDisplayName(item);
    parts.push(item.shopPrice ? `${name}(${item.shopPrice}G)` : name);
  }

  const trap = dungeon.traps.find((entry) => entry.x === x && entry.y === y && entry.revealed);
  if (trap) parts.push(`罠:${trap.name}`);
  const spring = dungeon.springs?.find((entry) => entry.x === x && entry.y === y);
  if (spring) parts.push(spring.name || "泉");
  const bigbox = dungeon.bigboxes?.find((entry) => entry.x === x && entry.y === y);
  if (bigbox) parts.push(bigboxDisplayName(bigbox, bigbox.revealed === true || !!session?.allBcKnown));
  const gacha = dungeon.gachaMachines?.find((entry) => entry.x === x && entry.y === y);
  if (gacha) parts.push(gacha.name || "ガチャマシーン");
  const altar = dungeon.altars?.find((entry) => entry.x === x && entry.y === y);
  if (altar) parts.push(altar.name || "祭壇");
  const vault = dungeon.dimensionalVaults?.find((entry) => entry.x === x && entry.y === y);
  if (vault) parts.push(vault.name || "次元宝物庫");
  if (dungeon.pentacles?.some((entry) => entry.x === x && entry.y === y)) parts.push(dungeon.pentacles.find((entry) => entry.x === x && entry.y === y).name);
  if (dungeon.vents?.some((entry) => entry.x === x && entry.y === y)) parts.push("風穴");
  if (dungeon.statues?.some((entry) => entry.x === x && entry.y === y)) parts.push("石像");
  parts.push(...floorLabels);
  return parts.length > 0 ? parts.join(" / ") : "何もない";
}
