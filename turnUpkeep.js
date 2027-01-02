import { isStatusImmune } from "./statusImmunity.js";
/**
 * プレイヤーのターン開始後に必ず進む基礎状態（ターン数・空腹・自然回復）を更新する。
 * 依存する装備判定は注入し、ゲーム UI や敵行動には依存しない。
 */
import { monsterAreaHitCount, monsterOccupiesCell } from "./monsterGeometry.js";
import { statusTurns, resolveParalysisHit, withStatusMessageFlush } from "./statusDuration.js";
import { isMpRecoveryBlocked } from "./mpRules.js";
import { maintainPlayerHaste } from "./actionClock.js";
import { DRUNK_VOMIT_HUNGER_LOSS, shouldVomit } from "./intoxication.js";
import { consumeBarrier, countEquippedRings } from "./utils.js";

export function advancePlayerUpkeep(player, messages, {
  hasAbility,
  hasRingEffect,
  calcHungerDrainRate,
  onHungerDamageStarted = () => {},
}) {
  player.turns++;
  /* 旧セーブに半端な満腹度が残っていても、以後は整数で扱う。 */
  player.hunger = Math.floor(Math.max(0, Number(player.hunger) || 0));
  /* 回復の指輪は装備個数分だけ +1（2個なら +2）。再生防具とも加算で重複 */
  const regenRingCount = (player.rings || []).filter((r) => r?.effect === "regen_ring").length;
  const hungerRate = calcHungerDrainRate(player);
  player._hungerTick = (player._hungerTick || 0) + hungerRate;
  while (player._hungerTick >= 10) {
    player._hungerTick -= 10;
    player.hunger = Math.max(0, player.hunger - 1);
  }

  /* 既にHP0以下（死亡確定）のプレイヤーは嘔吐・空腹で死因を上書きしない。 */
  if (player.hp > 0 && shouldVomit(player)) {
    applyPlayerVomit(player, messages, { hungerLoss: DRUNK_VOMIT_HUNGER_LOSS, causePrefix: "酩酊して" });
  }

  /* 蜂蜜回復は空腹ダメージより先。HP0以下や毒状態からは回復させない。 */
  if ((player.honeyRegenTurns || 0) > 0 && player.hp > 0 && !player.poisoned) {
    const heal = Math.min(2, player.maxHp - player.hp);
    if (heal > 0) player.hp += heal;
  }

  if (player.hunger === 0 && player.hp > 0) {
    player.deathCause = "空腹により";
    if (!player._hungerDmgStarted) {
      player._hungerDmgStarted = true;
      messages.push("空腹でHPが減り始めた！");
      onHungerDamageStarted();
    } else if (player.turns % 10 === 0) {
      messages.push("空腹でHPが減っている...");
    }
    player.hp--;
    interruptPlayerSleep(player, messages, "空腹の苦しみで目が覚めた！");
    resolveParalysisHit(player, messages);
  } else if (!player.poisoned && player.hp > 0 && player.hp < player.maxHp) {
    const baseRegen = 1 + Math.floor(Math.max(0, Number(player.maxHp) || 0) / 100)
      + (hasAbility(player.armor, "regen") ? 1 : 0)
      + regenRingCount
      + (player.magicRegenBonus || 0);
    player.hp = Math.min(player.maxHp, player.hp + baseRegen);
  }
}

/** 闘気防具の隣接ダメージを適用し、倒した敵は既存の撃破処理へ渡す。 */
export function applyArmorAura(player, dungeon, messages, { hasAbility, killMonster }) {
  if (!hasAbility(player.armor, "aura") || dungeon.monsters.length === 0) return;
  for (const monster of [...dungeon.monsters]) {
    if (monster.hp <= 0 || monster.isPlayerClone || monster.disguisedAsItem || monster.state === "friendly" ||
        (monster.type === "shopkeeper" && (monster.state !== "hostile" || Boolean(monster._npcRetaliationTargetId)))) continue;
    const adjacentCells = monsterAreaHitCount(monster, player.x - 1, player.y - 1, 3);
    if (!adjacentCells) continue;
    if (consumeBarrier(monster, messages)) continue;
    const damage = adjacentCells * 2;
    monster.hp -= damage;
    resolveParalysisHit(monster, messages);
    messages.push(`闘気が${monster.name}に${damage}ダメージ！`);
    if (monster.hp <= 0 && dungeon.monsters.includes(monster)) {
      killMonster(monster);
    }
  }
}

