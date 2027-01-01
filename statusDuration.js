import { isStatusImmune, isYogurtImmune } from "./statusImmunity.js";
export { isStatusImmune } from "./statusImmunity.js";
import { blockLargeMonsterStatus, startLargeMonsterStatusCooldown } from "./largeMonsterStatus.js";

/**
 * 状態異常の継続ターン数を一元管理する。
 *
 * ルール:
 * - 同じ状態異常なら、付与原因に関わらず同じ基準ターン（対象種別ごと）
 * - 祝福されたアイテムが原因のときだけ例外: 時間2倍
 * - ボスは付与時に持続ターンを半分にする。付与後の減少は通常敵と同じ1ターンずつ
 * - 「永続」になるのは通常敵への封印・金縛りなど。ボスに永続は付けず有限化
 *
 * 金縛りの特例:
 * - 通常の金縛り: 有効な攻撃・効果を受けると解除
 * - 祝福の強金縛り: 1回目で弱まり、2回目で解除
 * - 敵ボス: 有限 BOSS_PARALYZE_TURNS（20）の半分から開始（10T）。ボスは通常上限 BOSS_MAX_STATUS_TURNS（10T）、祝福由来のみ上限 BOSS_BLESSED_MAX_STATUS_TURNS（20T）
 */

export const PERMANENT_TURNS = 9999;

/** ボスへの状態異常持続ターン上限（通常10ターン、祝福由来のみ例外で20ターン） */
export const BOSS_MAX_STATUS_TURNS = 10;
export const BOSS_BLESSED_MAX_STATUS_TURNS = 20;

/** ボスへの「本来永続」系の基準有限ターン（封印など）。付与時に半分にする */
export const BOSS_SEAL_TURNS = 20;

/** ボス金縛りの有限ターン（通常敵は永続＝被ダメ解除） */
export const BOSS_PARALYZE_TURNS = 20;

const _pendingDamageStatusEntities = new Set();
let _pendingCleanupScheduled = false;
let _inStatusMessageFlush = 0;

export function registerPendingDamageStatusEntity(entity) {
  if (!entity) return;
  _pendingDamageStatusEntities.add(entity);
  if (!_pendingCleanupScheduled) {
    _pendingCleanupScheduled = true;
    queueMicrotask(() => {
      _pendingCleanupScheduled = false;
      _pendingDamageStatusEntities.clear();
    });
  }
}

export function clearPendingDamageStatusEntities() {
  _pendingDamageStatusEntities.clear();
}

export function withStatusMessageFlush(fn) {
  _inStatusMessageFlush++;
  try { return fn(); }
  finally { _inStatusMessageFlush--; }
}

/** プレイヤーへの金縛りを付与する。祝福時の強金縛りは2回分の被弾を要する。 */
export function applyPlayerParalyze(target, turns, { blessed = false, mode = "set" } = {}) {
  if (!target || !(turns > 0)) return 0;
  delete target._pendingParalysisOutcome;
  delete target._autoParalysisResolvedHp;
  const wasParalyzed = !!target.paralyzed || (target.paralyzeTurns || 0) > 0;
  const current = target.paralyzeTurns || 0;
  target.paralyzeTurns = mode === "add"
    ? current + turns
    : mode === "max"
      ? Math.max(current, turns)
      : turns;
  if (blessed) target.paralyzeHits = 2;
  else if (!wasParalyzed) target.paralyzeHits = 0;
  return target.paralyzeTurns;
}

/** HP減少（被ダメージ）時に金縛りを1段階解除する内部ステップ。 */
export function applyDamageParalysisStep(entity) {
  if (!entity || entity._inParalysisHit > 0) return false;
  if (!entity.paralyzed && (entity.paralyzeTurns || 0) <= 0) return false;
  delete entity._autoParalysisResolvedHp;
  if ((entity.paralyzeHits || 0) > 1) {
    entity.paralyzeHits--;
    entity._paralyzeHp = entity.hp;
    entity._pendingParalysisOutcome = { type: "weakened", hp: entity.hp };
    registerPendingDamageStatusEntity(entity);
    return true;
  }
  entity.paralyzed = false;
  entity.paralyzeHits = 0;
  entity.paralyzeTurns = 0;
  entity._paralyzeHp = null;
  entity._pendingParalysisOutcome = { type: "cleared", hp: entity.hp };
  registerPendingDamageStatusEntity(entity);
  return true;
}

