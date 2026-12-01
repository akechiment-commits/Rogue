import { describe, it, expect, vi } from "vitest";
import { applyWandEffect, triggerWandBreakEffect, fireWandBolt, takeRandomSageInventoryItems, monsterFireLightning } from "../wands.js";
import { applySpellEffect, breakAltar } from "../items.js";
import { T } from "../utils.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { makeStatue, makeAltar } from "../fixtures.js";
import { drainAnims, pushPlayerTeleportAnim } from "../animEvents.js";
import { lootAllowedInDungeon } from "../dungeonContent.js";
import { MONS, makeMonsterFromBase } from "../monsters.js";

describe("applyWandEffect", () => {
  const dg = makeEmptyDg();
  const noop = () => {};

  it.each(["item", "trap", "bigbox", "statue"].flatMap(kind =>
    [0.5, 1, 2].map(multiplier => ({ kind, multiplier }))))(
    "テレポートの杖は次元宝物庫の入口に$kindを移さない（倍率 $multiplier）", ({ kind, multiplier }) => {
      const vault = { x: 8, y: 5 };
      const target = { id: "target", name: "対象", x: 7, y: 5 };
      const dungeon = makeEmptyDg({ dimensionalVaults: [vault], statues: [] });
      const collections = { item: dungeon.items, trap: dungeon.traps, bigbox: dungeon.bigboxes, statue: dungeon.statues };
      collections[kind].push(target);
      dungeon.map.forEach(row => row.fill(T.WALL));
      dungeon.map[5][5] = T.SU;
      dungeon.map[5][7] = dungeon.map[5][8] = T.FLOOR;
      dungeon.map[5][9] = T.SD;
      const player = makePlayer();

      applyWandEffect("warp", kind, target, 1, 0, dungeon, player, [], noop, null, multiplier);
      expect(target).toMatchObject({ x: 7, y: 5 });

      dungeon.dimensionalVaults = [];
      applyWandEffect("warp", kind, target, 1, 0, dungeon, player, [], noop, null, multiplier);
      expect(target).toMatchObject(vault);
    },
  );

  it("眠りの杖でモンスターを睡眠させる", () => {
    const mon = { name: "スライム", hp: 20, maxHp: 20, x: 6, y: 5, atk: 3 };
    const p = makePlayer();
    const ml = [];
    applyWandEffect("sleep", "monster", mon, 1, 0, dg, p, ml, noop);
    expect(mon.sleepTurns).toBe(6);
    expect(ml.some(m => m.includes("眠り"))).toBe(true);
  });

  it("祝福の眠りの杖は睡眠ターンが長い", () => {
    const mon = { name: "スライム", hp: 20, maxHp: 20, x: 6, y: 5, atk: 3 };
    const p = makePlayer();
    const ml = [];
    applyWandEffect("sleep", "monster", mon, 1, 0, dg, p, ml, noop, null, 2);
    expect(mon.sleepTurns).toBe(12);
  });

  it("氷の杖は氷弱点の敵にダメージ2倍", () => {
    const normal = { name: "スライム", hp: 200, maxHp: 200, x: 6, y: 5, atk: 3 };
    const weak = { name: "ドラゴン", hp: 200, maxHp: 200, x: 7, y: 5, atk: 3, elemWeak: "ice" };
    const p = makePlayer();
    const ml1 = [];
    const ml2 = [];
    applyWandEffect("ice_wand", "monster", normal, 1, 0, dg, p, ml1, noop);
    applyWandEffect("ice_wand", "monster", weak, 1, 0, dg, p, ml2, noop);
    const dmgNormal = 200 - normal.hp;
    const dmgWeak = 200 - weak.hp;
    // normal: rng(15,25) / weak: rng(15,25)*2 → ranges 15-25 vs 30-50
    expect(dmgNormal).toBeGreaterThanOrEqual(15);
    expect(dmgNormal).toBeLessThanOrEqual(25);
    expect(dmgWeak).toBeGreaterThanOrEqual(30);
    expect(dmgWeak).toBeLessThanOrEqual(50);
    expect(ml2.some(m => m.includes("氷弱点"))).toBe(true);
    expect(weak.immobileTurns).toBe(5);
  });

  it("呪われた氷の杖は通常ダメージと同じ幅で回復する", () => {
    const mon = { name: "スライム", hp: 10, maxHp: 200, x: 6, y: 5, atk: 3 };
    const p = makePlayer();
    const ml = [];
    vi.spyOn(Math, "random").mockReturnValue(0);
    applyWandEffect("ice_wand", "monster", mon, 1, 0, dg, p, ml, noop, null, 0.5);
    expect(mon.hp).toBe(25);
    expect(ml.some(m => m.includes("回復"))).toBe(true);
    vi.restoreAllMocks();
  });

  it("アサメは杖のダメージも1.5倍にする", () => {
    const normal = { name: "スライム", hp: 200, maxHp: 200, x: 6, y: 5, atk: 3 };
    const boosted = { name: "スライム", hp: 200, maxHp: 200, x: 7, y: 5, atk: 3 };
    const normalPlayer = makePlayer();
    const asamePlayer = makePlayer({ weapon: { name: "アサメ", type: "weapon", atk: 2, ability: "magic_power" } });
    vi.spyOn(Math, "random").mockReturnValue(0);
    applyWandEffect("lightning", "monster", normal, 1, 0, dg, normalPlayer, [], noop);
    applyWandEffect("lightning", "monster", boosted, 1, 0, dg, asamePlayer, [], noop);
    expect(200 - normal.hp).toBe(20);
    expect(200 - boosted.hp).toBe(30);
    vi.restoreAllMocks();
  });

  it("呪われた魔封じの魔方陣は炎の杖のダメージも2倍にする", () => {
    const localDg = makeEmptyDg({
      rooms: [{ x: 1, y: 1, w: 5, h: 5 }],
      pentacles: [{ kind: "magic_seal", cursed: true, x: 2, y: 2 }],
    });
    const normal = { name: "スライム", hp: 200, maxHp: 200, x: 8, y: 5, atk: 3 };
    const boosted = { name: "スライム", hp: 200, maxHp: 200, x: 3, y: 3, atk: 3 };
    const p = makePlayer();
    vi.spyOn(Math, "random").mockReturnValue(0);
    applyWandEffect("fire_wand", "monster", normal, 1, 0, localDg, p, [], noop);
    applyWandEffect("fire_wand", "monster", boosted, 1, 0, localDg, p, [], noop);
    expect(200 - normal.hp).toBe(20);
    expect(200 - boosted.hp).toBe(40);
    vi.restoreAllMocks();
  });

  it("呪われた鈍足の杖はプレイヤーを加速させる", () => {
    const p = makePlayer();
    const ml = [];
    applyWandEffect("slow", "player", p, 0, 0, dg, p, ml, noop, null, 0.5);
    expect(p.hasteTurns).toBe(10);
    expect(ml.some(m => m.includes("2倍速"))).toBe(true);
  });

  it("祝福の杖は所持中の壺の容量を増やす", () => {
    const p = makePlayer();
    const pot = { name: "ごま油の壺", type: "pot", capacity: 3 };
    p.inventory = [pot];
    applyWandEffect("bless_wand", "player", p, 0, 0, makeEmptyDg(), p, [], noop);
    expect(pot.capacity).toBe(4);
    expect(pot.blessed).toBeUndefined();
  });

  it("祝福の杖が未識別所持品を祝福しても偽名を表示する", () => {
    const p = makePlayer();
    const target = { name: "回復薬", type: "potion", effect: "heal" };
    const ml = [];
    p.inventory = [target];
    applyWandEffect(
      "bless_wand", "player", p, 0, 0, makeEmptyDg(), p, ml, noop, null, 1,
      () => "青い薬",
    );
    expect(ml.some(message => message.includes("青い薬が祝福された"))).toBe(true);
    expect(ml.some(message => message.includes("回復薬が祝福された"))).toBe(false);
  });

  it("呪いの杖は所持中の壺の容量を減らす", () => {
    const p = makePlayer();
    const pot = { name: "ごま油の壺", type: "pot", capacity: 3 };
    p.inventory = [pot];
    applyWandEffect("curse_wand", "player", p, 0, 0, makeEmptyDg(), p, [], noop);
    expect(pot.capacity).toBe(2);
    expect(pot.cursed).toBeUndefined();
  });

  it("プレイヤーの吹き飛ばしは移動元・移動先の演出イベントを発行する", () => {
    drainAnims();
    const localDg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5 });
    applyWandEffect("knockback", "player", p, 1, 0, localDg, p, [], noop);
    const ev = drainAnims().find(e => e.type === "playerKnockback");
    expect(ev).toMatchObject({ fromX: 5, fromY: 5, toX: 15, toY: 5, dx: 1, dy: 0 });
  });

  it("吹き飛ばされた非水棲敵が水に入ると水没して撃破される", () => {
    const localDg = makeEmptyDg();
    for (let wy = 4; wy <= 6; wy++) for (let wx = 6; wx <= 8; wx++) localDg.map[wy][wx] = T.WATER;
    localDg.map[5][8] = T.WALL;
    const p = makePlayer({ x: 5, y: 5 });
    const mon = { name: "スライム", hp: 20, maxHp: 20, exp: 5, x: 6, y: 5, atk: 3 };
    localDg.monsters.push(mon);
    const ml = [];
    applyWandEffect("knockback", "monster", mon, 1, 0, localDg, p, ml, noop);
    expect(localDg.monsters).not.toContain(mon);
    expect(ml.some((message) => message.includes("水没した"))).toBe(true);
  });

  it("吹き飛ばしで水を通過して地上に着地した敵は水没しない", () => {
    const localDg = makeEmptyDg();
    localDg.map[5][7] = T.WATER;
    const p = makePlayer({ x: 5, y: 5 });
    const mon = { name: "スライム", hp: 20, maxHp: 20, exp: 5, x: 6, y: 5, atk: 3 };
    localDg.monsters.push(mon);
    const ml = [];
    applyWandEffect("knockback", "monster", mon, 1, 0, localDg, p, ml, noop);
    expect(localDg.monsters).toContain(mon);
    expect(mon.x).toBe(16);
    expect(ml.some((message) => message.includes("水没した"))).toBe(false);
  });

  it("場所替えで水に移った非水棲敵が水没して撃破される", () => {
    const localDg = makeEmptyDg();
    for (let wy = 4; wy <= 6; wy++) for (let wx = 4; wx <= 6; wx++) localDg.map[wy][wx] = T.WATER;
    const p = makePlayer({ x: 5, y: 5 });
    const mon = { name: "スライム", hp: 20, maxHp: 20, exp: 5, x: 8, y: 5, atk: 3 };
    localDg.monsters.push(mon);
    const ml = [];
    applyWandEffect("swap", "monster", mon, 1, 0, localDg, p, ml, noop);
    expect(localDg.monsters).not.toContain(mon);
    expect(ml.some((message) => message.includes("水没した"))).toBe(true);
  });

  it("プレイヤーのテレポート演出は同じマスでは発行しない", () => {
    drainAnims();
    pushPlayerTeleportAnim(5, 5, 12, 8);
    expect(drainAnims()).toContainEqual({ type: "playerTeleport", fromX: 5, fromY: 5, toX: 12, toY: 8 });
    pushPlayerTeleportAnim(5, 5, 5, 5);
    expect(drainAnims()).toEqual([]);
  });

  it("階層移動は同じ座標でも落下待機を発行できる", () => {
    drainAnims();
    pushPlayerTeleportAnim(5, 5, 5, 5, true);
    expect(drainAnims()).toContainEqual({ type: "playerTeleport", fromX: 5, fromY: 5, toX: 5, toY: 5 });
  });

  it("床の矢・石は祝福の杖・呪いの杖でも祝呪されない", () => {
    const arrow = { name: "木の矢", type: "arrow", count: 10, x: 6, y: 5 };
    const p = makePlayer();
    const ml1 = [], ml2 = [];
    applyWandEffect("bless_wand", "item", arrow, 1, 0, dg, p, ml1, noop);
    expect(arrow.blessed).toBeUndefined();
    expect(ml1.some(m => m.includes("祝福が効かない"))).toBe(true);

    applyWandEffect("curse_wand", "item", arrow, 1, 0, dg, p, ml2, noop);
    expect(arrow.cursed).toBeUndefined();
    expect(ml2.some(m => m.includes("呪いが効かない"))).toBe(true);
  });

  it("魔法無効のモンスターには杖が効かない", () => {
    const mon = { name: "ラプラス", magicImmune: true, hp: 50, maxHp: 50, x: 6, y: 5 };
    const p = makePlayer();
    const ml = [];
    applyWandEffect("sleep", "monster", mon, 1, 0, dg, p, ml, noop);
    expect(mon.sleepTurns).toBeUndefined();
    expect(ml.some(m => m.includes("効かない"))).toBe(true);
  });

  it("変化の杖は現フロアの敵へ変え、祝福・呪いでLvを補正する", () => {
    const floorOneNames = ["ネズミ", "バット", "ムカデ"];
    const p = makePlayer({ depth: 1 });
    for (const [sourceLevel, blMult, expectedLevel] of [[2, 1, 2], [1, 2, 1], [3, 0.5, 3]]) {
      const dg = makeEmptyDg();
      const mon = { name: "対象", hp: 20, maxHp: 20, x: 6, y: 5, monLevel: sourceLevel };
      applyWandEffect("transform", "monster", mon, 1, 0, dg, p, [], noop, null, blMult);
      expect(mon.monLevel).toBe(expectedLevel);
      const namesByLevel = [floorOneNames, ["殺人ネズミ", "青バット", "巨大ムカデ"], ["ものすごいネズミ", "ゴルァバット", "重装甲ムカデ"]];
      expect(namesByLevel[expectedLevel - 1]).toContain(mon.name);
    }
  });

  it("変化の杖で未識別になった大箱の真名を表示しない", () => {
    const p = makePlayer();
    const bb = {
      kind: "change", name: "変化の大箱", x: 6, y: 5,
      capacity: 2, contents: [], revealed: true,
    };
    const ml = [];
    const fakeNames = { synthesis: "赤茶けた大箱" };
    const bigboxNameFn = (box) => box.revealed ? box.name : (fakeNames[box.kind] || "謎の大箱");
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      applyWandEffect("transform", "bigbox", bb, 1, 0, makeEmptyDg(), p, ml, noop, null, 1, null, 0, null, bigboxNameFn);
    } finally {
      randomSpy.mockRestore();
    }

    expect(bb.revealed).toBe(false);
    expect(ml).toContain("変化の大箱は赤茶けた大箱に変化した！");
    expect(ml.some((message) => message.includes("合成の大箱"))).toBe(false);
  });

  it("変化の杖は食料を含む通常アイテムへ変化させる", () => {
    const p = makePlayer();
    const dg = makeEmptyDg();
    const target = { name: "変化対象", type: "weapon", x: 6, y: 5, id: "target" };
    dg.items.push(target);
    const ml = [];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.36);
    try {
      applyWandEffect("transform", "item", target, 1, 0, dg, p, ml, noop);
    } finally {
      randomSpy.mockRestore();
    }

    expect(dg.items).toHaveLength(1);
    expect(dg.items[0].type).toBe("food");
  });

  it("初心者の変化の杖は出現許可品へだけ変化させる", () => {
    for (let i = 0; i < 100; i++) {
      const p = makePlayer({ depth: 1 });
      const dg = makeEmptyDg({ dungeonType: "beginner" });
      const target = { name: "変化対象", type: "weapon", x: 6, y: 5, id: `beginner-target-${i}` };
      dg.items.push(target);
      applyWandEffect("transform", "item", target, 1, 0, dg, p, [], noop);
      expect(dg.items).toHaveLength(1);
      expect(lootAllowedInDungeon(dg.items[0], "beginner", 1)).toBe(true);
    }
  });

  it("変化の魔法は現フロアの敵へ同Lvで変化する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ depth: 1 });
    const mon = { name: "対象", hp: 20, maxHp: 20, x: 6, y: 5, monLevel: 2 };
    applySpellEffect("transform_magic", "monster", mon, 1, 0, dg, p, [], noop);
    expect(mon.monLevel).toBe(2);
    expect(["殺人ネズミ", "青バット", "巨大ムカデ"]).toContain(mon.name);
  });

  it("自分に跳ね返った変化の杖は最大HPを変化させ、減少時は死因を記録する", () => {
    const p = makePlayer({ hp: 100, maxHp: 100 });
    const rngSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      applyWandEffect("transform", "player", p, 0, 0, makeEmptyDg(), p, [], noop);
      expect(p.maxHp).toBe(90);
      expect(p.hp).toBe(90);
      expect(p.deathCause).toBe("変化の杖で");
    } finally {
      rngSpy.mockRestore();
    }
  });

  it("石像と場所替えできる（壊れない）", () => {
    const dg = makeEmptyDg({
      map: Array.from({ length: 30 }, () => Array(60).fill(T.FLOOR)),
      items: [], monsters: [], statues: [],
    });
    const st = makeStatue(8, 5);
    dg.statues.push(st);
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    applyWandEffect("swap", "statue", st, 1, 0, dg, p, ml, noop);
    expect(p.x).toBe(8);
    expect(p.y).toBe(5);
    expect(st.x).toBe(5);
    expect(st.y).toBe(5);
    expect(dg.statues.length).toBe(1);
    expect(ml.some(m => m.includes("入れ替わった"))).toBe(true);
  });

  it("石像にテレポートの杖で石像が移動する（壊れない）", () => {
    const dg = makeEmptyDg({
      map: Array.from({ length: 30 }, () => Array(60).fill(T.FLOOR)),
      items: [], monsters: [], statues: [],
    });
    const st = makeStatue(8, 5);
    dg.statues.push(st);
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    applyWandEffect("warp", "statue", st, 1, 0, dg, p, ml, noop);
    expect(dg.statues.length).toBe(1);
    expect(st.x !== 8 || st.y !== 5).toBe(true);
    expect(ml.some(m => m.includes("テレポート"))).toBe(true);
  });

  it("石像に穴掘り・軟化は敵なしでアイテムのみ", () => {
    for (const eff of ["dig", "soften"]) {
      const dg = makeEmptyDg({
        map: Array.from({ length: 30 }, () => Array(60).fill(T.FLOOR)),
        items: [], monsters: [], statues: [], dungeonType: "intermediate",
      });
      const st = makeStatue(8, 5);
      dg.statues.push(st);
      const p = makePlayer({ x: 5, y: 5, depth: 5 });
      const ml = [];
      applyWandEffect(eff, "statue", st, 1, 0, dg, p, ml, noop);
      expect(dg.statues.length).toBe(0);
      expect(dg.monsters.length).toBe(0);
      expect(dg.items.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("飛びつきの杖は石像の前に着地する", () => {
    const dg = makeEmptyDg({
      map: Array.from({ length: 30 }, () => Array(60).fill(T.FLOOR)),
      items: [], monsters: [], statues: [], traps: [],
    });
    const st = makeStatue(10, 5);
    dg.statues.push(st);
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    fireWandBolt(p, dg, "leap", 1, 0, ml, noop, null, 1);
    expect(p.x).toBe(9);
    expect(p.y).toBe(5);
    expect(dg.statues.length).toBe(1);
    expect(ml.some(m => m.includes("飛びついた"))).toBe(true);
  });

  it("祝福された飛びつきの杖は敵の前に着地したあと金縛りにする", () => {
    const dg = makeEmptyDg({
      map: Array.from({ length: 30 }, () => Array(60).fill(T.FLOOR)),
      items: [], monsters: [], statues: [], traps: [],
    });
    const mon = { name: "ゴブリン", hp: 20, maxHp: 20, x: 10, y: 5, atk: 3 };
    dg.monsters.push(mon);
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    fireWandBolt(p, dg, "leap", 1, 0, ml, noop, null, 2);
    expect(p.x).toBe(9);
    expect(p.y).toBe(5);
    expect(mon.paralyzed).toBe(true);
    expect(ml.some(m => m.includes("飛びついた"))).toBe(true);
    expect(ml.some(m => m.includes("金縛り"))).toBe(true);
  });

  it("通常の飛びつきの杖は敵を金縛りにしない", () => {
    const dg = makeEmptyDg({
      map: Array.from({ length: 30 }, () => Array(60).fill(T.FLOOR)),
      items: [], monsters: [], statues: [], traps: [],
    });
    const mon = { name: "ゴブリン", hp: 20, maxHp: 20, x: 10, y: 5, atk: 3 };
    dg.monsters.push(mon);
    const p = makePlayer({ x: 5, y: 5 });
    fireWandBolt(p, dg, "leap", 1, 0, [], noop, null, 1);
    expect(mon.paralyzed).toBeFalsy();
  });

  it("祝福された物知りの杖は自分に当たると未識別を2個選ぶ", () => {
    const ident = new Set();
    const a = { id: "a", name: "回復薬", type: "potion", effect: "heal" };
    const b = { id: "b", name: "睡眠薬", type: "potion", effect: "sleep" };
    const c = { id: "c", name: "識別済み", type: "potion", effect: "heal_big", fullIdent: true, bcKnown: true };
    ident.add("p:heal_big");
    const picked = takeRandomSageInventoryItems([a, b, c], ident, { blessed: true, count: 2 });
    expect(picked).toHaveLength(2);
    expect(picked.every((item) => item.id === "a" || item.id === "b")).toBe(true);
    expect(takeRandomSageInventoryItems([a, b, c], ident, { count: 1 })).toHaveLength(1);
  });

  it("祭壇に破壊系の杖を当てると祭壇が壊れ、壊したプレイヤーだけが罰を受ける", () => {
    const altar = makeAltar(8, 5);
    const other = { name: "隣の敵", hp: 100, maxHp: 100, x: 8, y: 4, atk: 3 };
    const dg = makeEmptyDg({ altars: [altar], monsters: [other] });
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const ml = [];
    vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      applyWandEffect("lightning", "altar", altar, 1, 0, dg, p, ml, noop);
    } finally {
      vi.restoreAllMocks();
    }
    expect(dg.altars).toHaveLength(0);
    expect(p.hp).toBe(80);
    expect(p.sleepTurns).toBe(6);
    expect(p.confusedTurns).toBe(5);
    expect(p.paralyzeTurns).toBe(10);
    expect(p.slowTurns).toBe(10);
    expect(other.hp).toBe(100);
    expect(ml.some(message => message.includes("祭壇の罰"))).toBe(true);
  });

  it("祭壇の位置系の杖は壊さず、破壊者に罰を与えない", () => {
    const altar = makeAltar(8, 5);
    const dg = makeEmptyDg({ altars: [altar] });
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const ml = [];
    applyWandEffect("swap", "altar", altar, 1, 0, dg, p, ml, noop);
    expect(dg.altars).toHaveLength(1);
    expect(p.hp).toBe(100);
    expect(altar.x).toBe(5);
    expect(altar.y).toBe(5);
    expect(p.sleepTurns).toBeUndefined();
  });

  it("祭壇を壊したモンスター本人に罰を返せる", () => {
    const altar = makeAltar(8, 5);
    const breaker = { name: "杖使い", hp: 100, maxHp: 100, x: 5, y: 5, atk: 3 };
    const dg = makeEmptyDg({ altars: [altar], monsters: [breaker] });
    const p = makePlayer({ x: 1, y: 1, hp: 100, maxHp: 100 });
    const ml = [];
    vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      breakAltar(altar, dg, ml, p, breaker);
    } finally {
      vi.restoreAllMocks();
    }
    expect(breaker.hp).toBe(80);
    expect(breaker.sleepTurns).toBe(6);
    expect(breaker.confusedTurns).toBe(20);
    expect(breaker.slowTurns).toBe(10);
    expect(p.hp).toBe(100);
  });

  it("祭壇の罰の鈍足はモンスターの速度も半減させる", () => {
    const altar = makeAltar(8, 5);
    const breaker = { name: "杖使い", hp: 100, maxHp: 100, x: 5, y: 5, atk: 3, speed: 2 };
    const dg = makeEmptyDg({ altars: [altar], monsters: [breaker] });
    const p = makePlayer({ x: 1, y: 1, hp: 100, maxHp: 100 });
    const ml = [];
    vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      breakAltar(altar, dg, ml, p, breaker);
    } finally {
      vi.restoreAllMocks();
    }
    expect(breaker.slowTurns).toBe(10);
    expect(breaker.speed).toBe(1);
  });

  it("祭壇の罰の鈍足はボスの元の速度を覚えてタイマーを立てる", () => {
    const altar = makeAltar(8, 5);
    const breaker = { name: "ボス", hp: 500, maxHp: 500, x: 5, y: 5, atk: 3, speed: 2, isBoss: true };
    const dg = makeEmptyDg({ altars: [altar], monsters: [breaker] });
    const p = makePlayer({ x: 1, y: 1, hp: 100, maxHp: 100 });
    const ml = [];
    vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      breakAltar(altar, dg, ml, p, breaker);
    } finally {
      vi.restoreAllMocks();
    }
    expect(breaker.speed).toBe(1);
    expect(breaker._preSlowSpeed).toBe(2);
    expect(breaker.bossSlowTurns).toBeGreaterThan(0);
  });

  it("祭壇の罰でプレイヤーのHPが0以下になった場合は状態異常を付与しない", () => {
    const altar = makeAltar(8, 5);
    const p = makePlayer({
      x: 5, y: 5, hp: 10, maxHp: 100,
      sleepTurns: 4, slowTurns: 5, confusedTurns: 3,
    });
    const dg = makeEmptyDg({ altars: [altar] });
    const ml = [];
    vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      breakAltar(altar, dg, ml, p);
    } finally {
      vi.restoreAllMocks();
    }

    expect(p.hp).toBeLessThanOrEqual(0);
    expect(p.sleepTurns).toBe(0);
    expect(p.slowTurns).toBe(0);
    expect(p.confusedTurns).toBe(0);
  });
});

