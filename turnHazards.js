import { canActivateTrap } from "./trapActivationTurn.js";
import { advanceMeteors } from './meteor.js';
import { advancePetroBreaths } from './petroBreath.js';
import { advanceCaswacks } from './ohplenty.js';
import { advanceOmegaShinryuAttacks } from './omegaShinryu.js';
import { countEquippedRings } from "./utils.js";

/** 敵移動後・敵攻撃前に発火する罠、爆発、時限爆弾を解決する。 */
export function resolveTurnHazards(state, player, messages, {
  random = Math.random,
  doExplosion,
  runMineExplosion,
  doTimeBombExplosion,
  fireTrapPlayer,
  getItemName,
  lu,
  ident,
  tickTimedEffects = true,
  worldTicks = 1,
}) {
  const dungeon = state.dungeon;
  if ((dungeon?.timeStopTurns || 0) > 0) return { spinFired: false };
  if (tickTimedEffects) advanceMeteors(dungeon, player, messages, lu, worldTicks);
  if (tickTimedEffects) advancePetroBreaths(dungeon, player, messages, lu, worldTicks);
  if (tickTimedEffects) advanceCaswacks(dungeon, player, messages, lu, worldTicks);
  if (tickTimedEffects) advanceOmegaShinryuAttacks(dungeon, player, messages, lu, worldTicks, {
    fireTrapFn: typeof fireTrapPlayer === "function"
      ? (trap, p, dg, ml) => fireTrapPlayer(trap, p, dg, ml, getItemName, lu, { ident })
      : null,
  });
  if (tickTimedEffects && player.hp > 0) {
    let blasts = 0;
    const rings = countEquippedRings(player, "explode_ring");
    for (let i = 0; i < rings; i++) {
      if (random() < 0.05) blasts++;
    }
    for (let i = 0; i < blasts && player.hp > 0 && state.dungeon === dungeon; i++) {
      messages.push("指輪が爆発した！");
      doExplosion(player.x, player.y, dungeon, player, messages, getItemName, "爆発の指輪", null, null, false, true);
    }
  }

  if (!state._pendingMineExplosion && dungeon._pendingMineExplosion) {
    state._pendingMineExplosion = dungeon._pendingMineExplosion;
  }
  delete dungeon._pendingMineExplosion;
  if (state._pendingMineExplosion && player.hp > 0) {
    const pendingMine = state._pendingMineExplosion;
    delete state._pendingMineExplosion;
    const trap = pendingMine.trapId != null ? { id: pendingMine.trapId }
      : dungeon.traps?.find(t => t.effect === "explode" && t.x === pendingMine.x && t.y === pendingMine.y);
    if (!trap || canActivateTrap(dungeon, trap, true)) {
      messages.push(`${pendingMine.name}が発動！`);
      runMineExplosion(dungeon, pendingMine, player, messages, lu);
    }
  }

  if (tickTimedEffects && worldTicks > 0 && dungeon.pendingBombs?.length > 0 && player.hp > 0) {
    for (const bomb of [...dungeon.pendingBombs]) {
      // 先行する爆発に誘爆・消火されたものは、再び起爆しない。
      if (!dungeon.pendingBombs.includes(bomb)) continue;
      bomb.turnsLeft -= worldTicks;
      if (bomb.turnsLeft <= 0) {
        // 爆発処理に入る前に消費し、誘爆先から逆に誘爆されるのを防ぐ。
        dungeon.pendingBombs = dungeon.pendingBombs.filter(pending => pending !== bomb);
        const killerMon = bomb.killerMonId
          ? (dungeon.monsters?.find(monster => monster.id === bomb.killerMonId) || {
              id: bomb.killerMonId, name: bomb.sourceName || "モンスター", hp: 0,
            })
          : null;
        const bombLabel = (killerMon || bomb.sourceName)
          ? `${killerMon?.name || bomb.sourceName}のマスタードボム`
          : "時限爆弾の罠";
        messages.push(`${bombLabel}が大爆発した！`);
        doTimeBombExplosion(bomb.x, bomb.y, dungeon, player, messages, lu, getItemName,
          { sourcePending: bomb, killerMon });
      } else {
        if (!bomb.suppressCountdownMessage) {
          messages.push(`時限爆弾の罠：あと${bomb.turnsLeft}ターンで爆発！`);
        }
      }
    }
  }

  if (!state._pendingSpin || player.hp <= 0) return { spinFired: false };
  const pendingSpin = state._pendingSpin;
  delete state._pendingSpin;
  if (!canActivateTrap(dungeon, pendingSpin)) return { spinFired: false };
  const spinResult = fireTrapPlayer(pendingSpin, player, dungeon, messages, getItemName, lu, { ident });
  return { spinFired: true, spinPitfall: spinResult === "pitfall" };
}
