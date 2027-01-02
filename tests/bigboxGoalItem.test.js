import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
vi.mock("react", () => ({ useCallback: fn => fn, useEffect: () => {}, useRef: initial => ({ current: initial }) }));
import { BB_TYPES, clearPitfallBag, setPitfallBag, killMonster } from "../items.js";
import { GOAL_ITEMS, purgeDuplicateGoalItems, prepareLastFloor, buildGoalBarrier, shatterGoalBarrier, genDungeon } from "../dungeon.js";
import { applyWandEffect } from "../wands.js";
import { useItemActions } from "../useItemActions.js";
import { installPlayerHpMessageHook, T, MH, MW } from "../utils.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";

const source = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
const putStart = source.indexOf("  const bigboxPutItem =");
const putEnd = source.indexOf("  const sortInventory =", putStart);
if (putStart < 0 || putEnd < 0) throw new Error("Missing bigboxPutItem handler");

it.each(BB_TYPES)("手持ちのキーアイテムを$nameへ入れようとしても手持ちに残る", ({ kind, name }) => {
  const goal = { ...GOAL_ITEMS.legend, id: "goal" };
  const box = { kind, name, x: 8, y: 5, capacity: 1, contents: [] };
  const player = makePlayer({ inventory: [goal] });
  const dungeon = makeEmptyDg({ bigboxes: [box] });
  const messages = [];
  const deps = {
    useCallback: fn => fn,
    sr: { current: { player, dungeon } },
    bigboxRef: { current: box },
    installPlayerHpMessageHook,
    setMsgs: updater => messages.push(...updater([])),
    bigboxAddItem: vi.fn(),
    endTurn: vi.fn(),
    unequipPlayerItem: vi.fn(),
  };
  const putItem = new Function(...Object.keys(deps), source.slice(putStart, putEnd) + "return bigboxPutItem;")(...Object.values(deps));
  putItem(0);

  expect(player.inventory).toEqual([goal]);
  expect(box.contents).toEqual([]);
  expect(deps.bigboxAddItem).not.toHaveBeenCalled();
  expect(deps.endTurn).not.toHaveBeenCalled();
  expect(messages).toContain("大事なものは大箱に入れられない！");
});

it.each([
  { kind: "greed", itemAhead: false, landing: { x: 7, y: 5 } },
  { kind: "nitro", itemAhead: false, landing: { x: 7, y: 5 } },
  { kind: "trash", itemAhead: true, landing: { x: 8, y: 4 } },
])("吹き飛ばされたキーアイテムは$kindの箱に入らず床に残る", ({ kind, itemAhead, landing }) => {
  const goal = { ...GOAL_ITEMS.legend, id: "goal", x: 6, y: 5 };
  const box = { kind, x: 8, y: 5, capacity: 1, contents: [] };
  const stone = { id: "stone", name: "石", type: "arrow", x: 7, y: 5 };
  const player = makePlayer({ x: 5, y: 5 });
  const items = itemAhead ? [goal, stone] : [goal];
  const dungeon = makeEmptyDg({ items, bigboxes: [box] });
  const addItem = vi.fn();
  const messages = [];

  applyWandEffect("knockback", "item", goal, 1, 0, dungeon, player, messages, vi.fn(), addItem);

  expect(addItem).not.toHaveBeenCalled();
  expect(dungeon.bigboxes).toEqual([box]);
  expect(box).toMatchObject({ capacity: 1, contents: [] });
  expect(dungeon.items.filter(item => item.type === "goal")).toEqual([goal]);
  expect(goal).toMatchObject(landing);
});