describe("triggerWandBreakEffect", () => {
  const noop = () => {};

  it("残回数0で命中対象なしでは発動しない", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    const wand = { type: "wand", effect: "sleep", charges: 0 };
    const res = triggerWandBreakEffect(wand, 5, 5, dg, p, ml, noop);
    expect(res.triggered).toBe(false);
    expect(ml.length).toBe(0);
  });

  it("残回数0で命中対象ありなら本人に1回だけ効果", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 3, y: 3 });
    const mon = { name: "スライム", hp: 20, maxHp: 20, x: 6, y: 5, atk: 3 };
    const bystander = { name: "ゴブリン", hp: 20, maxHp: 20, x: 5, y: 5, atk: 3 };
    dg.monsters.push(mon, bystander);
    const ml = [];
    const wand = { type: "wand", effect: "sleep", charges: 0 };
    const res = triggerWandBreakEffect(wand, 6, 5, dg, p, ml, noop, {
      singleTargetKind: "monster", singleTarget: mon, effectDx: 1, effectDy: 0,
    });
    expect(res.triggered).toBe(true);
    expect(res.zeroChargeSingle).toBe(true);
    expect(mon.sleepTurns).toBe(6);
    expect(bystander.sleepTurns).toBeUndefined();
  });

  it("指定座標を中心に周囲へ効果が出る", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 3, y: 3 });
    const mon = { name: "スライム", hp: 20, maxHp: 20, x: 6, y: 5, atk: 3 };
    dg.monsters.push(mon);
    const ml = [];
    const wand = { type: "wand", effect: "sleep", charges: 2 };
    triggerWandBreakEffect(wand, 6, 5, dg, p, ml, noop);
    expect(mon.sleepTurns).toBe(6);
    expect(ml.some(m => m.includes("眠"))).toBe(true);
  });

  it("物知りの杖を壊すと周囲のアイテムと大箱も識別する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, inventory: [] });
    const potion = { id: "sage-potion", name: "回復薬", type: "potion", effect: "heal", x: 6, y: 5 };
    const bigbox = { id: "sage-box", kind: "identify", name: "鑑定の大箱", capacity: 3, contents: [], x: 4, y: 5, revealed: false };
    dg.items.push(potion);
    dg.bigboxes.push(bigbox);
    const ident = new Set();
    const state = { identifiedBigboxes: new Set() };
    const ml = [];
    triggerWandBreakEffect({ type: "wand", effect: "sage", charges: 2 }, 5, 5, dg, p, ml, noop, {
      identSet: ident,
      identState: state,
      trackItemFn: () => {},
      trackBigboxFn: () => {},
      nameFn: (item) => ident.has(`p:${item.effect}`) ? item.name : "青い薬",
      bigboxNameFn: (box) => box.revealed ? box.name : "謎の大箱",
    });
    expect(ident.has("p:heal")).toBe(true);
    expect(potion.fullIdent).toBe(true);
    expect(bigbox.revealed).toBe(true);
    expect(state.identifiedBigboxes.has("identify")).toBe(true);
    expect(ml.some((message) => message.includes("識別された"))).toBe(true);
    expect(ml.some((message) => message.includes("正体が明らか"))).toBe(true);
  });

  it("中心が隣のモンスターでもプレイヤーが周囲8マスなら巻き込まれる", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5 });
    const mon = { name: "ゴブリン", hp: 20, maxHp: 20, x: 6, y: 5, atk: 3, speed: 1 };
    dg.monsters.push(mon);
    const ml = [];
    const wand = { type: "wand", effect: "slow", charges: 2 };
    triggerWandBreakEffect(wand, 6, 5, dg, p, ml, noop);
    expect(p.slowTurns).toBe(10);
    expect(mon.speed).toBeLessThan(1);
  });

  it("氷の杖を壊すと水を凍らせつつ周囲の敵に氷ダメージ", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 3, y: 3 });
    dg.map[5][7] = T.WATER;
    const mon = { name: "スライム", hp: 50, maxHp: 50, x: 6, y: 5, atk: 3 };
    dg.monsters.push(mon);
    const ml = [];
    const wand = { type: "wand", effect: "ice_wand", charges: 2 };
    triggerWandBreakEffect(wand, 6, 5, dg, p, ml, noop);
    expect(dg.map[5][7]).toBe(T.FLOOR);
    expect(mon.hp).toBeLessThan(50);
    expect(mon.immobileTurns).toBe(5);
    expect(ml.some(m => m.includes("凍"))).toBe(true);
    expect(ml.some(m => m.includes("氷"))).toBe(true);
  });

  it("残回数に応じてceil(残/2)回発動する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    const wand = { type: "wand", effect: "leap", charges: 5 };
    triggerWandBreakEffect(wand, 5, 5, dg, p, ml, noop);
    expect(ml.filter(m => m.includes("何も起こらなかった")).length).toBe(3);
  });
});

