import { describe, it, expect } from "vitest";
import {
  statusTurns, monsterStatusTurns, STATUS_BASE, PERMANENT_TURNS, BOSS_PARALYZE_TURNS,
  isPermanentTurns, applyMonsterParalyze, applyMonsterDarkness, applyMonsterBewitch,
  applyPlayerPoison, applyYabaiPoison, clearStatusEffectsOnHpZero,
} from "../statusDuration.js";
import { hasForcedTurn } from "../turnUpkeep.js";

describe("statusTurns", () => {
  it("祝福は×2（永続にはしない）", () => {
    expect(statusTurns("sleep", { kind: "player", blessed: true })).toBe(12);
    expect(statusTurns("paralyze", { kind: "player", blessed: true })).toBe(20);
    expect(statusTurns("darkness", { kind: "player", blessed: true })).toBe(40);
    expect(statusTurns("darkness", { kind: "monster", blessed: true })).toBe(100);
    expect(statusTurns("bewitch", { kind: "player", blessed: true })).toBe(40);
    expect(statusTurns("bewitch", { kind: "monster", blessed: true })).toBe(100);
    expect(statusTurns("oily", { kind: "player" })).toBe(50);
  });

  it("ボスの有限状態は付与時に半分になり、その値を表示できる", () => {
    const target = { isBoss: true };
    expect(statusTurns("sleep", { kind: "monster", target })).toBe(3);
    expect(statusTurns("confuse", { kind: "monster", target })).toBe(10);
    expect(statusTurns("darkness", { kind: "monster", target })).toBe(10);
    expect(statusTurns("bewitch", { kind: "monster", target })).toBe(10);
    expect(statusTurns("oily", { kind: "monster", target })).toBe(10);
    expect(statusTurns("confuse", { kind: "monster", blessed: true, target })).toBe(20);
    expect(statusTurns("darkness", { kind: "monster", blessed: true, target })).toBe(20);
    expect(statusTurns("bewitch", { kind: "monster", blessed: true, target })).toBe(20);
    expect(statusTurns("oily", { kind: "monster", blessed: true, target })).toBe(20);
    expect(statusTurns("caswack", { kind: "monster", target })).toBe(10);
    expect(statusTurns("berserker", { kind: "monster", target })).toBe(10);
    expect(statusTurns("drunk", { kind: "monster", target })).toBe(10);
    expect(statusTurns("float", { kind: "monster", target })).toBe(10);
  });

  it("ボスへの永続封印は付与時に半分の10T", () => {
    expect(statusTurns("seal", { kind: "monster", target: { isBoss: true } })).toBe(10);
    expect(statusTurns("seal", { kind: "monster", blessed: true, target: { isBoss: true } })).toBe(20);
    expect(statusTurns("seal", { kind: "monster", target: { isBoss: false } })).toBe(PERMANENT_TURNS);
    expect(statusTurns("seal", { kind: "monster", blessed: true, target: { isBoss: false } })).toBe(PERMANENT_TURNS);
  });
});

describe("applyMonsterDarkness / applyMonsterBewitch", () => {
  it("暗闇の再付与は持続を加算し、直進方向は維持する", () => {
    const mon = { darknessTurns: 0, aware: true };
    applyMonsterDarkness(mon, 50);
    expect(mon).toMatchObject({ darknessTurns: 50, aware: false, darkDir: null });
    mon.darkDir = [1, 0];
    applyMonsterDarkness(mon, 50);
    expect(mon.darknessTurns).toBe(100);
    expect(mon.darkDir).toEqual([1, 0]);
  });

  it("幻惑の再付与は逃走タイマーを加算する", () => {
    const mon = { fleeingTurns: 20 };
    expect(applyMonsterBewitch(mon, 50)).toBe(70);
    expect(mon.fleeingTurns).toBe(70);
  });
});

describe("applyPlayerPoison", () => {
  it("再付与は持続を加算し、攻撃力低下は重ねない", () => {
    const p = { atk: 8, poisoned: false, poisonedTurns: 0 };
    const first = applyPlayerPoison(p);
    expect(first).toMatchObject({ newlyApplied: true, atkLoss: 1, turns: 5, remaining: 5 });
    expect(p.atk).toBe(7);
    const again = applyPlayerPoison(p);
    expect(again).toMatchObject({ newlyApplied: false, atkLoss: 0, turns: 5, remaining: 10 });
    expect(p.atk).toBe(7);
    expect(p.poisonedTurns).toBe(10);
  });
});

describe("applyYabaiPoison", () => {
  it("プレイヤーは攻撃力-2、毒持続10ターン", () => {
    const p = { atk: 8, poisoned: false, poisonedTurns: 0 };
    const result = applyYabaiPoison(p, "player");
    expect(result).toMatchObject({ newlyApplied: true, atkLoss: 2, turns: 10 });
    expect(p.atk).toBe(6);
    expect(p.poisonedTurns).toBe(10);
    expect(p.poisonAtkLoss).toBe(2);
  });

  it("モンスターは攻撃力-2、毒持続10ターン（ボスは5ターン）", () => {
    const mon = { atk: 12, poisoned: false };
    const result = applyYabaiPoison(mon, "monster");
    expect(result).toMatchObject({ newlyApplied: true, atkLoss: 2, turns: 10 });
    expect(mon.atk).toBe(10);
    expect(mon.poisonedTurns).toBe(10);

    const boss = { atk: 20, isBoss: true, poisoned: false };
    const bossResult = applyYabaiPoison(boss, "monster");
    expect(bossResult.turns).toBe(5);
    expect(boss.atk).toBe(18);

    const stacked = { atk: 12, poisoned: true, poisonedTurns: 4, poisonHalfAtk: true, poisonOrigAtk: 12 };
    const stackedResult = applyYabaiPoison(stacked, "monster");
    expect(stackedResult).toMatchObject({ newlyApplied: false, atkLoss: 0, remaining: 14 });
    expect(stacked.atk).toBe(12);
  });
});

