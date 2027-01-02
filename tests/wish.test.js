import { describe, it, expect, beforeEach } from "vitest";
import {
  resolveWishText,
  canWishItem,
  grantWish,
  makeWishedItem,
  rollWishChance,
  WISH_PRESETS,
  getDiscoveredWishCatalog,
  templateFromDiscovery,
  _resetWishCatalogCache,
  getWishItemCatalog,
} from "../wish.js";
import { WANDS, POTS, isNoChargeBoostWand } from "../items.js";
import { getIdentKey } from "../items.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { MW, MH, T, applyReverseStatus } from "../utils.js";

describe("wish core", () => {
  beforeEach(() => {
    _resetWishCatalogCache();
  });

  it("カタログに回復薬・雷の杖・大箱が含まれ、ゴッドスパークは除外される", () => {
    const cat = getWishItemCatalog();
    expect(cat.some((t) => t.name === "回復薬")).toBe(true);
    expect(cat.some((t) => t.name === "雷の杖")).toBe(true);
    expect(cat.some((t) => t.name === "ゴッドスパークの杖")).toBe(false);
    expect(cat.some((t) => t.name === "合成の大箱" && t.type === "bigbox")).toBe(true);
    expect(cat.some((t) => t.name === "全能キラー")).toBe(false);
  });

  it("canWishItem が最上位を拒否し通常杖は許可", () => {
    expect(canWishItem({ name: "全能キラー", type: "weapon" }).ok).toBe(false);
    expect(canWishItem({ name: "ゴッドスパークの杖", type: "wand" }).ok).toBe(false);
    expect(canWishItem({ name: "雷の杖", type: "wand" }).ok).toBe(true);
    expect(canWishItem({ name: "回復薬", type: "potion", effect: "heal" }).ok).toBe(true);
  });

  it("resolveWishText が完全一致する", () => {
    const r = resolveWishText("回復薬");
    expect(r.status).toBe("exact");
    expect(r.matches[0].name).toBe("回復薬");
  });

  it("resolveWishText が拒否アイテムを forbidden にする", () => {
    const r = resolveWishText("全能キラー");
    expect(r.status).toBe("forbidden");
  });

  it("resolveWishText がお金を gold_wish にする", () => {
    const r = resolveWishText("お金");
    expect(r.status).toBe("exact");
    expect(r.matches[0].type).toBe("gold_wish");
  });

  it("resolveWishText が大箱名を解決する", () => {
    const r = resolveWishText("合成の大箱");
    expect(r.status).toBe("exact");
    expect(r.matches[0].type).toBe("bigbox");
  });

  it("grantWish お金が 1万〜2万 入る", () => {
    const p = makePlayer({ gold: 0 });
    const dg = makeEmptyDg();
    const ml = [];
    const res = grantWish(
      { kind: "item", template: { name: "お金", type: "gold_wish" } },
      { player: p, dungeon: dg, ml },
    );
    expect(res.ok).toBe(true);
    expect(p.gold).toBeGreaterThanOrEqual(10000);
    expect(p.gold).toBeLessThanOrEqual(20000);
  });

  it("grantWish 大箱が足元に出る", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg({ bigboxes: [] });
    const ml = [];
    const res = grantWish(
      { kind: "item", template: { name: "合成の大箱", type: "bigbox", kind: "synthesis" } },
      { player: p, dungeon: dg, ml },
    );
    expect(res.ok).toBe(true);
    expect(dg.bigboxes).toHaveLength(1);
    expect(dg.bigboxes[0].kind).toBe("synthesis");
    expect(dg.bigboxes[0].x).toBe(5);
    expect(dg.bigboxes[0].y).toBe(5);
  });

  it("resolveWishText が部分一致で multi になり得る", () => {
    const r = resolveWishText("薬");
    expect(["multi", "single", "exact"].includes(r.status)).toBe(true);
    if (r.status === "multi") expect(r.matches.length).toBeGreaterThan(1);
  });

  it("grantWish full_restore がHPと満腹を回復する", () => {
    const p = makePlayer({ hp: 5, maxHp: 30, mp: 0, maxMp: 10, hunger: 10, maxHunger: 100 });
    p.poisoned = true;
    p.confusedTurns = 5;
    const dg = makeEmptyDg();
    const ml = [];
    const res = grantWish({ kind: "preset", id: "full_restore" }, { player: p, dungeon: dg, ml });
    expect(res.ok).toBe(true);
    expect(p.hp).toBe(30);
    expect(p.mp).toBe(10);
    expect(p.hunger).toBe(100);
    expect(p.poisoned).toBe(false);
    expect(p.confusedTurns).toBe(0);
  });

  it("grantWish level_up が3レベル上がる", () => {
    const p = makePlayer({ level: 1, nextExp: 20, maxHp: 30, hp: 30, atk: 5, def: 1, maxMp: 5 });
    const dg = makeEmptyDg();
    const ml = [];
    const res = grantWish({ kind: "preset", id: "level_up" }, { player: p, dungeon: dg, ml });
    expect(res.ok).toBe(true);
    expect(p.level).toBe(4);
  });

  it("grantWish wipe_enemies が通常撃破扱い（経験値）で全敵を倒す", () => {
    const p = makePlayer({ exp: 0, level: 1, nextExp: 99999 });
    const dg = makeEmptyDg({
      monsters: [
        { id: 1, name: "A", hp: 10, maxHp: 10, x: 1, y: 1, exp: 15 },
        { id: 2, name: "B", hp: 10, maxHp: 10, x: 2, y: 2, exp: 25 },
      ],
      items: [],
      traps: [],
      pentacles: [],
    });
    const ml = [];
    const res = grantWish(
      { kind: "preset", id: "wipe_enemies" },
      { player: p, dungeon: dg, ml, luFn: () => {} },
    );
    expect(res.ok).toBe(true);
    expect(dg.monsters).toHaveLength(0);
    expect(p.exp).toBe(40);
    expect(ml.some((m) => m.includes("2体"))).toBe(true);
    expect(ml.some((m) => m.includes("を倒した"))).toBe(true);
  });

  it("grantWish wipe_enemies は復活の魔方陣でも敵を蘇らせない", () => {
    const p = makePlayer({ exp: 0, level: 1, nextExp: 99999 });
    const dg = makeEmptyDg({
      monsters: [
        { id: 1, name: "復活テスト", hp: 10, maxHp: 10, x: 3, y: 3, exp: 10 },
      ],
      items: [],
      traps: [],
      rooms: [{ x: 0, y: 0, w: 10, h: 10 }],
      pentacles: [{ kind: "revival", x: 3, y: 3, cursed: false }],
    });
    const ml = [];
    grantWish(
      { kind: "preset", id: "wipe_enemies" },
      { player: p, dungeon: dg, ml, luFn: () => {} },
    );
    expect(dg.monsters).toHaveLength(0);
    expect(p.exp).toBe(10);
    expect(ml.some((m) => m.includes("復活の魔方陣"))).toBe(false);
  });

  it("grantWish item がインベントリに入る", () => {
    const p = makePlayer();
    const dg = makeEmptyDg();
    const ml = [];
    const tmpl = getWishItemCatalog().find((t) => t.name === "回復薬");
    const res = grantWish({ kind: "item", template: tmpl }, { player: p, dungeon: dg, ml });
    expect(res.ok).toBe(true);
    expect(p.inventory.some((i) => i.name === "回復薬")).toBe(true);
  });

  it("grantWish map_reveal が探索済みにする", () => {
    const p = makePlayer();
    const dg = makeEmptyDg();
    dg.explored = Array.from({ length: MH }, () => Array(MW).fill(false));
    dg.traps = [{ x: 1, y: 1, revealed: false }];
    const ml = [];
    grantWish({ kind: "preset", id: "map_reveal" }, { player: p, dungeon: dg, ml });
    expect(dg.explored[0][0]).toBe(true);
    expect(dg.traps[0].revealed).toBe(true);
  });

  it("makeWishedItem の杖・ペンは生成時ロールで回数が決まる", () => {
    const wandTmpl = { name: "テレポートの杖", type: "wand", effect: "warp", charges: 6, rarity: "C" };
    const penTmpl = { name: "テレポートのペン", type: "pen", effect: "teleport_trap", charges: 2, rarity: "C" };
    for (let i = 0; i < 30; i++) {
      const wand = makeWishedItem(wandTmpl);
      expect(wand.charges).toBeGreaterThanOrEqual(5);
      expect(wand.charges).toBeLessThanOrEqual(7);
      expect(wand._origCharges).toBe(wand.charges);
      const pen = makeWishedItem(penTmpl);
      expect(pen.charges).toBeGreaterThanOrEqual(2);
      expect(pen.charges).toBeLessThanOrEqual(3);
    }
  });

  it("makeWishedItem が祝福を付けられる", () => {
    const tmpl = getWishItemCatalog().find((t) => t.name === "回復薬");
    const it = makeWishedItem(tmpl, { blessed: true });
    expect(it.blessed).toBe(true);
    expect(it.id).toBeTruthy();
  });

  it("祝福された願いの壺は祝呪フラグではなく容量が増える", () => {
    const tmpl = POTS.find((t) => t.potEffect === "sesame");
    const it = makeWishedItem(tmpl, { blessed: true });
    expect(it.capacity).toBe(tmpl.capacity + 1);
    expect(it.blessed).toBeUndefined();
    expect(it.cursed).toBeUndefined();
  });

  it("rollWishChance が種類ごとの確率に従う", () => {
    // drink: 0.1%
    expect(rollWishChance("drink", () => 0)).toBe(true);
    expect(rollWishChance("drink", () => 0.0009)).toBe(true);
    expect(rollWishChance("drink", () => 0.001)).toBe(false);
    // soak: 0.1%（drink と同率）
    expect(rollWishChance("soak", () => 0.0009)).toBe(true);
    expect(rollWishChance("soak", () => 0.001)).toBe(false);
    // gold_coin: 1.5%
    expect(rollWishChance("gold_coin", () => 0.014)).toBe(true);
    expect(rollWishChance("gold_coin", () => 0.015)).toBe(false);
    // gold_nugget: 15%
    expect(rollWishChance("gold_nugget", () => 0.14)).toBe(true);
    expect(rollWishChance("gold_nugget", () => 0.15)).toBe(false);
  });

  it("願いの杖・壺は超低出現 weight", () => {
    const w = WANDS.find((x) => x.effect === "wish");
    const pot = POTS.find((x) => x.potEffect === "wish_pot");
    expect(w.weight).toBeLessThanOrEqual(0.05);
    expect(pot.weight).toBeLessThanOrEqual(0.05);
  });

  it("WISH_PRESETS が恩恵5種", () => {
    expect(WISH_PRESETS.map((w) => w.id)).toEqual([
      "full_restore",
      "ident_all",
      "map_reveal",
      "level_up",
      "wipe_enemies",
    ]);
    expect(WISH_PRESETS.every((w) => w.id && w.label)).toBe(true);
  });

  it("getDiscoveredWishCatalog が図鑑のみをカテゴリ分けする", () => {
    const groups = getDiscoveredWishCatalog(
      { items: { heal: { name: "回復薬", type: "potion", tile: 1 } } },
      { items: { fire_wand: { name: "炎の杖", type: "wand", tile: 24 } } },
      { ident: new Set(["w:fire_wand"]) },
    );
    const pot = groups.find((g) => g.key === "potion");
    const wand = groups.find((g) => g.key === "wand");
    expect(pot?.items.some((t) => t.name === "回復薬")).toBe(true);
    expect(wand?.items.some((t) => t.name === "炎の杖")).toBe(true);
    expect(groups.some((g) => g.items.some((t) => t.name === "全能キラー"))).toBe(false);
  });

  it("未識別のラン発見は願いカタログに出ず、識別後に出現する", () => {
    const run = { items: { heal: { name: "回復薬", type: "potion", tile: 16 } } };
    const before = getDiscoveredWishCatalog({}, run, { ident: new Set() });
    expect(before.some((g) => g.items.some((t) => t.name === "回復薬"))).toBe(false);
    const after = getDiscoveredWishCatalog({}, run, { ident: new Set(["p:heal"]) });
    expect(after.some((g) => g.items.some((t) => t.name === "回復薬"))).toBe(true);
  });

  it("templateFromDiscovery がブラックリストを弾く", () => {
    expect(templateFromDiscovery({ name: "願いの杖", type: "wand" })).toBeNull();
    expect(templateFromDiscovery({ name: "回復薬", type: "potion" })?.name).toBe("回復薬");
  });

  it("願いの杖は charges1 かつ noChargeBoost", () => {
    const w = WANDS.find((x) => x.effect === "wish");
    expect(w).toBeTruthy();
    expect(w.charges).toBe(1);
    expect(w.noChargeBoost).toBe(true);
    expect(isNoChargeBoostWand(w)).toBe(true);
  });

  it("願いの壺が定義されている", () => {
    const pot = POTS.find((x) => x.potEffect === "wish_pot");
    expect(pot).toBeTruthy();
    expect(pot.name).toBe("願いの壺");
  });

  it("願いの杖・壺は願いテキストで拒否される", () => {
    expect(resolveWishText("願いの杖").status).toBe("forbidden");
    expect(resolveWishText("願いの壺").status).toBe("forbidden");
  });

  it("実在アイテム名「祝福の杖」「祝福の壺」は名前で願える", () => {
    const wand = resolveWishText("祝福の杖");
    expect(wand.status).toBe("exact");
    expect(wand.matches).toHaveLength(1);
    expect(wand.matches[0].name).toBe("祝福の杖");
    expect(wand.matches[0]._wishBlessed).toBe(false);
    const pot = resolveWishText("祝福の壺");
    expect(pot.status).toBe("exact");
    expect(pot.matches).toHaveLength(1);
    expect(pot.matches[0].name).toBe("祝福の壺");
    expect(pot.matches[0]._wishBlessed).toBe(false);
  });

  it("祝福プレフィックス自体は従来どおり働く", () => {
    const res = resolveWishText("祝福の回復薬");
    expect(res.status).toBe("exact");
    expect(res.matches[0].name).toBe("回復薬");
    expect(res.matches[0]._wishBlessed).toBe(true);
  });

  it("grantWish wipe_enemies は敵対していない店主・分身・友好を倒さない", () => {
    const p = makePlayer({ exp: 0, level: 1, nextExp: 99999 });
    const dg = makeEmptyDg({
      monsters: [
        { id: 1, name: "通常敵", hp: 10, maxHp: 10, x: 1, y: 1, exp: 15 },
        { id: 2, name: "店主", type: "shopkeeper", state: "friendly", hp: 10, maxHp: 10, x: 2, y: 2, exp: 999 },
        { id: 3, name: "分身", isPlayerClone: true, hp: 10, maxHp: 10, x: 3, y: 3, exp: 999 },
        { id: 4, name: "敵対店主", type: "shopkeeper", state: "hostile", hp: 10, maxHp: 10, x: 4, y: 4, exp: 30 },
      ],
      items: [],
      traps: [],
      pentacles: [],
    });
    const ml = [];
    const res = grantWish(
      { kind: "preset", id: "wipe_enemies" },
      { player: p, dungeon: dg, ml, luFn: () => {} },
    );
    expect(res.ok).toBe(true);
    const survivors = dg.monsters.map((m) => m.name).sort();
    expect(survivors).toEqual(["分身", "店主"]);
    expect(p.exp).toBe(45);
  });

  it("grantWish full_restore は逆転状態中でも反転死せず、石化・凍結・転倒なども解除する", () => {
    const p = makePlayer({ hp: 10, maxHp: 50, mp: 0, maxMp: 10, hunger: 5, maxHunger: 100 });
    applyReverseStatus(p, 10);
    p.frozenTurns = 4;
    p.petrifiedTurns = 3;
    p.knockdownTurns = 2;
    p.drunkTurns = 5;
    p.dopingAftereffectTurns = 10;
    const dg = makeEmptyDg();
    const ml = [];
    const res = grantWish({ kind: "preset", id: "full_restore" }, { player: p, dungeon: dg, ml });
    expect(res.ok).toBe(true);
    expect(p.hp).toBe(50);
    expect(p.reverseTurns).toBe(0);
    expect(p.frozenTurns).toBe(0);
    expect(p.petrifiedTurns).toBe(0);
    expect(p.knockdownTurns).toBe(0);
    expect(p.drunkTurns).toBe(0);
    expect(p.dopingAftereffectTurns).toBe(0);
  });

  it("grantWish 大箱は水・石像・罠・モンスターを避けて近隣の空き床へ配置する", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg({
      bigboxes: [],
      statues: [{ x: 6, y: 5 }],
      traps: [{ id: "t1", x: 4, y: 5 }],
      monsters: [{ id: "m1", name: "敵", x: 5, y: 4, hp: 10, maxHp: 10 }],
    });
    dg.map[5][5] = T.WATER;
    const ml = [];
    const res = grantWish(
      { kind: "item", template: { name: "合成の大箱", type: "bigbox", kind: "synthesis" } },
      { player: p, dungeon: dg, ml },
    );
    expect(res.ok).toBe(true);
    expect(dg.bigboxes).toHaveLength(1);
    const { x, y } = dg.bigboxes[0];
    expect(dg.map[y][x]).toBe(T.FLOOR);
    expect([`${x},${y}`]).not.toContain("5,5");
    expect([`${x},${y}`]).not.toContain("6,5");
    expect([`${x},${y}`]).not.toContain("4,5");
    expect([`${x},${y}`]).not.toContain("5,4");
  });

  it("grantWish ident_all は壺の中身も識別し、満杯時のアイテム願いは足元の泉を避ける", () => {
    const innerPotion = { id: "in1", name: "回復薬", type: "potion", effect: "heal" };
    const pot = { id: "pot1", name: "保存の壺", type: "pot", potEffect: "preserve", contents: [innerPotion] };
    const p = makePlayer({ x: 5, y: 5, maxInventory: 1, inventory: [pot] });
    const dg = makeEmptyDg({ springs: [{ id: "sp1", x: 5, y: 5, contents: [], capacity: 5 }] });
    const ident = new Set();
    const ml = [];

    grantWish({ kind: "preset", id: "ident_all" }, { player: p, dungeon: dg, ml, ident });
    expect(innerPotion.fullIdent).toBe(true);
    expect(innerPotion.bcKnown).toBe(true);
    expect(ident.size).toBeGreaterThan(0);

    const tmpl = getWishItemCatalog().find((t) => t.name === "雷の杖");
    const wishIdent = new Set();
    grantWish({ kind: "item", template: tmpl }, { player: p, dungeon: dg, ml, ident: wishIdent });
    expect(dg.springs[0].contents).toHaveLength(0);
    expect(dg.items.some((i) => i.name === "雷の杖")).toBe(true);
    expect(wishIdent.has(getIdentKey(tmpl))).toBe(true);
  });

  it("wipe_enemies は敵へ報復中の店主を対象外にし、プレイヤーに敵対中の店主と通常敵は倒す", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const foe = { id: "m1", name: "スライム", x: 6, y: 5, hp: 20, maxHp: 20, exp: 5 };
    const retaliatingNpc = { id: "sk1", name: "店主A", type: "shopkeeper", state: "hostile", _npcRetaliationTargetId: "m1", x: 7, y: 5, hp: 100, maxHp: 100, exp: 10 };
    const hostileNpc = { id: "sk2", name: "店主B", type: "shopkeeper", state: "hostile", x: 8, y: 5, hp: 100, maxHp: 100, exp: 10 };
    const dg = makeEmptyDg({ monsters: [foe, retaliatingNpc, hostileNpc] });
    const ml = [];
    const res = grantWish({ kind: "preset", id: "wipe_enemies" }, { player: p, dungeon: dg, ml });
    expect(res.ok).toBe(true);
    expect(dg.monsters).toContain(retaliatingNpc);
    expect(retaliatingNpc.hp).toBe(100);
    expect(dg.monsters).not.toContain(foe);
    expect(dg.monsters).not.toContain(hostileNpc);
  });
});