describe("敵の属性杖", () => {
  const noop = () => {};

  it("ウィザードの炎杖で敵を倒すとウィザードのキルになり経験値は入らない", () => {
    const wizard = makeMonsterFromBase(MONS.find((m) => m.baseKind === "wizard"), 1, 3, 5);
    const target = { id: "t1", name: "標的", hp: 1, maxHp: 10, atk: 1, def: 0, exp: 20, x: 6, y: 5, kind: "beast" };
    const dg = makeEmptyDg({ monsters: [wizard, target] });
    const p = makePlayer({ x: 10, y: 5, exp: 0 });
    const ml = [];
    applyWandEffect("fire_wand", "monster", target, 1, 0, dg, p, ml, noop, null, 1, null, wizard.atk, wizard, null, false, wizard);
    expect(dg.monsters).not.toContain(target);
    expect(p.exp).toBe(0);
    expect(wizard.monLevel).toBe(2);
    expect(ml.some((msg) => msg.includes("標的はウィザードに倒された"))).toBe(true);
  });

  it("ウィザードの炎杖がプレイヤーに当たっても自分に命中とは出ない", () => {
    const wizard = makeMonsterFromBase(MONS.find((m) => m.baseKind === "wizard"), 1, 3, 5);
    const dg = makeEmptyDg({ monsters: [wizard] });
    const p = makePlayer({ x: 6, y: 5, hp: 80, maxHp: 100 });
    const ml = [];
    applyWandEffect("fire_wand", "player", p, 1, 0, dg, p, ml, noop, null, 1, null, wizard.atk, wizard, null, false, wizard);
    const text = ml.join("\n");
    expect(text).not.toContain("自分に命中");
    expect(text).toContain("炎の弾が命中");
    expect(p.deathCause).toContain("ウィザード");
  });

  it("雷杖の壁跳ね返りで自滅してもプレイヤー経験値は入らない", () => {
    const wizard = makeMonsterFromBase(MONS.find((m) => m.baseKind === "wizard"), 1, 3, 5);
    wizard.hp = 1;
    const dg = makeEmptyDg({ monsters: [wizard] });
    dg.map[5][2] = T.WALL;
    const p = makePlayer({ x: 10, y: 5, exp: 0 });
    const ml = [];
    monsterFireLightning(3, 5, dg, p, -1, 0, ml, null, null, wizard.name, null, wizard, false);
    expect(dg.monsters).not.toContain(wizard);
    expect(p.exp).toBe(0);
    expect(ml.some((msg) => msg.includes("自滅"))).toBe(true);
    expect(ml.some((msg) => msg.includes("レベルアップ"))).toBe(false);
  });

  it("プレイヤーの杖が跳ね返ったときは自分に命中と出す", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 6, y: 5, hp: 80, maxHp: 100 });
    const ml = [];
    applyWandEffect("fire_wand", "player", p, 1, 0, dg, p, ml, noop);
    expect(ml.join("\n")).toContain("炎の弾が自分に命中");
  });
});