/** 有効な攻撃や効果を受けた時の金縛り解除。強金縛りは2回分を数える。 */
export function resolveParalysisHit(entity, messages = null, name = null) {
  if (!entity || entity._inParalysisHit > 0) return false;
  if (entity._autoParalysisResolvedHp !== undefined && entity._autoParalysisResolvedHp === entity.hp) {
    delete entity._autoParalysisResolvedHp;
    return true;
  }
  delete entity._autoParalysisResolvedHp;
  const label = name ?? entity?.name ?? "";
  const prefix = label ? `${label}の` : "";
  if (entity?._pendingParalysisOutcome && entity._pendingParalysisOutcome.hp === entity.hp) {
    const outcome = entity._pendingParalysisOutcome.type;
    delete entity._pendingParalysisOutcome;
    withStatusMessageFlush(() => {
      if (outcome === "weakened") {
        messages?.push(`${prefix}強い金縛りが弱まった！(あと1回で解除)`);
      } else {
        messages?.push(`${prefix}金縛りが解けた！`);
      }
    });
    return true;
  }
  delete entity?._pendingParalysisOutcome;
  if (!entity || (!entity.paralyzed && (entity.paralyzeTurns || 0) <= 0)) return false;
  if ((entity.paralyzeHits || 0) > 1) {
    entity.paralyzeHits--;
    entity._paralyzeHp = entity.hp;
    withStatusMessageFlush(() => {
      messages?.push(`${prefix}強い金縛りが弱まった！(あと1回で解除)`);
    });
    return true;
  }
  entity.paralyzed = false;
  entity.paralyzeHits = 0;
  entity.paralyzeTurns = 0;
  entity._paralyzeHp = null;
  withStatusMessageFlush(() => {
    messages?.push(`${prefix}金縛りが解けた！`);
  });
  return true;
}

/**
 * HP減少時に保留された睡眠解除・金縛り解除・初期仮眠覚醒のログを自動出力する。
 * 個別箇所で interruptPlayerSleep / resolveParalysisHit / wakeIfDormant を呼び忘れても
 * ダメージログ出力時に確実にメッセージと解除が反映される。
 */
export function flushPendingDamageStatusMessages(messages, rawPush = null) {
  if (!Array.isArray(messages) || _inStatusMessageFlush > 0 || _pendingDamageStatusEntities.size === 0) return;
  const push = rawPush || messages.push.bind(messages);
  const entities = [..._pendingDamageStatusEntities];
  _pendingDamageStatusEntities.clear();
  for (const entity of entities) {
    if (!entity || (entity.hp ?? 0) <= 0) {
      if (entity) {
        delete entity._pendingDormantWake;
        delete entity._pendingSleepWake;
        delete entity._pendingParalysisOutcome;
      }
      continue;
    }
    const isPlayerEntity = !entity.baseKind && !entity.type && entity.inventory !== undefined;
    if (isPlayerEntity && messages._hookPlayer && entity !== messages._hookPlayer) {
      continue;
    }
    if (entity._pendingDormantWake && entity._pendingDormantWake.hp === entity.hp) {
      delete entity._pendingDormantWake;
      if (entity.name) push(`${entity.name}が目を覚ました！`);
    } else {
      delete entity._pendingDormantWake;
    }
    if (entity._pendingSleepWake) {
      delete entity._pendingSleepWake;
      push("衝撃で目が覚めた！");
      entity._autoWakeMsgRef = { arr: messages, idx: messages.length - 1 };
    }
    if (entity._pendingParalysisOutcome && entity._pendingParalysisOutcome.hp === entity.hp) {
      const outcome = entity._pendingParalysisOutcome.type;
      delete entity._pendingParalysisOutcome;
      entity._autoParalysisResolvedHp = entity.hp;
      const label = entity.name ?? "";
      const prefix = label ? `${label}の` : "";
      if (outcome === "weakened") {
        push(`${prefix}強い金縛りが弱まった！(あと1回で解除)`);
      } else {
        push(`${prefix}金縛りが解けた！`);
      }
    } else {
      delete entity._pendingParalysisOutcome;
    }
  }
}