it("箱の周囲に空き床がなければ飛んできた軌道上の一番近い空き床へ落ちる", () => {
  const goal = { ...GOAL_ITEMS.legend, id: "goal", x: 6, y: 5 };
  const box = { kind: "trash", x: 12, y: 5, capacity: 1, contents: [] };
  const items = [goal, ...[10, 11].map(x => ({ id: `stone-${x}`, name: "石", type: "arrow", x, y: 5 }))];
  const player = makePlayer({ x: 5, y: 5 });
  const dungeon = makeEmptyDg({ items, bigboxes: [box] });
  for (const row of dungeon.map) row.fill(T.WALL);
  dungeon.map[5].fill(T.FLOOR, 5, 13);
  const addItem = vi.fn();

  applyWandEffect("knockback", "item", goal, 1, 0, dungeon, player, [], vi.fn(), addItem);

  expect(addItem).not.toHaveBeenCalled();
  expect(dungeon.items.filter(item => item.type === "goal")).toEqual([goal]);
  expect(goal).toMatchObject({ x: 9, y: 5 });
});

it.each([
  { effect: "explode", name: "地雷", hp: 50, falls: false },
  { effect: "pitfall", name: "落とし穴", hp: 100, falls: true },
])("箱に弾かれたキーアイテムは$nameを起動し、通常どおり消費される", ({ effect, name, hp, falls }) => {
  const goal = { ...GOAL_ITEMS.legend, id: "goal", x: 6, y: 5 };
  const box = { kind: "protect", x: 8, y: 5, capacity: 1, contents: [] };
  const trap = { id: "trap", effect, name, x: 7, y: 5, permanent: true };
  const player = makePlayer({ x: 6, y: 6 });
  const dungeon = makeEmptyDg({ items: [goal], bigboxes: [box], traps: [trap] });
  const messages = [];
  const addItem = vi.fn();
  const bag = [];
  setPitfallBag(bag);
  try {
    applyWandEffect("knockback", "item", goal, 1, 0, dungeon, player, messages, vi.fn(), addItem);
  } finally {
    clearPitfallBag();
  }

  expect(addItem).not.toHaveBeenCalled();
  expect(trap.revealed).toBe(true);
  expect(messages.filter(message => message.startsWith(`${name}が発動！`))).toHaveLength(1);
  expect(player.hp).toBe(hp);
  expect(dungeon.items).not.toContain(goal);
  expect(bag).toEqual(falls ? [{ kind: "item", entity: goal }] : []);
});

it("箱に弾かれたキーアイテムは水鉄砲を起動しても床に残る", () => {
  const goal = { ...GOAL_ITEMS.legend, id: "goal", x: 6, y: 5 };
  const box = { kind: "protect", x: 8, y: 5, capacity: 1, contents: [] };
  const trap = { id: "trap", effect: "watergun_trap", name: "水鉄砲の罠", x: 7, y: 5, permanent: true };
  const player = makePlayer({ x: 5, y: 5 });
  const dungeon = makeEmptyDg({ items: [goal], bigboxes: [box], traps: [trap] });
  const messages = [];
  const addItem = vi.fn();

  applyWandEffect("knockback", "item", goal, 1, 0, dungeon, player, messages, vi.fn(), addItem);

  expect(addItem).not.toHaveBeenCalled();
  expect(trap.revealed).toBe(true);
  expect(messages.filter(message => message === "水鉄砲の罠が発動！")).toHaveLength(1);
  expect(dungeon.items).toEqual([goal]);
});

it("箱に弾かれたキーアイテムが道具魔物化の罠を起動する", () => {
  const goal = { ...GOAL_ITEMS.legend, id: "goal", x: 6, y: 5 };
  const bread = { id: "bread", name: "パン", type: "food", x: 10, y: 5 };
  const box = { kind: "protect", x: 8, y: 5, capacity: 1, contents: [] };
  const trap = { id: "trap", effect: "item_monster_trap", name: "道具魔物化の罠", x: 7, y: 5 };
  const player = makePlayer({ x: 5, y: 5, depth: 4 });
  const dungeon = makeEmptyDg({
    items: [goal, bread], bigboxes: [box], traps: [trap],
    rooms: [{ x: 3, y: 3, w: 10, h: 8 }], dungeonType: "beginner",
  });

  applyWandEffect("knockback", "item", goal, 1, 0, dungeon, player, [], vi.fn(), vi.fn());

  expect(trap.revealed).toBe(true);
  expect(dungeon.traps).not.toContain(trap);
  expect(dungeon.monsters).toMatchObject([{ x: 10, y: 5 }]);
  expect(dungeon.items).toEqual([goal]);
  expect(goal).toMatchObject({ x: 7, y: 5 });
});

