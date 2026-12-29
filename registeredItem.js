/**
 * 登録アイテム（Startボタンで使う1枠）の純粋ロジック。
 *
 * 登録キーは「アイテム種類（実名キー）＋登録時に判明している祝呪状態」。
 * 登録後に祝呪が判明しても登録キーは変えない。
 * 未識別アイテムは見た目名ではなく実種類キーで保持し、表示名だけ
 * 登録時点の見た目名を控えて答え漏れを防ぐ。
 */

/** 登録できる種別。装備（武器・防具・指輪）・壺・金貨・空き瓶などは不可。 */
export const REGISTERABLE_TYPES = new Set([
  "potion", // 薬
  "food", // 食料
  "scroll", // 巻物
  "arrow", // 矢
  "wand", // 杖
  "spellbook", // 魔法書
  "pen", // ペン
  "marker", // マーカー（魔法の筆）
]);

export function isRegisterableItem(item) {
  return !!item && REGISTERABLE_TYPES.has(item.type);
}

/**
 * 種類識別キー（items.js の getIdentKey と同じ規則）。
 * ここで再定義するのは、登録ロジックを items.js の巨大な依存から切り離し
 * 単体テストできるようにするため。規則を変える時は両方を合わせること。
 */
export function registeredIdentKey(item) {
  if (!item) return null;
  if (item.type === "potion") return `p:${item.effect}`;
  if (item.type === "scroll" && item.effect !== "blank") return `s:${item.effect}`;
  if (item.type === "wand") return `w:${item.effect}`;
  if (item.type === "pen") return `n:${item.effect}`;
  if (item.type === "spellbook" && item.spell) return `b:${item.spell}`;
  return null;
}

/**
 * 実種類キー。未識別でも見た目名ではなく実種類で一致させる。
 * 薬・巻物・杖・ペンは効果、魔法書は魔法、食料・矢・マーカーは実名で分ける
 * （食料は効果だけだと名前の違う食料まで同じ種類になってしまうため）。
 */
export function itemKindKey(item) {
  if (!isRegisterableItem(item)) return null;
  switch (item.type) {
    case "potion":
    case "scroll":
    case "wand":
    case "pen":
      return `${item.type}:${item.effect ?? item.name ?? ""}`;
    case "spellbook":
      return `spellbook:${item.spell ?? item.name ?? ""}`;
    default:
      return `${item.type}:${item.name ?? ""}`;
  }
}

/**
 * 個体の祝呪判明状態。
 * 表示側（inventoryLabel.formatInventoryItem）と同じ規則で、
 * 種類識別キーを持つものと食料は fullIdent / bcKnown が付くまで不明、
 * 矢・マーカー・白紙の巻物は常に判明しているものとして扱う。
 * @returns {"blessed"|"normal"|"cursed"|"unknown"}
 */
export function itemBcState(item, { allBcKnown = false } = {}) {
  if (!item) return "unknown";
  const needsFull = !!registeredIdentKey(item) || item.type === "food";
  const known = !needsFull || allBcKnown || item.fullIdent || item.bcKnown;
  if (!known) return "unknown";
  if (item.blessed) return "blessed";
  if (item.cursed) return "cursed";
  return "normal";
}

export function bcStateLabel(bc) {
  switch (bc) {
    case "blessed": return "祝福";
    case "cursed": return "呪い";
    case "normal": return "通常";
    default: return "祝呪不明";
  }
}

/**
 * 登録データを作る。displayName は登録時点の表示名（未識別なら見た目名）。
 * realName は種類が識別された後のメッセージ表示にだけ使う。
 */
export function makeRegisteredItem(item, displayName, opts = {}) {
  if (!isRegisterableItem(item)) return null;
  return {
    kindKey: itemKindKey(item),
    type: item.type,
    bc: itemBcState(item, opts),
    displayName: displayName || item.name || "アイテム",
    realName: item.name || displayName || "アイテム",
    identKey: registeredIdentKey(item),
  };
}

/** セーブ等から読み戻した登録データを検証し、不正なら null にする。 */
export function normalizeRegisteredItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (!REGISTERABLE_TYPES.has(raw.type)) return null;
  if (typeof raw.kindKey !== "string" || !raw.kindKey.startsWith(`${raw.type}:`)) return null;
  if (!["blessed", "normal", "cursed", "unknown"].includes(raw.bc)) return null;
  const displayName = typeof raw.displayName === "string" && raw.displayName ? raw.displayName : null;
  const realName = typeof raw.realName === "string" && raw.realName ? raw.realName : displayName;
  if (!displayName && !realName) return null;
  return {
    kindKey: raw.kindKey,
    type: raw.type,
    bc: raw.bc,
    displayName: displayName || realName,
    realName: realName || displayName,
    identKey: typeof raw.identKey === "string" ? raw.identKey : null,
  };
}