/**
 * 基準ターン（通常・呪い・罠・敵特技・副次効果すべて共通）
 * player / monster で別値を持てる
 *
 * 注意: paralyze.monster はボス用の有限ターン参照用。
 * 通常敵は applyMonsterParalyze で永続扱い（ターン非消費）。
 */
export const STATUS_BASE = {
  sleep:         { player: 6,   monster: 6 },
  paralyze:      { player: 10,  monster: BOSS_PARALYZE_TURNS },
  slow:          { player: 10,  monster: 10 },
  confuse:       { player: 5,   monster: 20 },
  drunk:         { player: 30,  monster: 30 },
  drunken:       { player: 30,  monster: 30 },
  darkness:      { player: 20,  monster: 50 },
  bewitch:       { player: 20,  monster: 50 }, // 敵は fleeingTurns
  seal:          { player: 50,  monster: PERMANENT_TURNS },
  attackSeal:    { player: 10,  monster: 10 },
  immobile:      { player: 5,   monster: 5 },
  poison:        { player: 5,   monster: 5 },
  haste:         { player: 10,  monster: 10 },
  sureHit:       { player: 100, monster: 100 },
  statusImmune:  { player: 100, monster: 100 },
  oily:          { player: 50,  monster: 100 },
  flameMantle:   { player: 0,   monster: 10 },
  float:         { player: 30,  monster: 30 },
  soaked:        { player: 10,  monster: 10 },
  frozen:        { player: 5,   monster: 5 },
  bossSlow:      { player: 10,  monster: 10 },
  monsterSense:  { player: 100, monster: 100 },
  defSoftened:   { player: 10,  monster: 10 },
  berserker:     { player: 50,  monster: 50 },
  caswack:       { player: 50,  monster: 50 },
};

/** ベースが永続のとき、ボスへは有限化するステータス */
const BOSS_FINITE_WHEN_PERMANENT = new Set(["seal"]);
// 炎まといは通常敵・ボスとも同じターン数を維持する。
const BOSS_FULL_DURATION = new Set(["flameMantle"]);

/**
 * @param {string} status STATUS_BASE のキー
 * @param {object} [opts]
 * @param {"player"|"monster"} [opts.kind]
 * @param {boolean} [opts.blessed] 祝福アイテム由来なら true（×2）
 * @param {{ isBoss?: boolean }|null} [opts.target] ボス判定用
 * @returns {number}
 */
export function statusTurns(status, opts = {}) {
  const { kind = "player", blessed = false, target = null } = opts;
  const def = STATUS_BASE[status];
  if (!def) {
    console.warn(`[statusDuration] unknown status: ${status}`);
    return 1;
  }

  let turns = kind === "monster" ? def.monster : def.player;

  // 祝福は基本すべて ×2（永続ベースは ×2 しない）
  if (blessed && turns < PERMANENT_TURNS) {
    turns *= 2;
  }

  // 永続をボスに付ける場合は有限化（封印系）
  if (
    kind === "monster" &&
    target?.isBoss &&
    turns >= PERMANENT_TURNS &&
    BOSS_FINITE_WHEN_PERMANENT.has(status)
  ) {
    const baseBossTurns = blessed ? BOSS_SEAL_TURNS * 2 : BOSS_SEAL_TURNS;
    const maxBossTurns = blessed ? BOSS_BLESSED_MAX_STATUS_TURNS : BOSS_MAX_STATUS_TURNS;
    return Math.min(maxBossTurns, Math.max(1, Math.ceil(baseBossTurns / 2)));
  }

  // ボスは原則付与時点で半分から始め、通常上限10ターン（祝福由来のみ例外で上限20ターン）とする。奇数は切り上げ、最低1ターンを保証する。
  if (kind === "monster" && target?.isBoss && turns < PERMANENT_TURNS) {
    const bossTurns = BOSS_FULL_DURATION.has(status) ? turns : Math.max(1, Math.ceil(turns / 2));
    const maxBossTurns = blessed ? BOSS_BLESSED_MAX_STATUS_TURNS : BOSS_MAX_STATUS_TURNS;
    return Math.min(maxBossTurns, bossTurns);
  }

  return turns;
}

export function isPermanentTurns(t) {
  return (t || 0) >= PERMANENT_TURNS;
}