/** 乗られ続けた魔方陣を消耗させる。固定転送陣は別経路でしか消えない。 */
export function advancePentacleWear(player, dungeon, messages) {
  if (!dungeon.pentacles?.length || player.hp <= 0) return;
  const toRemove = [];
  for (const pentacle of dungeon.pentacles) {
    if (pentacle.kind === "fixed_portal" || pentacle.fixed) continue;
    const playerOn = pentacle.x === player.x && pentacle.y === player.y;
    const monsterOn = !playerOn && dungeon.monsters.some((monster) =>
      monster.hp > 0 && monsterOccupiesCell(monster, pentacle.x, pentacle.y)
    );
    if (!playerOn && !monsterOn) continue;

    pentacle.standTurns = (pentacle.standTurns || 0) + 1;
    if (pentacle.standTurns === 25) {
      messages.push(`${pentacle.name}がかすれてきた…(残り${30 - pentacle.standTurns}ターン)`);
    }
    if (pentacle.standTurns >= 30) {
      toRemove.push(pentacle);
      messages.push(`${pentacle.name}が消えた！`);
    }
  }
  if (toRemove.length > 0) {
    dungeon.pentacles = dungeon.pentacles.filter((pentacle) => !toRemove.includes(pentacle));
  }
}

/** プレイヤーの嘔吐処理。満腹度減少、最大HP10%のダメージ、1ターン硬直を適用する。 */
export function applyPlayerVomit(player, messages, { hungerLoss = 10, causePrefix = "" } = {}) {
  if (!player) return 0;
  const currentHunger = Math.floor(Math.max(0, Number(player.hunger) || 0));
  const lost = Math.min(currentHunger, Math.max(0, Math.floor(Number(hungerLoss) || 0)));
  player.hunger = Math.max(0, currentHunger - lost);
  if (player.hunger === 0 && currentHunger > 0) player._hungerDmgStarted = true;

  if (causePrefix) {
    if (lost > 0) {
      messages.push(`${causePrefix}嘔吐した！満腹度が${lost}減った！`);
    } else {
      messages.push(`${causePrefix}嘔吐したが、空腹で何も出なかった。`);
    }
  }

  const vomitDamage = Math.max(1, Math.floor((player.maxHp || 100) * 0.1));
  player.hp -= vomitDamage;
  if (player.hp <= 0) {
    player.deathCause = "激しい嘔吐により";
  }
  player.vomitStunTurns = Math.max(player.vomitStunTurns || 0, 1);
  messages.push(`激しい嘔吐で体力を消耗した！${vomitDamage}ダメージ！`);
  return vomitDamage;
}

/** プレイヤー操作を受け付けず、ターンだけを進める状態かを返す。 */
export function hasForcedTurn(player) {
  if (!player || player.hp <= 0) return false;
  return (player.sleepTurns || 0) > 0 ||
    (player.sleepInterruptedTurns || 0) > 0 ||
    (player.paralyzeTurns || 0) > 0 ||
    (player.frozenTurns || 0) > 0 ||
    (player.petrifiedTurns || 0) > 0 ||
    !!player.slowSkip ||
    (player.potConfinedTurns || 0) > 0 ||
    (player.vomitStunTurns || 0) > 0;
}

/**
 * ダメージで睡眠から起きたことを記録する。
 * 自然に目覚めた場合と区別し、次のプレイヤーターンを行動不能にする。
 */
export function interruptPlayerSleep(player, messages, wakeMessage = "衝撃で目が覚めた！") {
  if (!player) return false;
  if (player._autoWakeMsgRef) {
    const { arr, idx } = player._autoWakeMsgRef;
    delete player._autoWakeMsgRef;
    if (arr === messages && wakeMessage !== "衝撃で目が覚めた！" && arr[idx] === "衝撃で目が覚めた！") {
      arr[idx] = wakeMessage;
    } else if (arr !== messages && messages) {
      withStatusMessageFlush(() => messages.push(wakeMessage));
    }
    return true;
  }
  if (player._pendingSleepWake) {
    delete player._pendingSleepWake;
    if ((player.sleepTurns || 0) > 0) {
      player.sleepTurns = 0;
      player.sleepInterruptedTurns = Math.max(player.sleepInterruptedTurns || 0, 1);
    }
    withStatusMessageFlush(() => {
      messages?.push(wakeMessage);
    });
    return true;
  }
  if ((player.sleepTurns || 0) <= 0) return false;
  player.sleepTurns = 0;
  player.sleepInterruptedTurns = Math.max(player.sleepInterruptedTurns || 0, 1);
  withStatusMessageFlush(() => {
    messages?.push(wakeMessage);
  });
  return true;
}