describe("destroyFloorWand", () => {
  const noop = () => {};

  it("軟化で床の杖が壊れると周囲に壊し効果が出る", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 3, y: 3 });
    const mon = { name: "ゴブリン", hp: 20, maxHp: 20, x: 7, y: 5, atk: 3 };
    dg.monsters.push(mon);
    const wand = { id: "w1", type: "wand", effect: "sleep", charges: 2, name: "眠りの杖", x: 6, y: 5, tile: 24 };
    dg.items.push(wand);
    const ml = [];
    applyWandEffect("soften", "item", wand, 1, 0, dg, p, ml, noop);
    expect(dg.items.some(i => i.id === "w1")).toBe(false);
    expect(mon.sleepTurns).toBe(6);
    expect(ml.some(m => m.includes("崩れ落ちた"))).toBe(true);
  });
});
describe("万能の杖", () => {
  const noop = () => {};

  it("敵に当てると状態異常を全て治す", () => {
    const dg = makeEmptyDg();
    const mon = { name: "スライム", hp: 20, maxHp: 20, x: 6, y: 5, atk: 3, sleepTurns: 4, confusedTurns: 3 };
    const p = makePlayer();
    const ml = [];
    applyWandEffect("panacea", "monster", mon, 1, 0, dg, p, ml, noop);
    expect(mon.sleepTurns).toBe(0);
    expect(mon.confusedTurns).toBe(0);
    expect(ml.some(m => m.includes("状態異常が全て治った"))).toBe(true);
  });

  it("祝福は自分の状態異常を治して免疫100ターンを付与する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ sleepTurns: 2 });
    const ml = [];
    applyWandEffect("panacea", "player", p, 1, 0, dg, p, ml, noop, null, 2);
    expect(p.sleepTurns).toBe(0);
    expect(p.statusImmune).toBe(100);
    expect(ml.some(m => m.includes("万能の杖の効果"))).toBe(true);
  });

  it("呪いは自分に7種の状態異常を付与する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ atk: 10 });
    const ml = [];
    applyWandEffect("panacea", "player", p, 1, 0, dg, p, ml, noop, null, 0.5);
    expect(p.poisoned).toBe(true);
    expect(p.sleepTurns).toBe(6);
    expect(p.confusedTurns).toBe(5);
    expect(p.sealedTurns).toBe(50);
  });

  it("水の瓶に当てると万能薬に変化する", () => {
    const dg = makeEmptyDg({
      map: Array.from({ length: 30 }, () => Array(60).fill(T.FLOOR)),
      items: [], monsters: [], statues: [], traps: [],
    });
    const bottle = { name: "水", type: "potion", effect: "water", value: 10, x: 8, y: 5 };
    dg.items.push(bottle);
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    fireWandBolt(p, dg, "panacea", 1, 0, ml, noop, null, 1);
    expect(bottle.name).toBe("万能薬");
    expect(bottle.effect).toBe("panacea");
    expect(ml.some(m => m.includes("万能薬に変化した"))).toBe(true);
  });

  it.each(["fire_wand", "lightning", "godsparkwand"])("%sは床のヤバイ食料とアイスを消滅させ、腐った食料を元に戻す", (eff) => {
    const ice = { id: "ice", type: "food", name: "ソフトクリーム", iceCream: true, value: 30, x: 6, y: 5 };
    const rotten = { id: "rot", type: "food", name: "腐ったパン", rotten: true, _preDamageFood: { name: "パン", value: 30, tile: 14 }, value: 30, x: 7, y: 5 };
    const yabai = { id: "yab", type: "food", name: "ヤバイ食料", yabai: true, value: 10, x: 8, y: 5 };
    const dg = makeEmptyDg({ items: [ice, rotten, yabai] });
    const p = makePlayer();
    const ml = [];

    applyWandEffect(eff, "item", ice, 1, 0, dg, p, ml, noop);
    expect(dg.items).not.toContain(ice);

    applyWandEffect(eff, "item", rotten, 1, 0, dg, p, ml, noop);
    expect(rotten.rotten).toBeFalsy();
    expect(rotten.name).toBe("パン");

    applyWandEffect(eff, "item", yabai, 1, 0, dg, p, ml, noop);
    expect(dg.items).not.toContain(yabai);
  });

  it("杖効果がプレイヤーに命中したとき、入口でバリアを消費して無効化する", () => {
    const localDg = makeEmptyDg();
    const p = makePlayer({ hp: 100, maxHp: 100, barrier: 2 });
    const ml = [];

    applyWandEffect("fire_wand", "player", p, 1, 0, localDg, p, ml, noop);
    expect(p.barrier).toBe(1);
    expect(p.hp).toBe(100);

    applyWandEffect("slow", "player", p, 1, 0, localDg, p, ml, noop);
    expect(p.barrier).toBe(0);
    expect(p.slowTurns || 0).toBe(0);
    expect(ml.some(m => m.includes("バリアが砕けた"))).toBe(true);
  });

  it("敵の雷撃（monsterFireLightning）がプレイヤーに命中したときバリアで防ぎ、被弾時は睡眠・金縛りを解除する", () => {
    const localDg = makeEmptyDg();
    const p = makePlayer({ x: 7, y: 5, hp: 100, maxHp: 100, barrier: 1, sleepTurns: 4, paralyzeTurns: 5 });
    const ml = [];

    monsterFireLightning(5, 5, localDg, p, 1, 0, ml, noop, null, "サンダーメイジ");
    expect(p.barrier).toBe(0);
    expect(p.hp).toBe(100);
    expect(p.sleepTurns).toBe(4);

    monsterFireLightning(5, 5, localDg, p, 1, 0, ml, noop, null, "サンダーメイジ");
    expect(p.hp).toBeLessThan(100);
    expect(p.sleepTurns).toBe(0);
    expect(p.sleepInterruptedTurns).toBe(1);
    expect(p.paralyzeTurns).toBe(0);
    expect(ml.some(m => m.includes("目が覚めた"))).toBe(true);
    expect(ml.some(m => m.includes("金縛りが解けた"))).toBe(true);
  });

  it("呪われた軟化・穴掘りの壁魔法ダメージは魔法無効の敵に効かず、通常敵の仮眠・金縛りを自動解除する", () => {
    const localDg = makeEmptyDg();
    const immuneMon = { id: "im1", name: "キラープラスター", x: 6, y: 5, hp: 50, maxHp: 50, magicImmune: true };
    const sleepMon = { id: "sl1", name: "ゴブリン", x: 6, y: 5, hp: 50, maxHp: 50, dormant: true, paralyzed: true };
    localDg.monsters.push(immuneMon);
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];

    fireWandBolt(p, localDg, "soften", 1, 0, ml, noop, null, 0.5);
    expect(immuneMon.hp).toBe(50);
    expect(ml.some(m => m.includes("魔法はキラープラスターに効かない"))).toBe(true);

    localDg.monsters = [sleepMon];
    const ml2 = [];
    fireWandBolt(p, localDg, "dig", 1, 0, ml2, noop, null, 0.5);
    expect(sleepMon.hp).toBeLessThan(50);
    expect(sleepMon.dormant).toBe(false);
    expect(sleepMon.paralyzed).toBe(false);
    expect(ml2.some(m => m.includes("目を覚ました"))).toBe(true);
    expect(ml2.some(m => m.includes("金縛りが解けた"))).toBe(true);
  });

  it("大魔導士の祝福された雷の杖をプレイヤーが魔法反射したとき2倍ダメージになる", () => {
    const rand = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const archmage = makeMonsterFromBase(MONS.find(m => m.baseKind === "wizard"), 3, 5, 5);
      archmage.hp = 100;
      archmage.maxHp = 100;
      const dg = makeEmptyDg({ monsters: [archmage] });
      const p = makePlayer({ x: 7, y: 5, armor: { name: "神盾の鎧", def: 12, ability: "divine_shield", abilities: ["divine_shield", "wand_reflect"] } });
      const ml = [];

      monsterFireLightning(5, 5, dg, p, 1, 0, ml, noop, null, archmage.name, null, archmage, true);
      // rng(20, 30) with 0.5 -> 25, blessed x2 -> 50
      expect(archmage.hp).toBe(50);
      expect(p.hp).toBe(100);
      expect(ml.some(m => m.includes("50ダメージ"))).toBe(true);
    } finally {
      rand.mockRestore();
    }
  });

  it("大魔導士の祝福された雷の杖を魔法反射モンスターが反射したときも2倍ダメージになる", () => {
    const rand = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const archmage = makeMonsterFromBase(MONS.find(m => m.baseKind === "wizard"), 3, 4, 5);
      archmage.hp = 100;
      archmage.maxHp = 100;
      const mirror = { id: "m1", name: "ミラーマン", x: 6, y: 5, hp: 60, maxHp: 60, magicReflect: true };
      const dg = makeEmptyDg({ monsters: [archmage, mirror] });
      const p = makePlayer({ x: 10, y: 5 });
      const ml = [];

      monsterFireLightning(4, 5, dg, p, 1, 0, ml, noop, null, archmage.name, null, archmage, true);
      expect(archmage.hp).toBe(50);
      expect(mirror.hp).toBe(60);
      expect(ml.some(m => m.includes("50ダメージ"))).toBe(true);
    } finally {
      rand.mockRestore();
    }
  });
});