/** STATUS_BASEにないモンスター専用の一時効果にも、ボス半減・上限10ターン（祝福時20ターン）を適用する。 */
export function monsterStatusTurns(baseTurns, target, { blessed = false } = {}) {
  const turns = Math.max(1, Math.floor(Number(baseTurns) || 0));
  if (!target?.isBoss) return turns;
  const maxBossTurns = blessed ? BOSS_BLESSED_MAX_STATUS_TURNS : BOSS_MAX_STATUS_TURNS;
  return Math.min(maxBossTurns, Math.max(1, Math.ceil(turns / 2)));
}

/** 状態付与に付随する毒の能力低下・ログも、防止結果と同じ判定に揃える。 */
export function statusResultMessage(result, message) {
  if (!result?.blocked) return message;
  const damage = String(message).match(/\d+ダメージ！/g) || [];
  return damage.join("") + (result.blockedBy === "yogurt" ? "乳酸菌が毒を防いだ！" : "状態防止中のため効かなかった！");
}

/** プレイヤーへの混乱付与を、付与元によらず同じ免疫判定で処理する。 */
export function applyPlayerConfusion(player, turns, messages = null, { mode = "add" } = {}) {
  if (!player || !(turns > 0)) return 0;
  if (isStatusImmune(player, messages) || isYogurtImmune(player, messages)) return 0;
  player.confusedTurns = mode === "max"
    ? Math.max(player.confusedTurns || 0, turns)
    : (player.confusedTurns || 0) + turns;
  return turns;
}

/**
 * プレイヤーへ毒を付与する。
 * 毒の再付与では攻撃力低下を重ねず、持続だけ加算する。
 * 攻撃力低下は解毒処理で戻すため poisonAtkLoss に記録する。
 */
export function applyPlayerPoison(player, { blessed = false, atkLoss: atkLossOverride, sourceName = null, durationMultiplier = 1 } = {}) {
  if (!player) return { newlyApplied: false, atkLoss: 0, turns: 0, remaining: 0 };
  if (isStatusImmune(player)) return { blocked: true, newlyApplied: false, atkLoss: 0, turns: 0, remaining: player.poisonedTurns || 0 };
  if (isYogurtImmune(player)) return { blocked: true, blockedBy: "yogurt", newlyApplied: false, atkLoss: 0, turns: 0, remaining: player.poisonedTurns || 0 };
  player.poisonSourceName = sourceName || player._activeDamageSourceName || null;
  const newlyApplied = !player.poisoned;
  const baseTurns = statusTurns("poison", { kind: "player", blessed });
  const turns = Math.max(1, Math.floor(baseTurns * Math.max(0, Number(durationMultiplier) || 0)));
  player.poisoned = true;
  player.poisonedTurns = (player.poisonedTurns || 0) + turns;

  let atkLoss = 0;
  if (newlyApplied) {
    const desiredLoss = atkLossOverride ?? (blessed ? 3 : 1);
    atkLoss = Math.min(desiredLoss, Math.max(0, (player.atk || 1) - 1));
    player.atk = Math.max(1, (player.atk || 1) - atkLoss);
    player.poisonAtkLoss = (player.poisonAtkLoss || 0) + atkLoss;
  }
  return { newlyApplied, atkLoss, turns, remaining: player.poisonedTurns };
}

/** 火ダルマの炎特性を一時的に他の敵へ付与する。 */
export function applyMonsterFlameMantle(monster, messages = null, turns = null) {
  if (!monster || (monster.hp ?? 1) <= 0 || (monster.soakedTurns || 0) > 0) return false;
  if (turns == null) turns = statusTurns("flameMantle", { kind: "monster", target: monster });
  const previous = monster.flameMantleTurns || 0;
  monster.flameMantleTurns = Math.max(previous, turns);
  if (messages && monster.flameMantleTurns > previous) {
    messages.push(previous > 0
      ? `${monster.name}の炎が強まった！(${monster.flameMantleTurns}ターン)`
      : `${monster.name}は炎を身にまとった！(${monster.flameMantleTurns}ターン)`);
  }
  return monster.flameMantleTurns > previous;
}