/**
 * 行動不能・自動スキップの1ターン分を進める。
 * 壺からの脱出だけは敵行動後に解決するため、呼び出し側へ通知する。
 */
export function advanceForcedTurn(player, messages) {
  if ((player.sleepTurns || 0) > 0) {
    player.sleepTurns--;
    messages.push(player.sleepTurns > 0 ? `眠っている...あと${player.sleepTurns}ターン` : "目が覚めた！");
    return { advanced: true, exitPotAfterTurn: false };
  }
  if ((player.sleepInterruptedTurns || 0) > 0) {
    player.sleepInterruptedTurns--;
    messages.push("目が覚めたが、体が動かなかった！");
    return { advanced: true, exitPotAfterTurn: false };
  }
  if ((player.paralyzeTurns || 0) > 0) {
    player.paralyzeTurns--;
    if (player.paralyzeTurns > 0) {
      messages.push(`金縛りにあっている...あと${player.paralyzeTurns}ターン`);
    } else {
      player.paralyzed = false;
      player.paralyzeHits = 0;
      player._paralyzeHp = null;
      messages.push("金縛りが解けた！");
    }
    return { advanced: true, exitPotAfterTurn: false };
  }
  if ((player.frozenTurns || 0) > 0) {
    player.frozenTurns--;
    messages.push(player.frozenTurns > 0 ? `凍りついている...あと${player.frozenTurns}ターン` : "氷が解けた！動けるようになった！");
    return { advanced: true, exitPotAfterTurn: false };
  }
  if ((player.petrifiedTurns || 0) > 0) {
    player.petrifiedTurns--;
    messages.push(player.petrifiedTurns > 0 ? `体が石化している...あと${player.petrifiedTurns}ターン` : "石化が解けた！動けるようになった！");
    return { advanced: true, exitPotAfterTurn: false };
  }
  if ((player.potConfinedTurns || 0) > 0) {
    messages.push("壺から出られない！");
    player.potConfinedTurns--;
    return { advanced: true, exitPotAfterTurn: player.potConfinedTurns === 0 };
  }
  if ((player.vomitStunTurns || 0) > 0) {
    player.vomitStunTurns--;
    messages.push("嘔吐の苦しみで体が動かなかった！");
    return { advanced: true, exitPotAfterTurn: false };
  }
  if (player.slowSkip) {
    player.slowSkip = (player.slowRingSkipsRemaining || 0) > 0;
    if (player.slowSkip) player.slowRingSkipsRemaining--;
    else delete player.slowRingSkipsRemaining;
    const isEqualSpeedSkip = player._eqSpeedSlowPending || false;
    delete player._eqSpeedSlowPending;
    if (isEqualSpeedSkip) {
      messages.push("等速の魔方陣によりターンがスキップされた...");
      player._eqSpeedAutoAdv = true;
    } else {
      messages.push("鈍足でターンがスキップされた...");
      player._slowAutoAdv = true;
    }
    return { advanced: true, exitPotAfterTurn: false };
  }
  return { advanced: false, exitPotAfterTurn: false };
}