describe("場所替えの杖と祭壇・ガチャの弾き出し", () => {
  const noop = () => {};

  it("階段の上で祭壇と入れ替わると、祭壇は隣の空きマスへ弾き出される", () => {
    const altar = makeAltar(8, 5);
    const dg = makeEmptyDg({ altars: [altar] });
    dg.map[5][5] = T.SD;
    dg.stairDown = { x: 5, y: 5 };
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const ml = [];
    applyWandEffect("swap", "altar", altar, 1, 0, dg, p, ml, noop);
    expect(p.x).toBe(8);
    expect(p.y).toBe(5);
    expect(altar.x === 5 && altar.y === 5).toBe(false);
    expect(Math.max(Math.abs(altar.x - 5), Math.abs(altar.y - 5))).toBe(1);
    expect(dg.map[altar.y][altar.x]).toBe(T.FLOOR);
    expect(ml.some((m) => m.includes("弾き出された"))).toBe(true);
  });

  it("罠の上でガチャと入れ替わると、ガチャは隣の空きマスへ弾き出される", () => {
    const machine = { id: "g1", x: 8, y: 5, type: "gacha", kind: "gacha_machine", name: "ガチャマシーン", tile: 118, shopId: null, box: [] };
    const trap = { x: 5, y: 5, name: "落とし穴", tile: 40 };
    const dg = makeEmptyDg({ gachaMachines: [machine], traps: [trap] });
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const ml = [];
    applyWandEffect("swap", "gacha", machine, 1, 0, dg, p, ml, noop);
    expect(p.x).toBe(8);
    expect(p.y).toBe(5);
    expect(machine.x === 5 && machine.y === 5).toBe(false);
    expect(Math.max(Math.abs(machine.x - 5), Math.abs(machine.y - 5))).toBe(1);
  });
});