it("キーアイテムを新たに拾った際、他階層・床・水中・泉・大箱・壺・敵が持つ別個体のキーアイテムを消去する", () => {
  const kept = { ...GOAL_ITEMS.legend, id: "kept" };
  const keepBread = { id: "bread", name: "パン", type: "food" };
  const potInInv = { id: "pot-inv", type: "pot", contents: [{ ...GOAL_ITEMS.legend, id: "d-pot-inv" }, keepBread] };
  const dupFloor = { ...GOAL_ITEMS.legend, id: "d-floor" };
  const dupOtherFloor = { ...GOAL_ITEMS.legend, id: "d-other" };
  const dupWater = { ...GOAL_ITEMS.legend, id: "d-water" };
  const dupSpring = { ...GOAL_ITEMS.legend, id: "d-spring" };
  const dupBox = { ...GOAL_ITEMS.legend, id: "d-box" };
  const dupStolen = { ...GOAL_ITEMS.legend, id: "d-stolen" };
  const dupCarried = { ...GOAL_ITEMS.legend, id: "d-carried" };
  const dupHeld = { ...GOAL_ITEMS.legend, id: "d-held" };
  const dupStealth = { ...GOAL_ITEMS.legend, id: "d-stealth" };
  const dupSynth = { ...GOAL_ITEMS.legend, id: "d-synth" };
  const dupSnap = { ...GOAL_ITEMS.legend, id: "d-snap" };
  const dupFallen = { ...GOAL_ITEMS.legend, id: "d-fallen" };

  const stalker = { id: "st", stolenGoalItem: dupStolen, _hasStolenBook: true };
  const otherMon = {
    id: "om",
    carriedItem: dupCarried,
    _stealthrowerHeldItem: dupStealth,
    heldItems: [dupHeld, keepBread],
    synthBox: { contents: [dupSynth, keepBread] },
  };
  const state = {
    player: makePlayer({ inventory: [kept, potInInv] }),
    dungeon: makeEmptyDg({
      items: [dupFloor, keepBread],
      waterItems: [{ x: 1, y: 1, item: dupWater }, { x: 2, y: 1, item: keepBread }],
      springs: [{ contents: [dupSpring, keepBread] }],
      bigboxes: [{ contents: [dupBox, keepBread] }],
      monsters: [stalker, otherMon],
      fallenEntities: [{ kind: "item", entity: dupFallen }, { kind: "item", entity: keepBread }],
    }),
    floors: {
      49: makeEmptyDg({ items: [dupOtherFloor, keepBread] }),
    },
    _flockStalkerSnapshot: { hp: 50, stolenGoalItem: dupSnap, _hasStolenBook: true },
  };

  const removed = purgeDuplicateGoalItems(state, kept);
  expect(removed).toBe(13);
  expect(state.player.inventory).toContain(kept);
  expect(potInInv.contents).toEqual([keepBread]);
  expect(state.dungeon.items).toEqual([keepBread]);
  expect(state.floors[49].items).toEqual([keepBread]);
  expect(state.dungeon.waterItems).toEqual([{ x: 2, y: 1, item: keepBread }]);
  expect(state.dungeon.springs[0].contents).toEqual([keepBread]);
  expect(state.dungeon.bigboxes[0].contents).toEqual([keepBread]);
  expect(stalker.stolenGoalItem).toBeUndefined();
  expect(stalker._hasStolenBook).toBeUndefined();
  expect(otherMon.carriedItem).toBeUndefined();
  expect(otherMon._stealthrowerHeldItem).toBeUndefined();
  expect(otherMon.heldItems).toEqual([keepBread]);
  expect(otherMon.synthBox.contents).toEqual([keepBread]);
  expect(state.dungeon.fallenEntities).toEqual([{ kind: "item", entity: keepBread }]);
  expect(state._flockStalkerSnapshot.stolenGoalItem).toBeUndefined();
  expect(state._flockStalkerSnapshot._hasStolenBook).toBeUndefined();
});