/** ヤバイ食料の毒。攻撃力-2、持続は通常毒の2倍。 */
export function applyYabaiPoison(entity, kind, opts = {}) {
  if (kind === "player") {
    return applyPlayerPoison(entity, { blessed: true, atkLoss: 2, sourceName: opts.sourceName || null });
  }
  if (isStatusImmune(entity)) return { blocked: true, newlyApplied: false, atkLoss: 0, turns: 0, remaining: entity?.poisonedTurns || 0 };
  const target = opts.target || entity;
  const newlyApplied = !entity.poisoned;
  const turns = statusTurns("poison", { kind: "monster", blessed: true, target });
  entity.poisoned = true;
  entity.poisonedTurns = (entity.poisonedTurns || 0) + turns;
  let atkLoss = 0;
  if (newlyApplied && !entity.poisonHalfAtk) {
    entity.poisonOrigAtk = entity.atk;
    atkLoss = Math.min(2, Math.max(0, (entity.atk || 1) - 1));
    entity.atk = Math.max(1, (entity.atk || 1) - atkLoss);
    entity.poisonHalfAtk = true;
  }
  return { newlyApplied, atkLoss, turns, remaining: entity.poisonedTurns };
}

/** プレイヤーの毒と、それに紐づく攻撃力低下をまとめて解除する。 */
export function clearPlayerPoison(player) {
  if (!player) return false;
  const hadPoison = !!player.poisoned || (player.poisonedTurns || 0) > 0 || (player.poisonAtkLoss || 0) > 0;
  player.poisoned = false;
  player.poisonedTurns = 0;
  delete player.poisonSourceName;
  if ((player.poisonAtkLoss || 0) > 0) {
    player.atk += player.poisonAtkLoss;
    player.poisonAtkLoss = 0;
  }
  return hadPoison;
}

/**
 * HPが0以下になった瞬間に解除する状態異常。
 *
 * HP0後に蘇生する場合でも、眠り・鈍足などの行動阻害が残ると
 * 自動ターン処理だけが進み続けるため、HP代入フックから共通で呼ぶ。
 * MP回復禁止（mpSealTurns。HP0復活の1000ターンのみ）や有利な効果は対象外。
 */
export function hasClearableStatusAilments(entity) {
  if (!entity) return false;
  return [
    entity.sleepTurns, entity.sleepInterruptedTurns, entity.paralyzeTurns,
    entity.foodHasteTurns,
    entity.paralyzed, entity.frozenTurns, entity.petrifiedTurns, entity.slowTurns, entity.slowSkip,
    entity.confusedTurns, entity.drunkTurns, entity.drunkenTurns,
    entity.poisoned, entity.poisonedTurns, entity.poisonAtkLoss, entity.poisonHalfAtk,
    entity.sealedTurns, entity.sealed, entity.attackSealTurns, entity.darknessTurns, entity.blind,
    entity.blindTurns, entity.bewitchedTurns, entity.fleeingTurns,
    entity.immobileTurns, entity.knockdownTurns, entity.potConfinedTurns, entity.vomitStunTurns,
    entity.oilyTurns, entity.soakedTurns, entity.flameMantleTurns,
    entity.defSoftenedTurns, entity.atkDebuffTurns, entity.defDebuffTurns,
    entity.pacifistTurns, entity.hypnosisPending, entity.caswackTurns,
    entity.poisonArrowDamageHalves,
  ].some((value) => typeof value === "boolean" ? value : (value || 0) > 0);
}