/** 敵行動より前に減少する、地形に依存しない状態タイマーを更新する。 */
export function advanceEarlyStatusTimers(player, messages) {
  if ((player.mpSealTurns || 0) > 0) player.mpSealTurns--;
  if (player.turns % 100 === 0 && !isMpRecoveryBlocked(player) && (player.mp || 0) < (player.maxMp || 0)) {
    player.mp = Math.min(player.mp + 1, player.maxMp);
  }
  if ((player.sealedTurns || 0) > 0) {
    player.sealedTurns--;
    if (player.sealedTurns === 0) messages.push("封印が解けた！");
  }
  if ((player.attackSealTurns || 0) > 0) {
    player.attackSealTurns--;
    if (player.attackSealTurns === 0) messages.push("攻撃封印が解けた！");
  }
  if ((player.fireExplosionNullTurns || 0) > 0) {
    player.fireExplosionNullTurns--;
    if (player.fireExplosionNullTurns === 0) messages.push("炎と爆発の不発効果が切れた！");
  }
  if (player.poisoned) {
    if ((player.poisonedTurns || 0) <= 0) {
      player.poisonedTurns = statusTurns("poison", { kind: "player" });
    }
    player.poisonedTurns--;
    if (player.hp > 0) {
      player.deathCause = player.poisonSourceName
        ? `${player.poisonSourceName}の毒により`
        : "毒により";
      const poisonDamage = Math.max(1, Math.floor(player.hp * 0.03));
      player.hp -= poisonDamage;
      messages.push(`毒に冒されている！${poisonDamage}ダメージ！`);
      interruptPlayerSleep(player, messages, "毒の苦しみで目が覚めた！");
      resolveParalysisHit(player, messages);
    }
    if (player.poisonedTurns <= 0) {
      player.poisoned = false;
      delete player.poisonSourceName;
      messages.push("毒の効果が切れた。攻撃力の低下は残っている...");
    }
  }
  if ((player.oilyTurns || 0) > 0) {
    player.oilyTurns--;
    if (player.oilyTurns === 0) messages.push("油が落ちた。炎への弱点が消えた。");
  }
  if ((player.soakedTurns || 0) > 0) {
    player.soakedTurns--;
    if (player.soakedTurns === 0) messages.push("体が乾いた。ずぶ濡れが解けた。");
  }
  if ((player.immobileTurns || 0) > 0) player.immobileTurns--;
  if ((player.floatTurns || 0) > 0) {
    player.floatTurns--;
    if (player.floatTurns === 0) {
      player._floatJustExpired = true;
      messages.push("浮遊が解けた！");
    }
  }
  if ((player.invisibleTurns || 0) > 0) {
    player.invisibleTurns--;
    if (player.invisibleTurns === 0) messages.push("透明が解けた！敵に見えるようになった。");
  }
  if ((player.caswackTurns || 0) > 0) {
    player.caswackTurns--;
    if (player.caswackTurns === 0) messages.push("カスワックの呪いが解けた！");
  }
}

/** 行動速度と知覚系の基本状態タイマーを更新する。 */
export function advanceCoreStatusTimers(player, messages, { isSlowAutoAdvance = false } = {}) {
  if ((player.slowTurns || 0) > 0) {
    player.slowTurns--;
    if (player.slowTurns <= 0) messages.push("鈍足が解けた！");
    else if (!isSlowAutoAdvance) player.slowSkip = true;
  }
  if (!isSlowAutoAdvance) {
    const slowRings = countEquippedRings(player, "slow_ring");
    if (slowRings > 0) {
      player.slowSkip = true;
      // slowSkip 自体が最初の1拍を分担する。2個ならさらに2拍スキップする。
      player.slowRingSkipsRemaining = 2 ** slowRings - 2;
    }
  }
  const timedMessages = [
    ["confusedTurns", "混乱が解けた！"],
    ["drunkTurns", "酔いが覚めた！"],
    ["drunkenTurns", "酩酊が覚めた！"],
    ["darknessTurns", "暗闇が晴れた！視界が戻った！"],
    ["bewitchedTurns", "幻惑が解けた！周囲の見た目が正常に戻った！"],
    ["defSoftenedTurns", "軟化が解けた！防御力が戻った！"],
    ["monsterSenseTurns", "モンスター感知が切れた！"],
    ["statusImmune", "状態防止が切れた！"],
    ["sureHitTurns", "必中状態が切れた！"],
  ];
  for (const [key, message] of timedMessages) {
    if ((player[key] || 0) > 0) {
      player[key]--;
      if (player[key] <= 0) messages.push(message);
    }
  }
}

