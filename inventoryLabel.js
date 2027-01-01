function abilityNames(item, abilities) {
  const ids = [...new Set([...(item.abilities || []), ...(item.ability ? [item.ability] : [])].filter(Boolean))];
  return ids.map((id) => abilities.find((ability) => ability.id === id)?.name).filter(Boolean);
}

/** 強化値を符号付きで表示する（負値は「+-1」ではなく「-1」）。 */
export function formatPlusSuffix(plus) {
  const value = Number(plus) || 0;
  return value === 0 ? "" : `${value > 0 ? "+" : ""}${value}`;
}

/** 装備の＋値は祝呪または全体識別が判明するまで見せない。 */
export function isEquipmentPlusKnown(item) {
  return !!(item && (item.fullIdent || item.bcKnown));
}

/** ＋値の変化も、未判明の装備では数値を表示しない。 */
export function formatEquipmentPlusChange(item, before, after) {
  if (!isEquipmentPlusKnown(item)) return "";
  const valueLabel = (value) => value > 0 ? `+${value}` : value === 0 ? "無印" : String(value);
  return `(${valueLabel(before)}→${valueLabel(after)})`;
}

/** 充填時の回数表示。残り回数未判明の杖・ペンは追加量と残り回数を隠す。 */
export function formatRefillMessage(displayName, type, add, charges, identified) {
  if (type === "pen") {
    return identified
      ? `${displayName}のインクが1回分補充された！(${charges}回)`
      : `${displayName}のインクが補充された！`;
  }
  return identified
    ? `${displayName}の回数が${add}増えた！(${charges}回)`
    : `${displayName}の回数が増えた！`;
}

/** 杖を振った直後の残り回数。回数未判明なら表示しない。 */
export function formatWandUseSuffix(item) {
  return item?.fullIdent ? `[残${item.charges}回]` : "";
}

/** 杖・ペンの残り回数は個体が完全識別（fullIdent）または全識別モードのときのみ見せる。 */
export function isItemChargesKnown(item, session = null) {
  return !!(item && (item.fullIdent || session?.allBcKnown));
}

/** 回数補充時の変化も、残り回数未判明の杖・ペンでは数値を表示しない。 */
export function formatItemChargeChange(item, before, after, session = null) {
  if (!isItemChargesKnown(item, session)) return "";
  return `(${before}→${after}回)`;
}

export const HITOKUIBAKO_DISGUISE_DESC =
  "道具に化けている魔物。使おうとすると正体を現して襲いかかる。投げて当てると物理ダメージを与えたのち出現し、加護を付与すると化けていた本物の道具に変わる。";

/** インベントリに表示する1アイテム分のラベルを組み立てる。 */
export function formatInventoryItem(item, {
  player,
  identified,
  displayName,
  getIdentKey,
  weaponAbilities,
  armorAbilities,
  potOccupancyCount,
  getShopItemCharge,
}) {
  if (item?._hitokuibako?.identified) {
    let label = displayName(item);
    if (item.shopPrice) label += ` 〔未払:${getShopItemCharge(item)}G〕`;
    return label;
  }
  const equipped = player?.weapon === item ? "【武器】"
    : player?.armor === item ? "【防具】"
      : player?.arrow === item ? "【矢】"
        : (player?.rings || []).includes(item) ? "【指輪】" : "";
  const identKey = getIdentKey(item);
  const isIdentified = !identKey || identified?.has(identKey);
  const needsFullIdentification = !!identKey || ["weapon", "armor", "ring", "food", "gold_nugget"].includes(item.type);
  const showBlessCurse = needsFullIdentification ? (item.fullIdent || item.bcKnown) : true;
  const blessCurse = (showBlessCurse ? (item.blessed ? "【祝】" : item.cursed ? "【呪】" : "") : "") + (item.protected ? "【加護】" : "");
  let label = equipped + blessCurse + displayName(item);

  if (item.type === "arrow") {
    label += ` (${item.count}${(item.stone || item.magicStone || item.iceChunk) ? "個" : "本"})`;
  } else if (item.type === "weapon") {
    if (isEquipmentPlusKnown(item)) {
      label += formatPlusSuffix(item.plus);
      label += ` (攻+${item.atk + (item.plus || 0)})`;
    }
    const names = abilityNames(item, weaponAbilities);
    if (names.length) label += ` [${names.join("・")}]`;
  } else if (item.type === "armor") {
    if (isEquipmentPlusKnown(item)) {
      label += formatPlusSuffix(item.plus);
      label += ` (防+${item.def + (item.plus || 0)})`;
    }
    const names = abilityNames(item, armorAbilities);
    if (names.length) label += ` [${names.join("・")}]`;
  } else if (item.type === "potion" && (item.effect === "heal" || item.effect === "heal_big") && isIdentified) {
    label += ` (HP+${item.value})`;
  } else if (item.type === "food") {
    const rotMultiplier = item.yabai ? 0.25 : item.rotten ? 0.5 : 1;
    label += `(満+${Math.max(1, Math.round(item.value * rotMultiplier))})`;
    if (item.rotten || !item.cooked || item.potionEffects?.length) {
      label += "(";
      if (item.rotten) label += "腐";
      else if (!item.cooked) label += "生";
      if (item.potionEffects?.length) label += "★";
      label += ")";
    }
  } else if (item.type === "wand") {
    label += item.fullIdent ? ` [${item.charges}回]` : (item._usedCount ? ` (-${item._usedCount})` : "");
  } else if (item.type === "marker") {
    label += ` [${item.charges}回]`;
  } else if (item.type === "pen") {
    label += item.fullIdent ? ` [${item.charges || 0}回]` : "";
  } else if (item.type === "pot") {
    label += isIdentified ? ` [${potOccupancyCount(item)}/${item.capacity}]` : "";
  } else if (item.type === "ring" && isIdentified && ["power_ring", "defense_ring", "life_ring", "niebelung_ring"].includes(item.effect)) {
    label += `+${item.plus || 0}`;
  }
  if (item.shopPrice) label += ` 〔未払:${getShopItemCharge(item)}G〕`;
  return label;
}