export function clearStatusEffectsOnHpZero(entity) {
  if (!entity) return false;
  const clearReverse = entity.hp <= 0 && (entity.reverseTurns || 0) > 0;
  const hadStatus = hasClearableStatusAilments(entity) || clearReverse;
  // 逆転は死亡時に解除し、復活のHP回復を反転させない。生存中の治療では維持する。
  if (clearReverse) entity.reverseTurns = 0;

  /* プレイヤーの毒による攻撃力低下を戻す。 */
  if ((entity.poisonAtkLoss || 0) > 0) {
    entity.atk = (Number(entity.atk) || 0) + entity.poisonAtkLoss;
    entity.poisonAtkLoss = 0;
  }
  /* モンスターの毒による攻撃力半減を戻す。 */
  if (entity.poisonHalfAtk) {
    entity.atk = entity.poisonOrigAtk ?? entity.atk;
    delete entity.poisonHalfAtk;
    delete entity.poisonOrigAtk;
  }
  delete entity.poisonArrowDamageHalves;
  delete entity.poisonArrowDamageTurns;

  entity.sleepTurns = 0;
  entity.sleepInterruptedTurns = 0;
  entity.foodHasteTurns = 0;
  delete entity.foodHasteMultiplier;
  entity.paralyzeTurns = 0;
  entity.paralyzed = false;
  entity._paralyzeHp = null;
  entity.paralyzeHits = 0;
  entity.frozenTurns = 0;
  entity.petrifiedTurns = 0;
  entity.slowTurns = 0;
  entity.slowSkip = false;
  delete entity.slowRingSkipsRemaining;
  entity.confusedTurns = 0;
  entity.drunkTurns = 0;
  entity.drunkenTurns = 0;
  entity.poisoned = false;
  entity.poisonedTurns = 0;
  delete entity.sporePoisonKillerId;
  delete entity.sporePoisonKillerName;
  entity.sealedTurns = 0;
  entity.sealed = false;
  entity.attackSealTurns = 0;
  entity.darknessTurns = 0;
  entity.blind = false;
  entity.blindTurns = 0;
  entity.bewitchedTurns = 0;
  entity.fleeingTurns = 0;
  entity.immobileTurns = 0;
  entity.knockdownTurns = 0;
  entity.potConfinedTurns = 0;
  entity.potConfinedPotId = null;
  entity.vomitStunTurns = 0;
  // 捕獲は物理的な拘束なので通常の治療では解除しない。死亡時の清算だけは従来どおり行う。
  if (entity.hp <= 0) entity.capturedBy = null;
  entity.oilyTurns = 0;
  entity.soakedTurns = 0;
  entity.flameMantleTurns = 0;
  entity.defSoftenedTurns = 0;
  entity.atkDebuffTurns = 0;
  entity.defDebuffTurns = 0;
  entity.pacifistTurns = 0;
  entity.hypnosisPending = 0;
  entity.caswackTurns = 0;

  /* 自動スキップ・次回行動予約の残骸も状態異常と一緒に捨てる。 */
  delete entity._slowAutoAdv;
  delete entity._eqSpeedAutoAdv;
  delete entity._eqSpeedSlowPending;
  delete entity._dashInterrupt;
  delete entity._pendingParalysisOutcome;
  delete entity._autoParalysisResolvedHp;
  delete entity._pendingSleepWake;
  delete entity._autoWakeMsgRef;
  delete entity._pendingDormantWake;

  return hadStatus;
}

const monsterHpGetters = new WeakSet();

export function installMonsterHpHook(monster) {
  if (!monster || typeof monster !== "object") return false;
  const descriptor = Object.getOwnPropertyDescriptor(monster, "hp");
  if (descriptor?.get && monsterHpGetters.has(descriptor.get)) return false;

  let currentHp = Number(monster.hp) || 0;
  const getHp = function getMonsterHp() { return currentHp; };
  monsterHpGetters.add(getHp);
  Object.defineProperty(monster, "hp", {
    configurable: true,
    enumerable: true,
    get: getHp,
    set(value) {
      const prevHp = currentHp;
      const nextHp = Number(value);
      if (!Number.isFinite(nextHp)) {
        currentHp = value;
        return;
      }
      if (nextHp > 0 && this._sealedAtDeath) delete this._sealedAtDeath;
      if (nextHp < currentHp && this.baseKind === "boss_shinryu" && (this.mightyGuardTurns || 0) > 0 && !this.sealed && !this._bypassMightyGuard) {
        if (Number.isFinite(this.maxHp) && nextHp === this.maxHp && currentHp > this.maxHp) {
          currentHp = nextHp;
          return;
        }
        const incomingDamage = currentHp - nextHp;
        currentHp = Math.max(0, currentHp - Math.max(1, Math.floor(incomingDamage / 2)));
      } else {
        currentHp = nextHp;
      }
      if (currentHp <= 0) {
        this._sealedAtDeath = !!this.sealed;
        this.dormant = false;
        this.dormantHouse = false;
        this._dormantTouched = false;
        delete this._dormantHp;
        clearStatusEffectsOnHpZero(this);
        return;
      }
      const capacityClamp = Number.isFinite(this.maxHp) && currentHp === this.maxHp && prevHp > this.maxHp;
      if (currentHp < prevHp && !capacityClamp && !this._suppressHpDamageHook) {
        delete this._autoParalysisResolvedHp;
        if (this.dormantHouse || this.dormant) {
          const sleepingLion = this.subtype === "sleepingLion";
          if (this.dormantHouse) {
            this.dormantHouse = false;
            this.aware = true;
          }
          if (this.dormant) {
            this.dormant = false;
            this._dormantTouched = false;
            delete this._dormantHp;
            if (sleepingLion) this.aware = true;
          }
          if (sleepingLion) {
            this._movedThisTurn = true;
            this._justWoke = true;
          }
          this._pendingDormantWake = { hp: currentHp };
          registerPendingDamageStatusEntity(this);
        }
        applyDamageParalysisStep(this);
      }
    },
  });
  return true;
}