/** 食料などで得る一時強化とデバフを更新する。 */
export function advanceConsumableBuffTimers(player, messages) {
  const timers = [
    ["spicyAtkTurns", "辛さによるダメージブーストが切れた！"],
    ["pacifistTurns", "平和主義状態が解けた！攻撃できるようになった。"],
    ["reverseTurns", "逆転状態が解けた！ダメージと回復が元に戻った。"],
    ["curryFireResTurns", "カレーの炎耐性が切れた！"],
    ["iceCreamFireResTurns", "アイスの耐火効果が切れた！"],
    ["misoDefTurns", "味噌の防御ブーストが切れた！"],
    ["oliveEvasionTurns", "オリーブオイルの回避効果が切れた！"],
    ["sesameCritTurns", "ごまの会心ブーストが切れた！"],
    ["butterHungerTurns", "バターの腹持ち効果が切れた！"],
    ["mayonnaiseWaterProofTurns", "マヨネーズの耐水効果が切れた！"],
    ["yogurtImmuneTurns", "ヨーグルトの免疫効果が切れた！"],
    ["soyExpTurns", "醤油の経験値ブーストが切れた！"],
    ["luckTurns", "幸運の効果が切れた！"],
    ["unluckTurns", "不運の効果が切れた！"],
    ["garlicDmgTurns", "にんにくの追加ダメージが切れた！"],
    ["lemonThrowTurns", "レモンの投擲ブーストが切れた！"],
    ["atkDebuffTurns", "攻撃力の半減デバフが解けた！"],
    ["defDebuffTurns", "防御力の半減デバフが解けた！"],
    ["magicReflectTurns", "魔法反射が切れた！"],
  ];
  for (const [key, message] of timers) {
    if ((player[key] || 0) > 0) {
      player[key]--;
      if (player[key] <= 0) messages.push(message);
    }
  }
  if ((player.magicPowerAtkTurns || 0) > 0) {
    player.magicPowerAtkTurns--;
    if (player.magicPowerAtkTurns <= 0) {
      const _bonus = player.magicPowerAtkBonus || 0;
      player.atk = Math.max(1, player.atk - _bonus);
      player.magicPowerAtkBonus = 0;
      messages.push("剛力の魔法が切れた！攻撃力が戻った！");
    }
  }
  if ((player.magicGuardDefTurns || 0) > 0) {
    player.magicGuardDefTurns--;
    if (player.magicGuardDefTurns <= 0) {
      const _bonus = player.magicGuardDefBonus || 0;
      player.def = Math.max(0, player.def - _bonus);
      player.magicGuardDefBonus = 0;
      messages.push("守護の魔法が切れた！防御力が戻った！");
    }
  }
  if ((player.magicRegenTurns || 0) > 0) {
    player.magicRegenTurns--;
    if (player.magicRegenTurns <= 0) {
      player.magicRegenBonus = 0;
      messages.push("再生の魔法が切れた！");
    }
  }
  /* ドーピングは強化終了後にだけ副作用へ移行する。移行したターンは
     副作用を消費せず、次のターンから50ターンを数える。 */
  if ((player.dopingTurns || 0) > 0) {
    player.dopingTurns--;
    if (player.dopingTurns <= 0 && player.dopingAftereffectPending) {
      player.dopingAftereffectPending = false;
      if (!isStatusImmune(player, messages)) {
        player.dopingAftereffectTurns = 50;
        messages.push("ドーピングの効果が切れ、副作用で攻撃力と防御力が半減した！(50ターン)");
      }
    }
  } else if ((player.dopingAftereffectTurns || 0) > 0) {
    player.dopingAftereffectTurns--;
    if (player.dopingAftereffectTurns <= 0) messages.push("ドーピングの副作用が切れた！攻撃力と防御力が戻った！");
  }
  if ((player.honeyRegenTurns || 0) > 0) {
    player.honeyRegenTurns--;
    if (player.honeyRegenTurns <= 0) messages.push("蜂蜜の自然回復が切れた！");
  }
}

/** 等速の魔方陣、鈍足、倍速、ターン制の一時効果を所定順で進める。 */
export function advancePlayerSpeedPhase(player, dungeon, messages, {
  findRoom,
  inMagicSealRoom,
  tickBubbleGold,
}) {
  const isEqualSpeedAutoAdvance = player._eqSpeedAutoAdv || false;
  delete player._eqSpeedAutoAdv;
  const isSlowAutoAdvance = player._slowAutoAdv || isEqualSpeedAutoAdvance;
  delete player._slowAutoAdv;
  const equalSpeedPentacle = !inMagicSealRoom(player.x, player.y, dungeon) && dungeon.pentacles?.find((pentacle) => {
    if (pentacle.kind !== "equal_speed") return false;
    const pentacleRoom = findRoom(dungeon.rooms, pentacle.x, pentacle.y);
    return pentacleRoom && findRoom(dungeon.rooms, player.x, player.y) === pentacleRoom;
  });

  if (equalSpeedPentacle?.blessed) {
    maintainPlayerHaste(player, 2);
  }
  advanceCoreStatusTimers(player, messages, { isSlowAutoAdvance });
  advanceConsumableBuffTimers(player, messages);
  tickBubbleGold(player, messages);

  if ((player.hasteTurns || 0) > 0) {
    player.hasteTurns--;
    if (player.hasteTurns <= 0) {
      player.hasteUsed = false;
      const wasTriple = (player.hasteSpeed || 2) >= 3;
      delete player.hasteSpeed;
      if (!equalSpeedPentacle?.blessed) messages.push(wasTriple ? "3倍速が解けた！" : "2倍速が解けた！");
    }
  }
  if (equalSpeedPentacle?.cursed && !isSlowAutoAdvance) {
    player.slowSkip = true;
    player._eqSpeedSlowPending = true;
  }
}