/** その個体が現在の登録（種類＋祝呪判明状態）と一致するか。 */
export function matchesRegistration(registration, item, opts = {}) {
  const reg = normalizeRegisteredItem(registration);
  if (!reg || !isRegisterableItem(item)) return false;
  return itemKindKey(item) === reg.kindKey && itemBcState(item, opts) === reg.bc;
}

/**
 * 登録／解除のトグル。
 * 現在の登録と種類＋祝呪判明状態まで同じものを再選択したら解除し、
 * 祝呪状態だけ違うもの（例：祝福登録中に通常判明分）を選んだら登録し直す。
 * @returns {{action:"registered"|"unregistered"|"rejected", registration:object|null, message:string}}
 */
export function toggleRegistration(player, item, displayName, opts = {}) {
  if (!player || !isRegisterableItem(item)) {
    return { action: "rejected", registration: normalizeRegisteredItem(player?.registeredItem), message: "そのアイテムは登録できない。" };
  }
  const name = displayName || item.name || "アイテム";
  if (matchesRegistration(player.registeredItem, item, opts)) {
    delete player.registeredItem;
    delete player.registeredIdx;
    return { action: "unregistered", registration: null, message: `${name}の登録を解除した。` };
  }
  const registration = makeRegisteredItem(item, name, opts);
  player.registeredItem = registration;
  delete player.registeredIdx;
  return {
    action: "registered",
    registration,
    message: `${name}（${bcStateLabel(registration.bc)}）を登録した。Startで使える。`,
  };
}

/**
 * メッセージに出す登録アイテム名。
 * 種類が未識別の間は登録時点の見た目名のままにして真名を漏らさない。
 */
export function registeredDisplayName(registration, identSet = null) {
  const reg = normalizeRegisteredItem(registration);
  if (!reg) return "アイテム";
  if (reg.identKey && identSet && !identSet.has(reg.identKey)) return reg.displayName;
  return reg.realName || reg.displayName;
}

/** 杖の残り回数が判明していて0か（回数表示と同じく fullIdent / 全判明時のみ）。 */
export function isWandChargesKnownEmpty(item, { allBcKnown = false } = {}) {
  return !!item && item.type === "wand"
    && (item.fullIdent || allBcKnown)
    && (Number(item.charges) || 0) <= 0;
}

/**
 * Start使用時に対象個体を探す。所持品の上から順に、
 * 同じ種類で登録キーと一致する祝呪判明状態の個体だけを使う。
 * 祝福登録で祝福判明分が無ければ通常・不明・呪いへは移らない（警告のみ）。
 * 杖は残り回数0と判明している個体を飛ばす。
 * 対象が無くても登録自体は消さない（呼び出し側でも消さないこと）。
 * @returns {{status:"ok", idx:number, item:object}
 *          |{status:"none"}
 *          |{status:"missing", reason:"no-kind"|"bc-mismatch"|"wand-empty", message:string}}
 */
export function findRegisteredUse(inventory, registration, opts = {}) {
  const reg = normalizeRegisteredItem(registration);
  if (!reg) return { status: "none" };
  const name = registeredDisplayName(reg, opts.identSet || null);
  const sameKind = [];
  (inventory || []).forEach((item, idx) => {
    if (isRegisterableItem(item) && itemKindKey(item) === reg.kindKey) {
      sameKind.push({ item, idx });
    }
  });
  if (sameKind.length === 0) {
    return { status: "missing", reason: "no-kind", message: `登録した${name}を持っていない。` };
  }
  const bcMatches = sameKind.filter(({ item }) => itemBcState(item, opts) === reg.bc);
  if (bcMatches.length === 0) {
    const message = reg.bc === "unknown"
      ? `祝呪不明の${name}を持っていない！`
      : `${bcStateLabel(reg.bc)}判明の${name}を持っていない！`;
    return { status: "missing", reason: "bc-mismatch", message };
  }
  if (reg.type === "wand") {
    const usable = bcMatches.find(({ item }) => !isWandChargesKnownEmpty(item, opts));
    if (!usable) {
      return { status: "missing", reason: "wand-empty", message: `${name}は残り回数0のものしか持っていない！` };
    }
    return { status: "ok", idx: usable.idx, item: usable.item };
  }
  return { status: "ok", idx: bcMatches[0].idx, item: bcMatches[0].item };
}

/** 使用処理の振り分け先（invActRef のキー）。矢は射る処理へ。 */
export function registeredUseAction(item) {
  switch (item?.type) {
    case "wand": return "wave";
    case "spellbook": return "readSpellbook";
    case "marker": return "useMarker";
    case "arrow": return "shoot";
    default: return "use";
  }
}