it("prepareLastFloorはキーアイテム周囲2マスを壊せる壁で囲い、既存の地形・上り階段・柱を守りながら敵や物を退避する", () => {
  const gx = 15, gy = 10;
  const map = Array.from({ length: MH }, (_, y) =>
    Array.from({ length: MW }, (_, x) => (x === 0 || x === MW - 1 || y === 0 || y === MH - 1 ? T.WALL : T.FLOOR))
  );
  map[gy - 1][gx - 1] = T.WALL;
  map[gy][gx + 2] = T.WATER;
  map[gy - 2][gx] = T.SU;
  map[gy + 1][gx] = T.BWALL; // 既存の壊せる壁（柱）は結界に含めない
  map[gy][gx] = T.SD;

  const mon = { id: "m1", name: "スライム", x: gx + 1, y: gy, hp: 10, maxHp: 10, bodySize: 1 };
  const sword = { id: "s1", name: "短剣", type: "weapon", x: gx - 1, y: gy };
  const trap = { id: "t1", name: "地雷", effect: "land_mine", x: gx, y: gy - 1 };
  const spring = { id: "sp1", x: gx - 2, y: gy + 2, contents: [] };
  const box = { id: "bb1", kind: "preserve", x: gx + 2, y: gy - 2, contents: [] };
  const altar = { id: "a1", x: gx + 1, y: gy + 1 };
  const dg = makeEmptyDg({
    map,
    rooms: [{ x: 10, y: 5, w: 20, h: 15, cx: gx, cy: gy }],
    stairUp: { x: gx, y: gy - 2 },
    stairDown: { x: gx, y: gy },
    monsters: [mon],
    items: [sword],
    traps: [trap],
    springs: [spring],
    bigboxes: [box],
    altars: [altar],
  });

  prepareLastFloor(dg, "beginner");

  expect(dg.map[gy][gx]).toBe(T.FLOOR);
  expect(dg.map[gy - 1][gx - 1]).toBe(T.WALL);
  expect(dg.map[gy][gx + 2]).toBe(T.WATER);
  expect(dg.map[gy - 2][gx]).toBe(T.SU);
  expect(dg.map[gy + 1][gx + 1]).toBe(T.FLOOR); // 祭壇マスは壁にしない

  const barrierSet = new Set(dg.goalBarrierCells.map(c => `${c.x},${c.y}`));
  expect(barrierSet.has(`${gx},${gy + 1}`)).toBe(false); // 既存の柱は登録しない
  expect(dg.goalBarrierCells.length).toBe(24 - 5); // 24マス - (WALL, WATER, SU, 既存BWALL, 祭壇)
  for (const { x, y } of dg.goalBarrierCells) {
    expect(Math.max(Math.abs(x - gx), Math.abs(y - gy))).toBeGreaterThanOrEqual(1);
    expect(Math.max(Math.abs(x - gx), Math.abs(y - gy))).toBeLessThanOrEqual(2);
    expect(dg.map[y][x]).toBe(T.BWALL);
  }
  for (const ent of [mon, sword, trap, spring, box]) {
    expect(Math.max(Math.abs(ent.x - gx), Math.abs(ent.y - gy))).toBeGreaterThan(2);
  }
});

it("チュートリアルのprepareLastFloorはキーアイテム周囲に壊せる壁を作らない", () => {
  const dg = makeEmptyDg({
    stairUp: { x: 2, y: 2 },
    stairDown: { x: 10, y: 10 },
  });
  prepareLastFloor(dg, "tutorial");
  expect(dg.goalBarrierCells || []).toEqual([]);
  expect(dg.map[10][11]).toBe(T.FLOOR);
});

