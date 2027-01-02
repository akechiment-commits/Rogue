import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react', () => ({
  useCallback: (fn) => fn,
  useEffect: () => {},
  useRef: (value) => ({ current: value })
}));
import { useItemActions, shootEquippedProjectile, resolveStoneLandingCell } from '../useItemActions.js';
import { makeEmptyDg, makePlayer } from './helpers.js';
import { MW, MH, T } from '../utils.js';

afterEach(() => vi.restoreAllMocks());

describe('飛び道具・投擲のバリア・状態解除・反射防具検証', () => {
  it.each([false, true])('通常射撃の必中は通常回避を飛ばす（呪われたみかわし: %s）', cursedDodge => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const arrow = { id: 'arr', name: '木の矢', type: 'arrow', count: 1, atk: 5 };
    const player = makePlayer({ atk: 10, depth: 1, arrow, inventory: [arrow], sureHitTurns: cursedDodge ? 0 : 5 });
    const monster = { id: 'target', name: '敵', x: 6, y: 5, hp: 50, maxHp: 50, def: 0 };
    const dungeon = makeEmptyDg({ monsters: [monster],
      pentacles: cursedDodge ? [{ kind: 'dodge', cursed: true, x: 6, y: 5 }] : [] });
    const actions = useItemActions({
      sr: { current: { player, dungeon, ident: new Set() } }, throwMode: { mode: 'shoot_equipped' },
      endTurn: vi.fn(), lu: () => {}, setGs: () => {}, setMsgs: () => {}, setThrowMode: () => {},
      withPitfallBag: fn => fn(),
    });
    actions.execDirection(1, 0);
    expect(monster.hp).toBeLessThan(50);
    expect(dungeon.items).toEqual([]);
    expect(player.arrow).toBeNull();
  });

  it('装備矢の命中時、敵のバリアが消費されてダメージを受けない', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const arrow = { id: 'arr1', name: '木の矢', type: 'arrow', count: 10, atk: 5 };
    const player = makePlayer({ x: 2, y: 2, depth: 1, arrow, inventory: [arrow] });
    const monster = { id: 'm1', name: 'テスト敵', x: 2, y: 4, hp: 50, maxHp: 50, def: 0, barrier: 1 };
    const visible = Array.from({ length: MH }, () => Array(MW).fill(true));
    const dungeon = makeEmptyDg({ depth: 1, monsters: [monster], visible, explored: visible, rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const setThrowMode = vi.fn();
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: () => {}, setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode, throwMode: { mode: 'shoot_equipped' },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    expect(monster.barrier).toBe(0);
    expect(monster.hp).toBe(50);
  });

  it('装備石の命中時、敵の初期仮眠と金縛りが解除される', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const stone = { id: 'st1', name: '石', type: 'arrow', stone: true, count: 5, atk: 3 };
    const player = makePlayer({ x: 2, y: 2, depth: 1, arrow: stone, inventory: [stone] });
    // 石は3マス先に飛ぶので (2, 5) に敵を配置
    const monster = { id: 'm1', name: 'テスト敵', x: 2, y: 5, hp: 50, maxHp: 50, def: 0, dormant: true, paralyzeTurns: 10 };
    const visible = Array.from({ length: MH }, () => Array(MW).fill(true));
    const dungeon = makeEmptyDg({ depth: 1, monsters: [monster], visible, explored: visible, rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: () => {}, setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { mode: 'shoot_equipped' },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    expect(monster.dormant).toBe(false);
    expect(monster.paralyzeTurns).toBe(0);
    expect(monster.hp).toBeLessThan(50);
  });

  it('跳ね返された通常石がプレイヤーに当たった際、プレイヤーのバリアで防ぐ', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const stone = { id: 'st1', name: '石', type: 'arrow', stone: true, count: 5, atk: 3 };
    const player = makePlayer({ x: 2, y: 2, depth: 1, hp: 100, maxHp: 100, barrier: 1, arrow: stone, inventory: [stone] });
    // 反射敵を (2, 5) に配置
    const monster = { id: 'ref1', name: 'ミラー', x: 2, y: 5, hp: 50, maxHp: 50, subtype: 'reflector' };
    const dungeon = makeEmptyDg({ depth: 1, monsters: [monster], rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: () => {}, setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { mode: 'shoot_equipped' },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    expect(player.barrier).toBe(0);
    expect(player.hp).toBe(100);
  });

  it('跳ね返されたヤバイ食料がプレイヤーに当たった際、耐ヤバイ食料防具で防ぐ', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const food = { id: 'f1', name: 'ヤバイ草', type: 'food', yabai: true };
    const armor = { id: 'arm1', name: '耐ヤバイの盾', type: 'armor', abilities: ['yabai_proof'] };
    const player = makePlayer({ x: 2, y: 2, depth: 1, hp: 100, maxHp: 100, armor, inventory: [food, armor] });
    const monster = { id: 'ref1', name: 'ミラー', x: 2, y: 4, hp: 50, maxHp: 50, subtype: 'reflector' };
    const dungeon = makeEmptyDg({ depth: 1, monsters: [monster], rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const mlList = [];
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: (fn) => mlList.push(fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { idx: 0, mode: 'throw' },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    // 投擲物の基本ダメージは受けるが、ヤバイ食料の追加ダメージや毒・混乱・鈍足は防具で防がれる
    expect(player.poisonTurns || 0).toBe(0);
    expect(player.confusedTurns || 0).toBe(0);
    expect(player.slowTurns || 0).toBe(0);
  });
  it("アイテム投擲がキノコ敵に命中した際、反撃胞子が発動する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const rock = { id: "r1", name: "石ころ", type: "misc" };
    const player = makePlayer({ x: 2, y: 2, depth: 1, hp: 100, maxHp: 100, inventory: [rock] });
    const shroom = { id: "m1", name: "ドクツルタケ", baseKind: "mushroom", x: 2, y: 3, hp: 50, maxHp: 50, def: 0 };
    const visible = Array.from({ length: MH }, () => Array(MW).fill(true));
    const dungeon = makeEmptyDg({ depth: 1, monsters: [shroom], visible, explored: visible, rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const msgs = [];
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    expect(msgs.some(m => m.includes("胞子"))).toBe(true);
  });
  it("壺投擲命中時、敵の初期仮眠と金縛りが解除され、友好的NPCは敵対化する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const pot = { id: "p1", name: "保存の壺", type: "pot", potEffect: "preserve", capacity: 4, contents: [] };
    const player = makePlayer({ x: 2, y: 2, depth: 1, hp: 100, maxHp: 100, inventory: [pot] });
    const npc = { id: "m1", name: "店主", type: "shopkeeper", x: 2, y: 4, hp: 100, maxHp: 100, def: 0, dormant: true, paralyzeTurns: 5 };
    const visible = Array.from({ length: MH }, () => Array(MW).fill(true));
    const dungeon = makeEmptyDg({ depth: 1, monsters: [npc], visible, explored: visible, rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const msgs = [];
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    expect(npc.dormant).toBe(false);
    expect(npc.paralyzeTurns).toBe(0);
    expect(npc.state).toBe("hostile");
    expect(msgs.some(m => m.includes("金縛りが解けた"))).toBe(true);
  });
  it("跳ね返された杖をプレイヤーがバリアで防いだ際、破壊効果は発動しない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const wand = { id: "w1", name: "魔法の杖", type: "wand", effect: "lightning", charges: 5 };
    const player = makePlayer({ x: 2, y: 2, depth: 1, hp: 100, maxHp: 100, barrier: 1, inventory: [wand] });
    const reflector = { id: "ref1", name: "ミラー", x: 2, y: 4, hp: 50, maxHp: 50, subtype: "reflector" };
    const dungeon = makeEmptyDg({ depth: 1, monsters: [reflector], rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const msgs = [];
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    expect(player.barrier).toBe(0);
    expect(player.hp).toBe(100);
    // バリアで防がれたので雷の破壊ダメージ等のメッセージは出ない
    expect(msgs.some(m => m.includes("雷"))).toBe(false);
  });

  it("跳ね返された食料がプレイヤーに当たった際、満腹度が回復する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const food = { id: "f1", name: "大きなパン", type: "food", nutrition: 50 };
    const player = makePlayer({ x: 2, y: 2, depth: 1, hp: 100, maxHp: 100, hunger: 20, maxHunger: 100, inventory: [food] });
    const reflector = { id: "ref1", name: "ミラー", x: 2, y: 4, hp: 50, maxHp: 50, subtype: "reflector" };
    const dungeon = makeEmptyDg({ depth: 1, monsters: [reflector], rooms: [] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const msgs = [];
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(0, 1);
    expect(player.hunger).toBeGreaterThan(20);
    expect(msgs.some(m => m.includes("満腹度"))).toBe(true);
  });
  it("風穴で曲がって自分に当たった投擲物をバリアで防ぐ", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const rock = { id: "r1", name: "石ころ", type: "misc" };
    const player = makePlayer({ x: 2, y: 5, depth: 1, hp: 100, maxHp: 100, barrier: 1, inventory: [rock] });
    // (6, 5) に左向き風穴を置き、右 (1, 0) に投げると (4, 5) で左に曲がって (2, 5) の自分に当たる
    const dungeon = makeEmptyDg({ depth: 1, rooms: [], vents: [{ x: 6, y: 5, dx: -1, dy: 0, dir: "left" }] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const msgs = [];
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(1, 0);
    expect(player.barrier).toBe(0);
    expect(player.hp).toBe(100);
    expect(msgs.some(m => m.includes("風に煽られた"))).toBe(true);
  });
  it("風穴で曲がって自分に当たったヤバイ食料を耐ヤバイ食料防具で防ぐ", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const food = { id: "f1", name: "ヤバイ草", type: "food", yabai: true };
    const armor = { id: "arm1", name: "耐ヤバイの盾", type: "armor", abilities: ["yabai_proof"] };
    const player = makePlayer({ x: 2, y: 5, depth: 1, hp: 100, maxHp: 100, armor, inventory: [food, armor] });
    const dungeon = makeEmptyDg({ depth: 1, rooms: [], vents: [{ x: 6, y: 5, dx: -1, dy: 0, dir: "left" }] });
    const sr = { current: { player, dungeon, ident: new Set() } };
    const msgs = [];
    const actions = useItemActions({
      sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
      setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
      setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
      pushAnim: () => {}, withPitfallBag: (fn) => fn()
    });

    actions.execDirection(1, 0);
    // 基本投擲ダメージは受けるが、ヤバイ食料の追加ダメージや状態異常は防具で防がれる
    expect(player.poisonTurns || 0).toBe(0);
    expect(player.confusedTurns || 0).toBe(0);
    expect(player.slowTurns || 0).toBe(0);
    expect(msgs.some(m => m.includes("耐ヤバイ食料"))).toBe(true);
  });

  it("合成獣・ゼラチンキューブは所持品の石・魔法の石・金塊・装備爆弾矢・所持爆弾矢を飲み込む", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const makeCtx = (inv, arrow, monBaseKind = "synthmonster") => {
      const player = makePlayer({ x: 2, y: 5, depth: 1, hp: 100, maxHp: 100, inventory: inv, arrow });
      const mon = { id: "s1", name: monBaseKind === "gelcube" ? "ゼラチンキューブ" : "合成獣", baseKind: monBaseKind, x: 5, y: 5, hp: 80, maxHp: 80, atk: 10, def: 0 };
      const dungeon = makeEmptyDg({ depth: 1, rooms: [], monsters: [mon] });
      const sr = { current: { player, dungeon, ident: new Set() } };
      const msgs = [];
      const actions = useItemActions({
        sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
        setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
        setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
        pushAnim: () => {}, withPitfallBag: (fn) => fn(), bigboxAddItem: (bb, it) => bb.contents.push(it),
      });
      return { player, mon, dungeon, msgs, actions };
    };

    // 1. 所持品の石
    {
      const stone = { id: "st", name: "石", type: "arrow", stone: true, count: 2, atk: 3 };
      const { mon, msgs, actions } = makeCtx([stone], null, "gelcube");
      actions.execDirection(1, 0);
      expect(mon.hp).toBe(80);
      expect(msgs.some(m => m.includes("飲み込まれた"))).toBe(true);
    }
    // 2. 所持品の魔法の石
    {
      const mstone = { id: "ms", name: "魔法の石", type: "arrow", magicStone: true, count: 2, atk: 5 };
      const { mon, msgs, actions } = makeCtx([mstone], null, "synthmonster");
      actions.execDirection(1, 0);
      expect(mon.hp).toBe(80);
      expect(mon.synthBox.contents).toHaveLength(1);
    }
    // 3. 金塊
    {
      const gold = { id: "gn", name: "金塊", type: "gold_nugget", value: 100 };
      const { mon, msgs, actions } = makeCtx([gold], null, "gelcube");
      actions.execDirection(1, 0);
      expect(mon.hp).toBe(80);
      expect(msgs.some(m => m.includes("飲み込まれた"))).toBe(true);
    }
    // 4. 所持品の爆弾矢（爆発しない）
    {
      const barrow = { id: "ba", name: "爆弾矢", type: "arrow", bombArrow: true, count: 2, atk: 6 };
      const { mon, msgs, actions } = makeCtx([barrow], null, "synthmonster");
      actions.execDirection(1, 0);
      expect(mon.hp).toBe(80);
      expect(mon.synthBox.contents).toHaveLength(1);
      expect(msgs.some(m => m.includes("爆発"))).toBe(false);
    }
    // 5. 装備中の爆弾矢（爆発しない）
    {
      const barrow = { id: "eba", name: "爆弾矢", type: "arrow", bombArrow: true, count: 2, atk: 6 };
      const { player, mon, dungeon, msgs } = makeCtx([barrow], barrow, "synthmonster");
      shootEquippedProjectile(player, dungeon, 1, 0, msgs, {
        lu: () => {},
        bigboxAddItem: (bb, it) => bb.contents.push(it),
        nameFn: (it) => it.name,
        withPitfallBag: (fn) => fn(),
      });
      expect(mon.hp).toBe(80);
      expect(mon.synthBox.contents).toHaveLength(1);
      expect(msgs.some(m => m.includes("爆発"))).toBe(false);
    }
  });

  it("ワッカの指輪投擲が反射された際も壺・杖・食料・毒矢の効果が保持され、バリアで防げる", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const runWakka = (item, playerExtra = {}) => {
      const player = makePlayer({
        x: 2, y: 2, depth: 1, hp: 100, maxHp: 100, hunger: 20, maxHunger: 100,
        rings: [{ type: "ring", effect: "wakka_ring" }],
        inventory: [item],
        ...playerExtra,
      });
      const reflector = { id: "ref1", name: "ミラー", x: 5, y: 4, hp: 50, maxHp: 50, subtype: "reflector" };
      const dungeon = makeEmptyDg({ depth: 1, monsters: [reflector], rooms: [] });
      const sr = { current: { player, dungeon, ident: new Set() } };
      const msgs = [];
      const actions = useItemActions({
        sr, endTurn: vi.fn(), dnameRef: (it) => it.name, lu: () => {},
        setGs: () => {}, setMsgs: (fn) => msgs.push(...fn([])), setShowInv: () => {}, setSelIdx: () => {}, setShowDesc: () => {},
        setThrowMode: vi.fn(), throwMode: { idx: 0, mode: "throw" },
        pushAnim: () => {}, withPitfallBag: (fn) => fn(),
      });
      actions.execDirection(1, 0);
      return { player, dungeon, msgs };
    };

    // 壺反射 -> 中身が足元に散らばる
    {
      const inner = { id: "in1", name: "パン", type: "food", value: 20 };
      const pot = { id: "pt1", name: "保存の壺", type: "pot", potEffect: "none", capacity: 2, contents: [inner] };
      const { dungeon, player } = runWakka(pot);
      expect(dungeon.items).toContain(inner);
      expect(player.hp).toBeLessThan(100);
    }
    // 杖反射 -> バリアで破壊効果も防ぐ
    {
      const wand = { id: "w1", name: "魔法の杖", type: "wand", effect: "lightning", charges: 4 };
      const { player, msgs } = runWakka(wand, { barrier: 1 });
      expect(player.barrier).toBe(0);
      expect(player.hp).toBe(100);
      expect(msgs.some(m => m.includes("雷"))).toBe(false);
    }
    // 食料反射 -> 満腹度回復 & ヤバイ食料は耐ヤバイ食料を尊重
    {
      const food = { id: "f1", name: "ヤバイパン", type: "food", value: 40, yabai: true };
      const { player } = runWakka(food, { armor: { type: "armor", abilities: ["yabai_proof"] } });
      expect(player.poisoned).toBeFalsy();
      expect(player.confusedTurns || 0).toBe(0);
    }
    // 毒矢反射 -> 毒付与
    {
      const pa = { id: "pa1", name: "毒矢", type: "arrow", poison: true, count: 1, atk: 3 };
      const { player } = runWakka(pa);
      expect(player.poisoned).toBe(true);
    }
  });

  it("W7-2: ワッカの指輪での単発射撃(bundle:false)は1個だけ消費し、足元射撃後にfloorArrowRefを床へ戻す", () => {
    const src = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    const restoreCalls = src.match(/restoreFloorArrowRemaining\(\);/g) || [];
    expect(restoreCalls.length).toBeGreaterThanOrEqual(5);
    expect(src).toContain("const _isSingleUnitThrow = throwMode.bundle === false && (it.stone || it.magicStone || it.iceChunk || it.bombArrow);");
    expect(src).toContain("_wakkaItem = makeArrowUnitFromStack(it);");
  });

  it("W7-6: 反射された爆弾矢のdetonateBombArrowにkillerMon(反射敵)が渡る", () => {
    const src = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    expect(src).toContain("detonateBombArrow(_baLx, _baLy, _arItem, dg, p, ml, lu, _arItem.atk || 6, nameFn, _baReflector);");
    expect(src).toContain("detonateBombArrow(_baLx2, _baLy2, it, dg, p, ml, lu, _baAtk2, _baNF2, _baReflector2);");
  });

  it("石・氷塊は3→2→1マスの優先順で敵対モンスターに着弾し、友好NPC・分身・物体は飛び越え、右石とshoot_ringは従来通り", () => {
    const makeEnemyAt = (id, x, y, extra = {}) => ({ id, name: id, x, y, hp: 30, maxHp: 30, def: 0, ...extra });

    // 1, 2, 3すべてに敵 -> 3マス先
    {
      const dg = makeEmptyDg({ monsters: [makeEnemyAt("e1", 6, 5), makeEnemyAt("e2", 7, 5), makeEnemyAt("e3", 8, 5)] });
      expect(resolveStoneLandingCell(dg, 5, 5, 1, 0, 3)).toEqual({ x: 8, y: 5 });
    }
    // 1, 2に敵（3は空き） -> 2マス先
    {
      const dg = makeEmptyDg({ monsters: [makeEnemyAt("e1", 6, 5), makeEnemyAt("e2", 7, 5)] });
      expect(resolveStoneLandingCell(dg, 5, 5, 1, 0, 3)).toEqual({ x: 7, y: 5 });
    }
    // 1のみ敵 -> 1マス先
    {
      const dg = makeEmptyDg({ monsters: [makeEnemyAt("e1", 6, 5)] });
      expect(resolveStoneLandingCell(dg, 5, 5, 1, 0, 3)).toEqual({ x: 6, y: 5 });
    }
    // 2に友好NPC/分身、3は空き -> 飛び越えて3マス先
    {
      const dg = makeEmptyDg({
        monsters: [
          makeEnemyAt("clone", 7, 5, { isPlayerClone: true }),
          makeEnemyAt("shop", 6, 5, { type: "shopkeeper", state: "friendly" }),
        ],
      });
      expect(resolveStoneLandingCell(dg, 5, 5, 1, 0, 3)).toEqual({ x: 8, y: 5 });
    }
    // 敵なし＋途中に壁（x=8が壁） -> 壁手前の2マス先
    {
      const dg = makeEmptyDg();
      dg.map[5][8] = T.WALL;
      expect(resolveStoneLandingCell(dg, 5, 5, 1, 0, 3)).toEqual({ x: 7, y: 5 });
    }
    // smartTarget: false（右石など）は1〜2マス先の敵を飛び越えて3マス先
    {
      const dg = makeEmptyDg({ monsters: [makeEnemyAt("e1", 6, 5), makeEnemyAt("e2", 7, 5)] });
      expect(resolveStoneLandingCell(dg, 5, 5, 1, 0, 3, { smartTarget: false })).toEqual({ x: 8, y: 5 });
    }
    // 射撃の指輪のstoneAimは氷塊でも攻撃したマス（1マス先）を狙う
    {
      vi.spyOn(Math, "random").mockReturnValue(0.5);
      const ice = { id: "ice1", name: "氷塊", type: "arrow", iceChunk: true, atk: 3, count: 2 };
      const p = makePlayer({ x: 5, y: 5, arrow: ice, inventory: [ice] });
      const e1 = makeEnemyAt("e1", 6, 5);
      const e3 = makeEnemyAt("e3", 8, 5);
      const dg = makeEmptyDg({ monsters: [e1, e3] });
      const ml = [];
      shootEquippedProjectile(p, dg, 1, 0, ml, {
        lu: vi.fn(), bigboxAddItem: vi.fn(), withPitfallBag: (fn) => fn(),
        stoneAim: { dx: 1, dy: 0, range: 1 },
      });
      expect(e1.hp).toBeLessThan(30);
      expect(e3.hp).toBe(30);
      expect(ice.count).toBe(1);
    }
  });
});
