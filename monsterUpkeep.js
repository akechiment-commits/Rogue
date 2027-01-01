import { isStatusImmune } from "./statusImmunity.js";
import { resolveParalysisHit } from "./statusDuration.js";
import { T, applyMonsterDopingStats, consumeBarrier, restoreMonsterDopingStats, hasGravityPentacle, hasCursedGravityPentacle } from "./utils.js";
import { advanceLargeMonsterStatusCooldowns } from "./largeMonsterStatus.js";
import { drunkenVomitDamage, shouldVomit } from "./intoxication.js";
import { blockLargeMonsterDamage } from "./largeMonsterDamage.js";
import { monEffectiveFloat, monEffectiveWaterWalker, monEffectiveWallWalker, monHasElementWeakness } from "./monTraits.js";
import { monsterBodyCells } from "./monsterGeometry.js";

/** 攻撃後のモンスター回復・状態タイマー・地形と魔方陣の継続効果を進める。 */
export function advanceMonsterUpkeep(dungeon, player, messages, {
  hasCursedExplosionPentacle,
  inMagicSealRoom,
  inCursedMagicSealRoom,
  onMonsterDefeated,
  onFloatExpired = null,
}) {
  for (const monster of dungeon.monsters) {
    if (monster.hp <= 0) continue;
    if (monster.baseKind === "im_boss_titan" && !monster.sealed) {
      const heal = Math.min(5, monster.maxHp - monster.hp);
      if (heal > 0) {
        monster.hp += heal;
        messages.push(`${monster.name}の肉体が再生した！(+${heal}HP)`);
      }
    }
    if (!monster.sealed && (monster.baseKind === "im_boss_kraken" || monster.baseKind === "boss_krakenbio") &&
        dungeon.map[monster.y]?.[monster.x] === T.WATER) {
      const healRate = monster.baseKind === "boss_krakenbio" ? 30 : 20;
      const heal = Math.min(healRate, monster.maxHp - monster.hp);
      if (heal > 0) {
        monster.hp += heal;
        messages.push(`${monster.name}は水中で体力を回復した！(+${heal}HP)`);
      }
    }
  }

  for (const monster of dungeon.monsters) {
    advanceLargeMonsterStatusCooldowns(monster);
    if (monster.isPlayerClone && monster.hp > 0 && (monster.cloneTurns || 0) > 0) {
      monster.cloneTurns = Math.max(0, monster.cloneTurns - 1);
      if (monster.cloneTurns <= 0) {
        monster.hp = 0;
        messages.push("分身の時間切れで消えた！");
      }
    }
    if ((monster.dopingTurns || 0) > 0) {
      monster.dopingTurns--;
      if (monster.dopingTurns <= 0) {
        if (monster.dopingAftereffectPending && !isStatusImmune(monster, messages, monster.name)) {
          monster.dopingAftereffectTurns = 50;
          monster.dopingAftereffectPending = false;
          applyMonsterDopingStats(monster, 0.5);
          messages.push(`${monster.name}のドーピング効果が切れ、副作用で攻撃力と防御力が半減した！(50ターン)`);
        } else {
          monster.dopingAftereffectPending = false;
          restoreMonsterDopingStats(monster);
          messages.push(`${monster.name}のドーピング効果が切れた！攻撃力と防御力が戻った！`);
        }
      }
    } else if ((monster.dopingAftereffectTurns || 0) > 0) {
      monster.dopingAftereffectTurns--;
      if (monster.dopingAftereffectTurns <= 0) {
        restoreMonsterDopingStats(monster);
        messages.push(`${monster.name}のドーピング副作用が切れた！攻撃力と防御力が戻った！`);
      }
    }
    if ((monster.oilyTurns || 0) > 0) {
      monster.oilyTurns = Math.max(0, monster.oilyTurns - 1);
      if (monster.oilyTurns <= 0) messages.push(`${monster.name}の油まみれが取れた。`);
    }
    if ((monster.floatTurns || 0) > 0) {
      monster.floatTurns--;
      if (monster.floatTurns <= 0) {
        messages.push(`${monster.name}の浮遊が解けた！`);
        onFloatExpired?.(monster);
      }
    }
    if ((monster.foodHasteTurns || 0) > 0) {
      monster.foodHasteTurns--;
      if (monster.foodHasteTurns <= 0) {
        delete monster.foodHasteMultiplier;
        messages.push(`${monster.name}の速さが元に戻った！`);
      }
    }
    if ((monster.drunkTurns || 0) > 0) {
      monster.drunkTurns--;
      if (monster.drunkTurns <= 0) messages.push(`${monster.name}の酔いが覚めた！`);
    }
    if ((monster.drunkenTurns || 0) > 0) {
      if (shouldVomit(monster)) {
        const damage = drunkenVomitDamage(monster.hp);
        monster.hp -= damage;
        messages.push(`${monster.name}は酩酊して嘔吐した！自分に${damage}ダメージ！`);
        resolveParalysisHit(monster, messages);
        if (monster.hp <= 0) {
          onMonsterDefeated(monster, { killerMon: monster });
          continue;
        }
      }
      monster.drunkenTurns--;
      if (monster.drunkenTurns <= 0) messages.push(`${monster.name}の酩酊が覚めた！`);
    }
  }

  const _expiredClones = dungeon.monsters.filter((monster) => monster.isPlayerClone && monster.hp <= 0);
  if (_expiredClones.length > 0) {
    dungeon.monsters = dungeon.monsters.filter((monster) => !_expiredClones.includes(monster));
  }

  for (const monster of [...dungeon.monsters]) {
    if (monster.hp <= 0 || !monster.isBoss) continue;
    const sanctuary = dungeon.pentacles?.find((pentacle) =>
      pentacle.kind === "sanctuary" && monsterBodyCells(monster).some((cell) => cell.x === pentacle.x && cell.y === pentacle.y)
    );
    if (!sanctuary || inMagicSealRoom(sanctuary.x, sanctuary.y, dungeon)) continue;

    const currentTurn = player?._largeMonsterDamageTurn ?? player?.turns;
    if (monster._sanctuaryEntryDamageTurn != null && monster._sanctuaryEntryDamageTurn === currentTurn) {
      delete monster._sanctuaryEntryDamageTurn;
      continue;
    }
    if (blockLargeMonsterDamage(monster, player, messages)) continue;

    const damage = Math.max(1, Math.floor(monster.hp / 4));
    monster.hp -= damage;
    messages.push(`${sanctuary.name || "聖域の魔方陣"}の力で${monster.name}が${damage}ダメージを受けた！`);
    resolveParalysisHit(monster, messages);
    if (monster.hp <= 0) onMonsterDefeated(monster);
  }

  const currentTurn = player?._largeMonsterDamageTurn ?? player?.turns;
  for (const monster of [...dungeon.monsters]) {
    if (monster.hp <= 0 || !monster.isBoss) continue;
    const onWater = dungeon.map[monster.y]?.[monster.x] === T.WATER ||
      dungeon.springs?.some((spring) => spring.x === monster.x && spring.y === monster.y);
    const magicImmune = !!(monster.magicImmune && !monster.sealed);
    const effFloat = (monEffectiveFloat(monster) && (magicImmune || !hasGravityPentacle(dungeon, monster.x, monster.y))) ||
      (!magicImmune && !monster.sealed && !hasGravityPentacle(dungeon, monster.x, monster.y) && hasCursedGravityPentacle(dungeon, monster.x, monster.y));
    if (!onWater || monster.waterOnly || monEffectiveWaterWalker(monster) || effFloat) {
      delete monster._waterEntryDamageTurn;
      continue;
    }
    if (monster._waterEntryDamageTurn != null && monster._waterEntryDamageTurn === currentTurn) {
      delete monster._waterEntryDamageTurn;
      continue;
    }
    if (blockLargeMonsterDamage(monster, player, messages)) continue;

    const damage = Math.max(1, Math.floor(monster.hp / 4));
    monster.hp -= damage;
    messages.push(`${monster.name}は水中から逃れられず${damage}ダメージを受けた！`);
    resolveParalysisHit(monster, messages);
    if (monster.hp <= 0) onMonsterDefeated(monster);
  }

  for (const monster of [...dungeon.monsters]) {
    if (monster.hp <= 0 || !monster.isBoss) continue;
    const tile = dungeon.map[monster.y]?.[monster.x];
    const canRemainInWall = (tile === T.WALL || tile === T.BWALL) && monEffectiveWallWalker(monster);
    if ((tile !== T.WALL && tile !== T.BWALL) || canRemainInWall) {
      delete monster._wallEntryDamageTurn;
      continue;
    }
    if (monster._wallEntryDamageTurn != null && monster._wallEntryDamageTurn === currentTurn) {
      delete monster._wallEntryDamageTurn;
      continue;
    }
    if (blockLargeMonsterDamage(monster, player, messages)) continue;

    const damage = Math.max(1, Math.floor(monster.hp / 4));
    monster.hp -= damage;
    messages.push(`${monster.name}は壁から出られず${damage}ダメージを受けた！`);
    resolveParalysisHit(monster, messages);
    if (monster.hp <= 0) onMonsterDefeated(monster);
  }

  if (!dungeon.pentacles?.some((pentacle) => pentacle.kind === "thunder_trap")) return;
  const thunderNegated = hasCursedExplosionPentacle(dungeon);
  for (const monster of [...dungeon.monsters]) {
    if (monster.hp <= 0) continue;
    const pentacle = dungeon.pentacles.find((entry) =>
      entry.kind === "thunder_trap" && monsterBodyCells(monster).some((cell) => cell.x === entry.x && cell.y === entry.y)
    );
    if (!pentacle || (monster.magicImmune && !monster.sealed) || inMagicSealRoom(pentacle.x, pentacle.y, dungeon)) continue;
    if (thunderNegated && !pentacle.cursed) continue;

    if (pentacle.cursed && monster.kind !== "undead") {
      const heal = Math.min(25, monster.maxHp - monster.hp);
      if (heal > 0 && !consumeBarrier(monster, messages)) {
        monster.hp += heal;
        messages.push(`${pentacle.name}の力で${monster.name}のHPが${heal}回復した！`);
      }
      continue;
    }
    if (consumeBarrier(monster, messages)) continue;

    if (pentacle.cursed) {
      monster.hp -= 25;
      messages.push(`${pentacle.name}の力が${monster.name}を傷つけた！25ダメージ！(アンデッド)`);
      resolveParalysisHit(monster, messages);
      if (monster.hp <= 0) onMonsterDefeated(monster);
      continue;
    }

    const weaknessMultiplier = monHasElementWeakness(monster, "thunder") ? 2 : 1;
    const cursedSealMultiplier = inCursedMagicSealRoom(pentacle.x, pentacle.y, dungeon) ? 2 : 1;
    const damage = Math.round((pentacle.blessed ? 50 : 25) * weaknessMultiplier * cursedSealMultiplier);
    monster.hp -= damage;
    messages.push(`${pentacle.name}が${monster.name}を打った！${damage}ダメージ！${weaknessMultiplier > 1 ? "雷弱点！" : ""}`);
    resolveParalysisHit(monster, messages);
    if (monster.hp <= 0) onMonsterDefeated(monster);
  }
}