it("shatterGoalBarrierは残った結界の壊せる壁だけを崩して壁埋まり道具を露出し、無関係な柱は残す", () => {
  const gx = 10, gy = 10;
  const dg = makeEmptyDg({ stairUp: { x: 2, y: 2 }, stairDown: { x: gx, y: gy } });
  dg.map[gy][gx + 3] = T.BWALL; // 無関係な壊せる壁
  prepareLastFloor(dg, "beginner");
  // 一部を先に壊しておく
  dg.map[gy][gx + 1] = T.FLOOR;
  const embedded = { id: "emb", name: "薬草", type: "potion", x: gx - 1, y: gy, wallEmbedded: true };
  dg.items.push(embedded);

  const msgs = [];
  const broken = shatterGoalBarrier({ dungeon: dg, player: makePlayer() }, msgs);
  expect(broken).toBe(23);
  expect(dg.goalBarrierCells).toEqual([]);
  expect(msgs).toEqual(["キーアイテムの周りの壊せる壁が全て崩れ去った！"]);
  expect(dg.map[gy][gx + 3]).toBe(T.BWALL);
  expect(embedded.wallEmbedded).toBeUndefined();
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      expect(dg.map[gy + dy][gx + dx]).toBe(T.FLOOR);
    }
  }
  // 再呼び出しや既に全崩壊ならメッセージなし
  const msgs2 = [];
  expect(shatterGoalBarrier({ dungeon: dg, player: makePlayer() }, msgs2)).toBe(0);
  expect(msgs2).toEqual([]);
});

it("実際のボス最深層生成でもボスや上り階段を埋めずに結界を配置・全崩壊できる", () => {
  for (let trial = 0; trial < 12; trial++) {
    const dg = genDungeon(9, "beginner");
    prepareLastFloor(dg, "beginner");
    const boss = dg.monsters.find(m => m.isBoss);
    expect(dg.map[dg.stairUp.y][dg.stairUp.x]).toBe(T.SU);
    expect(dg.map[dg.lastFloorGoalPos.y][dg.lastFloorGoalPos.x]).toBe(T.FLOOR);
    if (boss) {
      expect(dg.map[boss.y][boss.x]).not.toBe(T.BWALL);
      expect(dg.map[boss.y][boss.x]).not.toBe(T.WALL);
    }
    const expectedCount = dg.goalBarrierCells.length;
    expect(expectedCount).toBeGreaterThan(0);
    const broken = shatterGoalBarrier({ dungeon: dg, player: makePlayer() });
    expect(broken).toBe(expectedCount);
    expect(dg.goalBarrierCells).toEqual([]);
  }
});

it("doSwapItemとGame.jsxの各拾得経路で結界が崩れる（再配置時は結界を再構築）", () => {
  const gx = 10, gy = 10;
  const dg = makeEmptyDg({ stairUp: { x: 2, y: 2 }, stairDown: { x: gx, y: gy } });
  prepareLastFloor(dg, "beginner");
  const goal = dg.items.find(i => i.type === "goal");
  const bread = { id: "b1", name: "パン", type: "food" };
  const player = makePlayer({ x: gx, y: gy, inventory: [bread], maxInventory: 5 });
  const sr = { current: { player, dungeon: dg, ident: new Set() } };
  const msgs = [];
  useItemActions({
    sr,
    endTurn: vi.fn(),
    dnameRef: it => it.name,
    lu: () => {},
    setGs: vi.fn(),
    setMsgs: updater => msgs.push(...(typeof updater === "function" ? updater([]) : updater)),
    setShowInv: vi.fn(),
    setSelIdx: vi.fn(),
    setShowDesc: vi.fn(),
    withPitfallBag: fn => fn(),
  }).doSwapItem(0);

  expect(player.inventory).toContain(goal);
  expect(dg.goalBarrierCells).toEqual([]);
  expect(msgs).toContain("キーアイテムの周りの壊せる壁が全て崩れ去った！");

  expect(source).toContain("shatterGoalBarrier(sr.current, ml);");
  expect(source).toContain("shatterGoalBarrier(s, ml);");
  expect(source).toContain("if (!d.isBossFloor || _hasLiveBoss) {");
  expect(source).toContain("buildGoalBarrier(d, _goalPos, { avoidPos: d.stairUp });");
});