export function isAttackSealed(entity) {
  return (entity?.attackSealTurns || 0) > 0;
}

/** 祝福された封印の追加効果。通常攻撃を封じる。祝福倍率はかけない（10T固定、ボスは半分）。 */
export function applyAttackSeal(entity, opts = {}) {
  const { kind = "player", target = entity } = opts;
  if (!entity || isStatusImmune(entity, opts.ml, kind === "monster" ? target?.name : null)) return 0;
  if (kind === "monster" && blockLargeMonsterStatus(target, "attackSeal", opts.ml)) return 0;
  if (kind === "monster") startLargeMonsterStatusCooldown(target, "attackSeal");
  const turns = statusTurns("attackSeal", { kind, target: kind === "monster" ? target : null });
  entity.attackSealTurns = (entity.attackSealTurns || 0) + turns;
  return turns;
}

/**
 * モンスターに金縛りを付与。
 * - 通常敵: 永続（有効な攻撃・効果を受けると解除）。祝福時は paralyzeHits=2
 * - ボス: 有限 20T の半分（通常上限10T、祝福時は上限20T）を付与。被ダメでも解除
 * @returns {number} 付与ターン（通常敵の永続は PERMANENT_TURNS）
 */
export function applyMonsterParalyze(target, { blessed = false, ml = null, name = null } = {}) {
  if (!target || isStatusImmune(target, ml, name || target?.name)) return 0;
  if (blockLargeMonsterStatus(target, "paralyze", ml)) return 0;
  startLargeMonsterStatusCooldown(target, "paralyze");
  installMonsterHpHook(target);
  delete target._pendingParalysisOutcome;
  delete target._autoParalysisResolvedHp;
  const nm = name || target.name || "敵";
  target.paralyzed = true;
  target._paralyzeHp = target.hp;

  if (target.isBoss) {
    const turns = statusTurns("paralyze", { kind: "monster", blessed, target });
    target.paralyzeTurns = Math.max(target.paralyzeTurns || 0, turns);
    target.paralyzeHits = blessed ? 2 : 0;
    if (ml) ml.push(`${nm}は金縛りになった！(${turns}ターン)${blessed ? "【祝】" : ""}`);
    return turns;
  }

  // 通常敵: 時間制限なし
  target.paralyzeTurns = 0;
  if (blessed) {
    target.paralyzeHits = 2;
    if (ml) ml.push(`${nm}は強い金縛りになった！2回ダメージを受けないと解けない！【祝】`);
  } else {
    target.paralyzeHits = 0;
    if (ml) ml.push(`${nm}は金縛りになった！動けない！`);
  }
  return PERMANENT_TURNS;
}

/** 敵の暗闇。再付与は持続を加算し、直進方向は維持する。 */
export function applyMonsterDarkness(monster, turns, ml = null) {
  if (!monster || !(turns > 0) || isStatusImmune(monster, ml, monster?.name)) return 0;
  if (blockLargeMonsterStatus(monster, "darkness", ml)) return 0;
  startLargeMonsterStatusCooldown(monster, "darkness");
  const wasDark = (monster.darknessTurns || 0) > 0;
  monster.darknessTurns = (monster.darknessTurns || 0) + turns;
  monster.aware = false;
  if (!wasDark) monster.darkDir = null;
  return monster.darknessTurns;
}

/** 敵の幻惑。再付与は逃走タイマーを加算する。 */
export function applyMonsterBewitch(monster, turns, ml = null) {
  if (!monster || !(turns > 0) || isStatusImmune(monster, ml, monster?.name)) return 0;
  if (blockLargeMonsterStatus(monster, "bewitch", ml)) return 0;
  startLargeMonsterStatusCooldown(monster, "bewitch");
  monster.fleeingTurns = (monster.fleeingTurns || 0) + turns;
  return monster.fleeingTurns;
}