describe("applyMonsterParalyze", () => {
  it("通常敵は時間制限なし。祝福は2回被ダメ", () => {
    const mon = { name: "ネズミ", hp: 10 };
    applyMonsterParalyze(mon);
    expect(mon.paralyzed).toBe(true);
    expect(mon.paralyzeTurns || 0).toBe(0);
    expect(mon.paralyzeHits || 0).toBe(0);

    const mon2 = { name: "ネズミ", hp: 10 };
    applyMonsterParalyze(mon2, { blessed: true });
    expect(mon2.paralyzed).toBe(true);
    expect(mon2.paralyzeHits).toBe(2);
    expect(mon2.paralyzeTurns || 0).toBe(0);
  });

  it("ボスは付与時に上限10T、祝福のみ例外で上限20T、monsterStatusTurnsも同様", () => {
    const boss = { name: "ボス", hp: 100, isBoss: true };
    expect(applyMonsterParalyze(boss)).toBe(BOSS_PARALYZE_TURNS / 2);
    expect(boss.paralyzeTurns).toBe(10);

    const boss2 = { name: "ボス", hp: 100, isBoss: true };
    expect(applyMonsterParalyze(boss2, { blessed: true })).toBe(20);
    expect(boss2.paralyzeTurns).toBe(20);
    expect(monsterStatusTurns(50, { isBoss: true })).toBe(10);
    expect(monsterStatusTurns(50, { isBoss: true }, { blessed: true })).toBe(20);
    expect(monsterStatusTurns(10, { isBoss: true })).toBe(5);
  });
});

describe("clearStatusEffectsOnHpZero", () => {
  it("毒切れ後の攻撃力低下だけでも状態異常として治療を報告する", () => {
    const player = { hp: 50, atk: 10, poisoned: false, poisonedTurns: 0, poisonAtkLoss: 2 };
    expect(clearStatusEffectsOnHpZero(player)).toBe(true);
    expect(player.atk).toBe(12);
    expect(player.poisonAtkLoss).toBe(0);
    expect(clearStatusEffectsOnHpZero(player)).toBe(false);
    expect(player.atk).toBe(12);
  });

  it("石化中の死亡・復活後に行動不能を持ち越さない", () => {
    const player = { hp: 0, petrifiedTurns: 3, mpSealTurns: 1000 };
    expect(clearStatusEffectsOnHpZero(player)).toBe(true);
    player.hp = 10;
    expect(player.petrifiedTurns).toBe(0);
    expect(hasForcedTurn(player)).toBe(false);
    expect(player.mpSealTurns).toBe(1000);
  });

  it("HP0時に行動阻害・デバフ・毒を解除し、毒の攻撃力低下も戻す", () => {
    const player = {
      hp: 0,
      atk: 7,
      poisonAtkLoss: 2,
      sleepTurns: 4,
      sleepInterruptedTurns: 1,
      paralyzeTurns: 3,
      frozenTurns: 2,
      slowTurns: 5,
      slowSkip: true,
      confusedTurns: 6,
      poisoned: true,
      poisonedTurns: 4,
      sealedTurns: 7,
      darknessTurns: 8,
      immobileTurns: 2,
      oilyTurns: 9,
      soakedTurns: 3,
      defSoftenedTurns: 4,
      atkDebuffTurns: 5,
      defDebuffTurns: 6,
      potConfinedTurns: 2,
      vomitStunTurns: 1,
      hypnosisPending: 1,
      mpSealTurns: 1000,
    };

    expect(clearStatusEffectsOnHpZero(player)).toBe(true);
    expect(player).toMatchObject({
      atk: 9,
      sleepTurns: 0,
      sleepInterruptedTurns: 0,
      paralyzeTurns: 0,
      frozenTurns: 0,
      slowTurns: 0,
      slowSkip: false,
      confusedTurns: 0,
      poisoned: false,
      poisonedTurns: 0,
      poisonAtkLoss: 0,
      sealedTurns: 0,
      darknessTurns: 0,
      immobileTurns: 0,
      oilyTurns: 0,
      soakedTurns: 0,
      defSoftenedTurns: 0,
      atkDebuffTurns: 0,
      defDebuffTurns: 0,
      potConfinedTurns: 0,
      vomitStunTurns: 0,
      hypnosisPending: 0,
      mpSealTurns: 1000,
    });
  });

  it("モンスターのHP0時は毒の攻撃力半減と敵専用状態も解除する", () => {
    const monster = {
      hp: 0,
      atk: 10,
      poisonHalfAtk: true,
      poisonOrigAtk: 20,
      paralyzed: true,
      paralyzeHits: 2,
      blind: true,
      blindTurns: 5,
      fleeingTurns: 9999,
      sealed: true,
      sealedTurns: 10,
    };

    clearStatusEffectsOnHpZero(monster);
    expect(monster).toMatchObject({
      atk: 20,
      paralyzed: false,
      paralyzeHits: 0,
      blind: false,
      blindTurns: 0,
      fleeingTurns: 0,
      sealed: false,
      sealedTurns: 0,
    });
    expect(monster.poisonHalfAtk).toBeUndefined();
    expect(monster.poisonOrigAtk).toBeUndefined();
  });
});