it("フロアボスを倒すと結界の壊せる壁が全て崩れ、雑魚や遺物の番人・復活・複数ボスの1体目では崩れない", () => {
  const gx = 10, gy = 10;
  const setup = () => {
    const dg = makeEmptyDg({ stairUp: { x: 2, y: 2 }, stairDown: { x: gx, y: gy } });
    prepareLastFloor(dg, "beginner");
    return dg;
  };

  // 通常敵を倒しても崩れない
  const dgNormal = setup();
  const slime = { id: "s1", name: "スライム", hp: 0, maxHp: 10, exp: 5, x: 5, y: 5, isBoss: false };
  dgNormal.monsters.push(slime);
  const mlNormal = [];
  killMonster(slime, dgNormal, makePlayer(), mlNormal, () => {});
  expect(dgNormal.goalBarrierCells.length).toBe(24);
  expect(mlNormal).not.toContain("キーアイテムの周りの壊せる壁が全て崩れ去った！");

  // 遺物の番人を倒しても崩れない
  const dgGuardian = setup();
  const guardian = { id: "g1", name: "遺物の番人", hp: 0, maxHp: 100, exp: 100, x: 5, y: 5, isBoss: true, relicGuardian: true };
  dgGuardian.monsters.push(guardian);
  const mlGuardian = [];
  killMonster(guardian, dgGuardian, makePlayer(), mlGuardian, () => {});
  expect(dgGuardian.goalBarrierCells.length).toBe(24);
  expect(mlGuardian).not.toContain("キーアイテムの周りの壊せる壁が全て崩れ去った！");

  // 復活の魔方陣で蘇生した場合は崩れない
  const dgRevive = setup();
  const revBoss = { id: "rb1", name: "復活ボス", hp: 0, maxHp: 100, exp: 100, x: 5, y: 5, isBoss: true };
  dgRevive.monsters.push(revBoss);
  dgRevive.pentacles = [{ x: 5, y: 5, kind: "revival", cursed: false }];
  const mlRevive = [];
  killMonster(revBoss, dgRevive, makePlayer(), mlRevive, () => {});
  expect(revBoss.hp).toBe(100);
  expect(dgRevive.goalBarrierCells.length).toBe(24);
  expect(mlRevive).not.toContain("キーアイテムの周りの壊せる壁が全て崩れ去った！");

  // 複数ボスがいる場合は1体目では崩れず、最後の1体を倒した時に崩れる
  const dgDual = setup();
  const boss1 = { id: "b1", name: "オメガ", hp: 0, maxHp: 100, exp: 100, x: 5, y: 5, isBoss: true };
  const boss2 = { id: "b2", name: "神竜", hp: 100, maxHp: 100, exp: 100, x: 6, y: 5, isBoss: true };
  dgDual.monsters.push(boss1, boss2);
  const mlDual = [];
  killMonster(boss1, dgDual, makePlayer(), mlDual, () => {});
  expect(dgDual.goalBarrierCells.length).toBe(24);
  expect(mlDual).not.toContain("キーアイテムの周りの壊せる壁が全て崩れ去った！");

  killMonster(boss2, dgDual, makePlayer(), mlDual, () => {});
  expect(dgDual.goalBarrierCells).toEqual([]);
  expect(mlDual).toContain("キーアイテムの周りの壊せる壁が全て崩れ去った！");
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      expect(dgDual.map[gy + dy][gx + dx]).toBe(T.FLOOR);
    }
  }
});
