import { describe, expect, it, vi } from "vitest";
import { T } from "../utils.js";
import { advanceMonsterUpkeep } from "../monsterUpkeep.js";

function advance(dungeon, player = { x: 0, y: 0 }, messages = [], overrides = {}) {
  const defeated = [];
  advanceMonsterUpkeep(dungeon, player, messages, {
    hasCursedExplosionPentacle: () => false,
    inMagicSealRoom: () => false,
    inCursedMagicSealRoom: () => false,
    onMonsterDefeated: (monster) => defeated.push(monster),
    ...overrides,
  });
  return defeated;
}

describe("advanceMonsterUpkeep", () => {
  it("酩酊中は嘔吐で現HPの10%を受け、時間も減る", () => {
    const monster = { name: "敵", x: 0, y: 0, hp: 100, maxHp: 100, drunkenTurns: 2 };
    const dungeon = { monsters: [monster], map: [[T.FLOOR]], pentacles: [] };
    const messages = [];
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      advance(dungeon, undefined, messages);
    } finally {
      random.mockRestore();
    }
    expect(monster).toMatchObject({ hp: 90, drunkenTurns: 1 });
    expect(messages).toEqual(["敵は酩酊して嘔吐した！自分に10ダメージ！"]);
  });

  it("嘔吐で倒れた敵は自滅として撃破処理へ渡す", () => {
    const monster = { name: "敵", x: 0, y: 0, hp: 1, maxHp: 100, drunkenTurns: 1 };
    const dungeon = { monsters: [monster], map: [[T.FLOOR]], pentacles: [] };
    const onMonsterDefeated = vi.fn();
    const messages = [];
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      advanceMonsterUpkeep(dungeon, { x: 2, y: 2 }, messages, {
        hasCursedExplosionPentacle: () => false,
        inMagicSealRoom: () => false,
        inCursedMagicSealRoom: () => false,
        onMonsterDefeated,
      });
    } finally {
      random.mockRestore();
    }
    expect(onMonsterDefeated).toHaveBeenCalledWith(monster, { killerMon: monster });
    expect(dungeon.monsters).toContain(monster); // 実際の除去は撃破コールバック側が行う
    expect(monster.drunkenTurns).toBe(1); // 以後の状態解除は撃破コールバックが担当する
  });

  it("ボスは基準マスが外れていても、体の一部が聖域に触れればダメージを受ける", () => {
    const boss = { name: "巨人", x: 2, y: 2, hp: 100, maxHp: 100, isBoss: true, bodySize: 2 };
    const dungeon = { monsters: [boss], map: [], pentacles: [{ kind: "sanctuary", name: "聖域の魔方陣", x: 3, y: 3 }] };
    const messages = [];
    advance(dungeon, { x: 0, y: 0, turns: 1 }, messages);
    expect(boss.hp).toBe(75);
    expect(messages.some((m) => m.includes("聖域の魔方陣"))).toBe(true);
  });

  it("大型は基準マスが外れていても、体の一部が雷の魔方陣に触れればダメージを受ける", () => {
    const monster = { name: "大型ゴブリン", x: 2, y: 2, hp: 100, maxHp: 100, bodySize: 2 };
    const dungeon = { monsters: [monster], map: [], pentacles: [{ kind: "thunder_trap", name: "雷の魔方陣", x: 3, y: 3 }] };
    const messages = [];
    advance(dungeon, { x: 0, y: 0, turns: 1 }, messages);
    expect(monster.hp).toBe(75);
  });

  it.each([
    [{}, "beast", 40, 1],
    [{ blessed: true }, "beast", 40, 1],
    [{ cursed: true }, "undead", 40, 1],
    [{ cursed: true }, "beast", 40, 1],
    [{ cursed: true }, "beast", 58, 2],
  ])("雷の魔方陣%sから%sを守る（開始HP %i）", (options, kind, hp, barrier) => {
    const monster = { name: "大型の敵", kind, x: 2, y: 2, bodySize: 2,
      hp, maxHp: 58, barrier: 2, elemWeak: "thunder" };
    const dungeon = { monsters: [monster], map: [], pentacles: [
      { kind: "thunder_trap", name: "雷の魔方陣", x: 3, y: 3, ...options },
      { kind: "thunder_trap", name: "雷の魔方陣", x: 2, y: 3, ...options },
    ] };
    const defeated = advance(dungeon);
    expect(monster).toMatchObject({ hp, barrier });
    expect(defeated).toEqual([]);
  });

  it("ボスの自然回復と油・浮遊の終了を処理する", () => {
    const titan = { name: "巨人", baseKind: "im_boss_titan", x: 0, y: 0, hp: 90, maxHp: 100, oilyTurns: 2, isBoss: true };
    const kraken = { name: "海魔", baseKind: "im_boss_kraken", x: 1, y: 0, hp: 70, maxHp: 100, floatTurns: 1 };
    const dungeon = { monsters: [titan, kraken], map: [[T.FLOOR, T.WATER]], pentacles: [] };
    const messages = [];

    advance(dungeon, undefined, messages);

    expect(titan).toMatchObject({ hp: 95, oilyTurns: 1 });
    expect(kraken).toMatchObject({ hp: 90, floatTurns: 0 });
    expect(messages).toEqual(["巨人の肉体が再生した！(+5HP)", "海魔は水中で体力を回復した！(+20HP)", "海魔の浮遊が解けた！"]);
  });

  it("雷弱点と呪われた雷のアンデッド撃破を処理する", () => {
    const weak = { name: "鳥", x: 0, y: 0, hp: 60, maxHp: 60, elemWeak: "thunder" };
    const undead = { name: "骸骨", kind: "undead", x: 1, y: 0, hp: 20, maxHp: 20 };
    const dungeon = {
      monsters: [weak, undead],
      map: [[T.FLOOR, T.FLOOR]],
      pentacles: [
        { name: "雷の魔方陣", kind: "thunder_trap", x: 0, y: 0 },
        { name: "呪われた雷", kind: "thunder_trap", cursed: true, x: 1, y: 0 },
      ],
    };
    const messages = [];
    const defeated = advance(dungeon, undefined, messages);

    expect(weak.hp).toBe(10);
    expect(defeated).toEqual([undead]);
    expect(messages).toEqual(["雷の魔方陣が鳥を打った！50ダメージ！雷弱点！", "呪われた雷の力が骸骨を傷つけた！25ダメージ！(アンデッド)"]);
  });

  it("呪われた爆発の魔方陣は呪われていない雷だけを打ち消し、呪われた雷は敵にも効く", () => {
    const weak = { name: "鳥", x: 0, y: 0, hp: 40, maxHp: 40, elemWeak: "thunder" };
    const hurt = { name: "傷ついた敵", x: 1, y: 0, hp: 10, maxHp: 40 };
    const dungeon = {
      monsters: [weak, hurt],
      map: [[T.FLOOR, T.FLOOR]],
      pentacles: [
        { name: "雷の魔方陣", kind: "thunder_trap", x: 0, y: 0 },
        { name: "呪われた雷", kind: "thunder_trap", cursed: true, x: 1, y: 0 },
      ],
    };
    const messages = [];
    const defeated = advance(dungeon, undefined, messages, { hasCursedExplosionPentacle: () => true });

    expect(weak.hp).toBe(40);
    expect(hurt.hp).toBe(35);
    expect(defeated).toEqual([]);
    expect(messages).toEqual(["呪われた雷の力で傷ついた敵のHPが25回復した！"]);
  });

  it("敵のドーピングは強化終了後に副作用へ移行し、50ターン後に元へ戻る", () => {
    const monster = {
      name: "敵", x: 0, y: 0, hp: 100, maxHp: 100,
      atk: 20, def: 8, dopingTurns: 1, dopingAftereffectPending: true,
      _dopingBaseAtk: 10, _dopingBaseDef: 4,
    };
    const dungeon = { monsters: [monster], map: [[T.FLOOR]], pentacles: [] };
    const messages = [];

    advance(dungeon, undefined, messages);
    expect(monster).toMatchObject({ dopingTurns: 0, dopingAftereffectTurns: 50, atk: 5, def: 2 });

    for (let i = 0; i < 50; i++) advance(dungeon, undefined, messages);
    expect(monster).toMatchObject({ dopingAftereffectTurns: 0, atk: 10, def: 4 });
    expect(messages.at(-1)).toBe("敵のドーピング副作用が切れた！攻撃力と防御力が戻った！");
  });

  it("一時浮遊が切れたときに onFloatExpired コールバックが呼ばれる", () => {
    const monster = { name: "敵", x: 0, y: 0, hp: 50, maxHp: 50, floatTurns: 1 };
    const dungeon = { monsters: [monster], map: [[T.WATER]], pentacles: [] };
    const messages = [];
    const onFloatExpired = vi.fn();

    advance(dungeon, { x: 2, y: 2 }, messages, { onFloatExpired });

    expect(monster.floatTurns).toBe(0);
    expect(onFloatExpired).toHaveBeenCalledWith(monster);
  });

  it("祝福された重力の魔方陣下では浮遊ボスも毎ターンの水没ダメージを受ける", () => {
    const boss = { name: "浮遊ボス", x: 0, y: 0, hp: 100, maxHp: 100, isBoss: true, float: true };
    const dungeon = {
      monsters: [boss],
      map: [[T.WATER]],
      pentacles: [{ kind: "gravity", name: "重力の魔方陣", blessed: true, x: 2, y: 2 }],
    };
    const messages = [];

    advance(dungeon, { x: 2, y: 2, turns: 1 }, messages);

    expect(boss.hp).toBe(75);
    expect(messages.some((m) => m.includes("水中から逃れられず"))).toBe(true);
  });
});
