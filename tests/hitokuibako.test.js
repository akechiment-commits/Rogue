import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { MONS, pickMonsterDef } from "../monsters.js";
import {
  BLANK_SCROLL,
  ITEMS,
  POTS,
  addArrowsInv,
  addStonesInv,
  canDisguiseAsHitokuibako,
  identifyHitokuibakoItem,
  isWhiteTextItem,
  itemTextColor,
  markHitokuibakoSafe,
  verifyHitokuibakoSafe,
  isUnverifiedHitokuItem,
  makeArrow,
  makePot,
  makeStone,
  maybeDisguiseAsHitokuibako,
  maybeDisguiseGeneratedItem,
  placeItemAt,
  revealHitokuibakoItem,
  scatterPotContents,
  throwItemAlongLine,
  EMPTY_BOTTLE,
  applyThrownItemToMonster,
  fireTrapItem,
  freezeWaterTile,
  soakItemIntoSpring,
  wallBreakDrop,
  applyWaterGunToInventory,
  applyLightningToInventory,
  applyItemProtect,
  applyWaterSplash,
  applyPotEffect,
  convertGreedBoxItem,
  makeScrollTransformedItem,
  revealHitokuibakoSynthesisMaterials,
  uncoverWallEmbeddedItem,
  makeGoldNugget,
  makeFreshDuplicate,
  makeGachaPrize,
  resolveItemName,
  dropProjectileAtFeetByGravity,
  doExplosion,
  unidentSingleItem,
  unidentPlayerItems,
  markCarryInItemKnown,
  grantDungeonStarterGear,
  itemPrice,
  shopResaleListPrice,
  gemSellPrice,
  sellInventoryItemsToShop,
  clearShopItemTags,
  confineMonsterInPot,
  confinePlayerInImprisonPot,
  scatterHitokuibakoInRoom,
  detonateNitroBox,
  absorbProjectileIntoMonster,
  extractPotContents,
} from "../items.js";
import { fireTrapPlayer } from "../traps.js";
import { applyWandEffect, takeRandomSageInventoryItems } from "../wands.js";
import { itemDisplayName, _itemPickupSuffix } from "../render.js";
import { formatInventoryItem, HITOKUIBAKO_DISGUISE_DESC } from "../inventoryLabel.js";
import { getPotItemActions } from "../potActionRules.js";
import { isScrollTargetCandidate } from "../scrollTargetRules.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { takeDueActions } from "../actionClock.js";
import { T } from "../utils.js";
import { grantWish } from "../wish.js";

afterEach(() => vi.restoreAllMocks());

describe("ひとくいばこ（トルネコ3準拠）", () => {
  it("MONS に定義され、通常モンスター抽選には直接出現しない", () => {
    const def = MONS.find((m) => m.baseKind === "hitokuibako");
    expect(def).toBeDefined();
    expect(def.hp).toBe(20);
    expect(def.atk).toBe(40);
    expect(def.def).toBe(10);
    expect(def.exp).toBe(150);
    expect(def.disguiseOnly).toBe(true);
    expect(def.levels.map((l) => l.name)).toEqual(["ミミック", "パンドラボックス"]);

    for (let i = 0; i < 40; i++) {
      const picked = pickMonsterDef(12, "advanced");
      expect(picked.baseKind).not.toBe("hitokuibako");
    }
  });

  it("上級11F以降・伝説6F以降の通常アイテムに4%で擬態でき、初心者・中級や白紙・金貨には化けない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fresh = (id) => ({ ...ITEMS.find((i) => i.effect === "heal"), id });
    expect(maybeDisguiseAsHitokuibako(fresh("p-b"), 10, "beginner", 0.04)).toBe(false);
    expect(maybeDisguiseAsHitokuibako(fresh("p-i"), 10, "intermediate", 0.04)).toBe(false);
    expect(maybeDisguiseAsHitokuibako(fresh("p-a9"), 9, "advanced", 0.04)).toBe(false);
    expect(maybeDisguiseAsHitokuibako(fresh("p-l4"), 4, "legend", 0.04)).toBe(false);
    const potion = fresh("p-1");
    expect(maybeDisguiseAsHitokuibako(potion, 10, "advanced", 0.04)).toBe(true);
    expect(maybeDisguiseAsHitokuibako(potion, 10, "advanced", 0.04)).toBe(false);
    expect(potion._hitokuibako).toEqual({
      baseKind: "hitokuibako",
      monLevel: 1,
      name: "ひとくいばこ",
      identified: false,
    });

    const legendLow = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-leg" };
    expect(maybeDisguiseAsHitokuibako(legendLow, 5, "legend", 0.04)).toBe(true);
    expect(legendLow._hitokuibako).toMatchObject({ monLevel: 1, name: "ひとくいばこ" });

    const lv2 = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-2" };
    expect(maybeDisguiseAsHitokuibako(lv2, 24, "advanced", 0.04)).toBe(true);
    expect(lv2._hitokuibako).toMatchObject({ monLevel: 2, name: "ミミック" });

    const lv3 = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-3" };
    expect(maybeDisguiseAsHitokuibako(lv3, 44, "legend", 0.04)).toBe(true);
    expect(lv3._hitokuibako).toMatchObject({ monLevel: 3, name: "パンドラボックス" });

    const blank = { ...BLANK_SCROLL, id: "s-blank" };
    expect(canDisguiseAsHitokuibako(blank)).toBe(false);
    expect(canDisguiseAsHitokuibako({ type: "gold", value: 100 })).toBe(false);
    expect(canDisguiseAsHitokuibako({ type: "goal", name: "黄金の聖杯" })).toBe(false);
  });

  it("矢や石を拾っても通常のまとめスタックと合体しない", () => {
    const inv = [makeArrow(5), makeStone(4)];
    const mimicArrow = makeArrow(3);
    mimicArrow._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const mimicStone = makeStone(2);
    mimicStone._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };

    expect(addArrowsInv(inv, mimicArrow.count, false, false, 30, false, false, null, mimicArrow)).toBe(true);
    expect(addStonesInv(inv, mimicStone.count, false, 30, mimicStone)).toBe(true);

    expect(inv[0].count).toBe(5);
    expect(inv[0]._hitokuibako).toBeUndefined();
    expect(inv[1].count).toBe(4);
    expect(inv[1]._hitokuibako).toBeUndefined();
    expect(inv).toHaveLength(4);
    expect(inv[2].count).toBe(3);
    expect(inv[2]._hitokuibako).toBeDefined();
    expect(inv[3].count).toBe(2);
    expect(inv[3]._hitokuibako).toBeDefined();

    // 追加の通常矢を拾ってもひとくいばこスタックには合流しない
    const normalArrow = makeArrow(2);
    expect(addArrowsInv(inv, normalArrow.count, false, false, 30, false, false, null, normalArrow)).toBe(true);
    expect(inv[0].count).toBe(7);
    expect(inv[2].count).toBe(3);
  });

  it("鑑定された時は敵として出現せず、ひとくいばこであることだけ表示でわかる", () => {
    const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-id" };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const fakeNames = { "p:heal": "青い薬" };
    const ident = new Set(["p:heal"]);

    expect(isScrollTargetCandidate({ mode: "identify" }, item, 0, ident)).toBe(true);
    expect(itemDisplayName(item, fakeNames, ident, {})).toBe("回復薬");

    const res = identifyHitokuibakoItem(item, "回復薬");
    expect(res.monName).toBe("ひとくいばこ");
    expect(item._hitokuibako.identified).toBe(true);
    expect(itemDisplayName(item, fakeNames, ident, {})).toBe("ひとくいばこ");
    expect(isScrollTargetCandidate({ mode: "identify" }, item, 0, ident)).toBe(false);
  });

  it("正体を現すと手持ち・店請求を消してモンスターとして出現する", () => {
    const p = makePlayer({ x: 5, y: 5 });
    const item = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "shop-mimic",
      shopPrice: 200,
      _shopId: "s1",
      _shopCharge: 200,
    };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    p.inventory.push(item);

    const sk = { id: "sk-1", type: "shopkeeper", state: "blocking", x: 3, y: 3 };
    const dg = makeEmptyDg({
      monsters: [sk],
      shop: { id: "s1", shopkeeperId: "sk-1", unpaidTotal: 200 },
    });
    const ml = [];

    const mon = revealHitokuibakoItem(dg, item, p, ml, { beforeName: "青い薬" });
    expect(mon).toBeDefined();
    expect(mon.name).toBe("ひとくいばこ");
    expect(mon.atk).toBe(40);
    expect(dg.monsters).toContain(mon);
    expect(p.inventory).not.toContain(item);
    expect(dg.shop.unpaidTotal).toBe(0);
    expect(sk.state).toBe("friendly");
    expect(ml).toContain("青い薬はひとくいばこだった！");
  });

  it("投擲で敵に命中すると物理投擲ダメージを与えつつ偽装先の効果を出さず正体を現し、外れて床に落ちた時はアイテムのまま", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const p = makePlayer({ x: 2, y: 5 });
    const targetMon = { id: "m-1", name: "スライム", hp: 30, maxHp: 30, def: 2, x: 5, y: 5 };
    const dg = makeEmptyDg({ monsters: [targetMon] });
    const thrown = { ...ITEMS.find((i) => i.effect === "poison"), id: "throw-mimic" };
    thrown._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };

    const ml = [];
    const hitRes = throwItemAlongLine(p, dg, thrown, 1, 0, 10, ml, p, () => {}, { hitChance: 1 });
    expect(hitRes.consumed).toBe(true);
    expect(targetMon.hp).toBeLessThan(30);
    expect(targetMon.poisonTurns || 0).toBe(0);
    expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);

    const missedItem = { ...ITEMS.find((i) => i.type === "scroll" && i.effect !== "blank"), id: "miss-mimic" };
    missedItem._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const dg2 = makeEmptyDg();
    const missRes = throwItemAlongLine(p, dg2, missedItem, 1, 0, 4, [], p, () => {}, { hitChance: 1 });
    expect(missRes.consumed).toBe(false);
    expect(dg2.monsters).toHaveLength(0);
    expect(dg2.items).toContain(missedItem);
  });

  it("壺が割れても中のひとくいばこは化けたまま床に落ち、壺自体がひとくいばこなら出現する", () => {
    const makeMimicItem = (id) => {
      const it = { ...ITEMS.find((i) => i.effect === "heal"), id };
      it._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      return it;
    };

    // 保存・強欲・油系の壺が割れても中のひとくいばこは出現せず、化けたまま床に落ちる
    for (const potEffect of ["preservation", "greed", "olive"]) {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const basePot = POTS.find((x) => x.potEffect === potEffect) || POTS.find((x) => x.potEffect === "none");
      const pot = { ...basePot, id: `pot-${potEffect}`, capacity: 3, contents: [], confinedMonsters: [] };
      const inside = makeMimicItem(`in-${potEffect}`);
      pot.contents = [inside];

      scatterPotContents(pot, dg, 6, 5, p, [], () => {});
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
      expect(dg.items).toContain(inside);
      expect(inside._hitokuibako).toBeDefined();
      expect(inside._hitokuibako.identified).toBe(false);
    }

    // 爆発で床の壺が割れても中のひとくいばこは出現せず、化けたまま床に落ちる
    {
      const p = makePlayer({ x: 2, y: 2 });
      const dg = makeEmptyDg();
      const basePot = POTS.find((x) => x.potEffect === "none");
      const inside = makeMimicItem("in-explode");
      const pot = { ...basePot, id: "pot-explode", x: 6, y: 5, capacity: 3, contents: [inside], confinedMonsters: [] };
      dg.items.push(pot);

      doExplosion(6, 5, dg, p, [], () => {});
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
      expect(dg.items).toContain(inside);
      expect(inside._hitokuibako).toBeDefined();
    }

    // 回復の壺・火薬壺が割れた場合も中身からひとくいばこは出現しない
    for (const potEffect of ["heal_pot", "gunpowder"]) {
      const p = makePlayer({ x: 2, y: 2 });
      const dg = makeEmptyDg();
      const basePot = POTS.find((x) => x.potEffect === potEffect);
      const pot = { ...basePot, id: `pot-${potEffect}`, capacity: 3, contents: [makeMimicItem(`in-${potEffect}`)], confinedMonsters: [] };

      scatterPotContents(pot, dg, 6, 5, p, [], () => {});
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
    }

    // 壺自体がひとくいばこの場合、割ると出現し、中身（別のひとくいばこ）は化けたまま床に落ちる
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const basePot = POTS.find((x) => x.potEffect === "none");
      const inside = makeMimicItem("in-mimic-pot");
      const mimicPot = { ...basePot, id: "pot-self-mimic", capacity: 3, contents: [inside], confinedMonsters: [] };
      mimicPot._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };

      scatterPotContents(mimicPot, dg, 6, 5, p, [], () => {});
      expect(dg.monsters.filter((m) => m.baseKind === "hitokuibako")).toHaveLength(1);
      expect(dg.items).toContain(inside);
      expect(inside._hitokuibako).toBeDefined();
    }

    // 回復・クライン・願いの壺への投入では出現させず、そのまま消費して効果を発揮する（加熱の壺は従来どおりチェック）
    const useItemSrc = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    expect(useItemSrc).not.toContain('["heal_pot", "klein", "wish_pot"].includes(pot.potEffect)');
    expect(useItemSrc).toContain('const _wouldChangeInPot = pot.potEffect === "boil" && (');
  });

  it("出現ターンは行動せず、次ターンから動ける", () => {
    const p = makePlayer({ x: 5, y: 5, actionTime: 24 });
    const dg = makeEmptyDg();
    const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "spawn-turn" };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    p.inventory.push(item);
    const mon = revealHitokuibakoItem(dg, item, p, [], { beforeName: "青い薬" });
    expect(mon.actionTime).toBe(36);
    expect(takeDueActions(mon, 36, 1)).toBe(0);
    expect(takeDueActions(mon, 48, 1)).toBe(1);
  });

  it("出現場所が埋まっていると正体が判明してアイテム欄に残る", () => {
    const p = makePlayer({ x: 10, y: 10, actionTime: 0 });
    const dg = makeEmptyDg();
    for (let y = 6; y <= 14; y++) for (let x = 6; x <= 14; x++) dg.map[y][x] = T.WALL;
    dg.map[10][10] = T.FLOOR;
    const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "no-cell", shopPrice: 200, _shopId: "s1", _shopCharge: 200 };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    p.inventory.push(item);
    const ml = [];
    const mon = revealHitokuibakoItem(dg, item, p, ml, { beforeName: "青い薬" });
    expect(mon).toBeNull();
    expect(p.inventory).toContain(item);
    expect(item._hitokuibako.identified).toBe(true);
    expect(dg.monsters).toHaveLength(0);
    expect(ml.join("")).toContain("出現場所がなかった");
  });

  it("後から生まれたアイテムにも擬態が付き、再抽選はしない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const p = makePlayer({ x: 5, y: 5, depth: 11 });
    const dg = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const drop = { ...ITEMS.find((i) => i.effect === "heal"), id: "enemy-drop" };
    placeItemAt(dg, 6, 5, drop, [], new Set(), 0, p);
    expect(drop._hitokuibako).toBeDefined();
    expect(dg.items).toContain(drop);

    const healTmpl = ITEMS.find((i) => i.effect === "heal");
    expect(grantWish({ kind: "item", template: healTmpl }, { player: p, dungeon: dg, ml: [] }).ok).toBe(true);
    const wished = p.inventory[p.inventory.length - 1];
    expect(wished._hitokuibako).toBeUndefined();
    expect(wished._hitokuRolled).toBe(true);
    expect(maybeDisguiseGeneratedItem(wished, dg, p)).toBe(false);

    const safe = { ...ITEMS.find((i) => i.effect === "heal"), id: "rolled-safe", _hitokuRolled: true };
    expect(maybeDisguiseGeneratedItem(safe, dg, p)).toBe(false);
    expect(safe._hitokuibako).toBeUndefined();
  });

  it("空き瓶で敵を倒して残る薬・腐敗の罠の食料・泉の水瓶・未確認の石・氷塊には擬態が付く", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const p = makePlayer({ x: 5, y: 5, depth: 11 });

    // 空き瓶ぶつけて薬になる（placeItemAt 経由）
    const dg1 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const mon1 = { id: "m-bottle", name: "スライム", hp: 1, maxHp: 10, def: 0, x: 6, y: 5 };
    dg1.monsters = [mon1];
    applyThrownItemToMonster({ ...EMPTY_BOTTLE, id: "bottle-1" }, mon1, dg1, p, [], () => {});
    const bottlePotion = dg1.items.find((i) => i.type === "potion");
    expect(bottlePotion?._hitokuibako).toBeDefined();

    // 腐敗の罠で敵が食料に変わる
    const dg2 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const mon2 = { id: "m-rot", name: "スライム", hp: 10, maxHp: 10, def: 0, x: 6, y: 5 };
    dg2.monsters = [mon2];
    const rotTrap = { id: "trap-rot", name: "腐敗の罠", effect: "rot_trap", x: 6, y: 5 };
    dg2.traps = [rotTrap];
    fireTrapItem(rotTrap, null, dg2, 6, 5, [], new Set(), p);
    const rotFoodItem = dg2.items.find((i) => i.type === "food");
    expect(rotFoodItem?._hitokuibako).toBeDefined();

    // 壁破壊ドロップの石は未確認（黄文字）なので化ける
    const dg3 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    Math.random.mockReturnValueOnce(0.05).mockReturnValueOnce(0);
    wallBreakDrop(dg3, 6, 5);
    expect(dg3.items).toHaveLength(1);
    expect(dg3.items[0]._hitokuibako).toBeDefined();

    // 泉を凍らせて出る氷塊も未確認（黄文字）なので化ける
    const dg4 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    dg4.springs = [{ id: "spr-1", x: 6, y: 5, contents: [], capacity: 3 }];
    freezeWaterTile(dg4, 6, 5, [], null, { player: p });
    const ice = dg4.items.find((i) => i.iceChunk);
    expect(ice?._hitokuibako).toBeDefined();

    // 空き瓶を泉に浸して水になる
    const dg5 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const spr = { id: "spr-2", x: 6, y: 5, contents: [], capacity: 3 };
    dg5.springs = [spr];
    soakItemIntoSpring(spr, { ...EMPTY_BOTTLE, id: "bottle-2" }, [], dg5, null, p);
    expect(spr.contents[0]?._hitokuibako).toBeDefined();
  });

  it("未確認の矢等は黄文字で化け、確認できたら白文字で化けず、合成結果も擬態抽選をしない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const dg = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const p = makePlayer({ x: 5, y: 5, depth: 11 });

    // 未確認の矢・空き瓶・魔法の筆・宝石は黄文字で化ける
    const arrow = makeArrow(3);
    expect(itemTextColor(arrow, new Set())).toBe("#ff8");
    expect(isUnverifiedHitokuItem(arrow)).toBe(true);
    expect(canDisguiseAsHitokuibako(arrow)).toBe(true);
    expect(canDisguiseAsHitokuibako({ ...EMPTY_BOTTLE, id: "bottle-w" })).toBe(true);
    expect(canDisguiseAsHitokuibako({ type: "marker", name: "魔法の筆", charges: 1 })).toBe(true);
    expect(canDisguiseAsHitokuibako({ type: "gem", name: "ルビー" })).toBe(true);
    const genArrow = makeArrow(3);
    expect(maybeDisguiseGeneratedItem(genArrow, dg, p)).toBe(true);
    expect(itemTextColor(genArrow, new Set())).toBe("#ff8");

    // 確認済み（装備・射撃・束ね等）・完全判明品は白文字で化けない
    verifyHitokuibakoSafe(arrow);
    expect(itemTextColor(arrow, new Set())).toBe("#ccc");
    expect(isWhiteTextItem(arrow, new Set())).toBe(true);
    expect(canDisguiseAsHitokuibako(arrow)).toBe(false);
    const knownPotion = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-known", fullIdent: true, bcKnown: true };
    expect(canDisguiseAsHitokuibako(knownPotion)).toBe(false);
    const knownArrow = { ...makeArrow(3), fullIdent: true, bcKnown: true };
    expect(itemTextColor(knownArrow, new Set())).toBe("#ccc");
    expect(canDisguiseAsHitokuibako(knownArrow)).toBe(false);

    // 束に統合できたら、拾った個体も統合先も白文字確定になる
    const inv = [makeArrow(5)];
    const picked = makeArrow(3);
    expect(itemTextColor(inv[0], new Set())).toBe("#ff8");
    expect(addArrowsInv(inv, picked.count, false, false, 30, false, false, null, picked)).toBe(true);
    expect(inv).toHaveLength(1);
    expect(inv[0].count).toBe(8);
    expect(itemTextColor(inv[0], new Set())).toBe("#ccc");

    // 統合先がない拾得は未確認のまま黄文字（確認状態は引き継ぐ）
    const inv2 = [];
    const picked2 = makeArrow(2);
    picked2._hitokuRolled = true;
    expect(addArrowsInv(inv2, picked2.count, false, false, 30, false, false, null, picked2)).toBe(true);
    expect(itemTextColor(inv2[0], new Set())).toBe("#ff8");
    expect(inv2[0]._hitokuRolled).toBe(true);

    // 未識別（黄）・祝呪不明（緑）の品には化ける
    const potion = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-yellow" };
    expect(itemTextColor(potion, new Set())).toBe("#ff8");
    expect(isWhiteTextItem(potion, new Set())).toBe(false);
    expect(canDisguiseAsHitokuibako(potion)).toBe(true);
    const weapon = { type: "weapon", name: "短剣", atk: 3 };
    expect(itemTextColor(weapon, new Set())).toBe("#6d6");
    expect(canDisguiseAsHitokuibako(weapon)).toBe(true);

    // 完全判明の状態になっても未判明のひとくいばこは白文字にならない
    const mimic = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-mimic", fullIdent: true, bcKnown: true };
    mimic._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    expect(itemTextColor(mimic, new Set(["p:heal"]))).toBe("#ff8");
    expect(isWhiteTextItem(mimic, new Set(["p:heal"]))).toBe(false);
    const safe = { ...ITEMS.find((i) => i.effect === "heal"), id: "p-safe", fullIdent: true, bcKnown: true };
    expect(isWhiteTextItem(safe, new Set(["p:heal"]))).toBe(true);

    // 合成結果（markHitokuibakoSafe）は擬態抽選をしない
    const synth = markHitokuibakoSafe({ ...ITEMS.find((i) => i.effect === "heal"), id: "synth-1" });
    expect(maybeDisguiseGeneratedItem(synth, dg, p)).toBe(false);
    expect(synth._hitokuibako).toBeUndefined();
    const synthArrow = markHitokuibakoSafe(makeArrow(3));
    expect(itemTextColor(synthArrow, new Set())).toBe("#ccc");
  });
  it("複製コピーは元の擬態状態を引き継ぎ、祭壇返礼は必ず本物で、冒険者・行商人・ガチャは化けるまま", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    // 複製の巻物: 元がひとくいばこならコピーもひとくいばこ（状態を引き継ぐ）
    const source = { ...ITEMS.find((i) => i.effect === "heal"), id: "dup-src" };
    source._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const copy = makeFreshDuplicate(source);
    expect(copy._hitokuibako).toEqual(source._hitokuibako);
    expect(copy._hitokuibako).not.toBe(source._hitokuibako);
    expect(copy._hitokuRolled).toBe(true);
    expect(copy._hitokuVerified).toBeUndefined();
    expect(source._hitokuibako).toBeDefined();
    // 元が本物ならコピーは必ず本物で、新規抽選で化けない
    const realSource = { ...ITEMS.find((i) => i.effect === "heal"), id: "dup-real" };
    const realCopy = makeFreshDuplicate(realSource);
    expect(realCopy._hitokuibako).toBeUndefined();
    expect(realCopy._hitokuRolled).toBe(true);
    expect(realCopy._hitokuVerified).toBe(true);
    expect(maybeDisguiseAsHitokuibako(realCopy, 44, "legend", 1)).toBe(false);
    // 分裂の大箱と祭壇返礼は Game.jsx 内処理のため、配線をソースで固定する
    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain("_clone._hitokuibako = { ..._clone._hitokuibako };");
    expect(gameSrc).not.toContain("delete _clone._hitokuibako;");
    expect(gameSrc).not.toContain("maybeDisguiseGeneratedItem(_clone");
    expect(gameSrc).toContain("markHitokuibakoSafe(reward)");
    expect(gameSrc).not.toContain("maybeDisguiseGeneratedItem(reward");
    // 冒険者の贈り物・行商人の在庫・ガチャ景品は抽選対象のまま
    const gift = { ...ITEMS.find((i) => i.effect === "heal"), id: "gift-1" };
    expect(maybeDisguiseAsHitokuibako(gift, 44, "legend", 1)).toBe(true);
    const stock = { ...ITEMS.find((i) => i.effect === "heal"), id: "stock-1" };
    expect(maybeDisguiseAsHitokuibako(stock, 44, "legend", 1)).toBe(true);
    for (let i = 0; i < 20; i++) {
      const prize = makeGachaPrize("C", 20);
      expect(prize._hitokuRolled).toBeUndefined();
      expect(prize._hitokuVerified).toBeUndefined();
    }
  });
  it("水・炎・雷でアイテムが変化する場合のみ出現し、変化しない場合は化けたまま残る", () => {
    const mimic = (item) => {
      item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      return item;
    };
    const scroll = () => ({ ...ITEMS.find((i) => i.type === "scroll" && i.effect !== "blank") });
    const potion = () => ({ ...ITEMS.find((i) => i.effect === "heal") });
    const weapon = () => ({ type: "weapon", name: "短剣", atk: 3, plus: 0 });
    vi.spyOn(Math, "random").mockReturnValue(0);

    // 水で白紙化する巻物は、白紙化の代わりに出現する
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic(scroll());
      const effect = item.effect;
      p.inventory.push(item);
      expect(applyWaterGunToInventory(p, [], null, dg)).toBe(true);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
      expect(p.inventory).not.toContain(item);
      expect(item.effect).toBe(effect);
    }
    // 壺に普通の水がかかっても変化しないので出現しない
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic({ ...POTS.find((x) => x.potEffect === "preservation"), capacity: 3, contents: [] });
      p.inventory.push(item);
      expect(applyWaterGunToInventory(p, [], null, dg)).toBe(false);
      expect(dg.monsters).toHaveLength(0);
      expect(p.inventory).toContain(item);
      expect(item._hitokuibako).toBeDefined();
    }
    // 炎で燃える巻物は出現し、炎で変化しない武器は化けたまま
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic(scroll());
      p.inventory.push(item);
      applyLightningToInventory(p, dg, [], null, null, true);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
      expect(p.inventory).not.toContain(item);
    }
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic(weapon());
      p.inventory.push(item);
      applyLightningToInventory(p, dg, [], null, null, true);
      expect(dg.monsters).toHaveLength(0);
      expect(p.inventory).toContain(item);
      expect(item._hitokuibako).toBeDefined();
    }
    // 炎・雷で薬が割れる代わりに出現し、薬の効果は出ない
    for (const isFire of [true, false]) {
      const p = makePlayer({ x: 5, y: 5, hp: 1, maxHp: 100 });
      const dg = makeEmptyDg();
      const item = mimic(potion());
      p.inventory.push(item);
      const ml = [];
      applyLightningToInventory(p, dg, ml, null, null, isFire);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
      expect(p.inventory).not.toContain(item);
      expect(p.hp).toBe(1);
      expect(ml.join("")).not.toContain("割れた");
    }
    // 雷で変化しない武器は化けたまま
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic(weapon());
      p.inventory.push(item);
      applyLightningToInventory(p, dg, [], null, null, false);
      expect(dg.monsters).toHaveLength(0);
      expect(p.inventory).toContain(item);
    }
    // 既に祝福されている品への祝福の水は変化しないので出現しない
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic({ ...scroll(), x: 6, y: 5, blessed: true, cursed: false, bcKnown: true });
      dg.items.push(item);
      applyWaterSplash(dg, 6, 5, true, false, [], p);
      expect(dg.monsters).toHaveLength(0);
      expect(dg.items).toContain(item);
      expect(item._hitokuibako).toBeDefined();
    }
    // 呪い解除の願いでも、祝福・呪い状態の変化だけでは出現せず化けたまま解呪される
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic({ ...potion(), cursed: true, fullIdent: true, bcKnown: true });
      p.inventory.push(item);
      expect(grantWish({ kind: "preset", id: "uncurse_all" }, { player: p, dungeon: dg, ml: [] }).ok).toBe(true);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
      expect(p.inventory).toContain(item);
      expect(item.cursed).toBe(false);
      expect(item._hitokuibako).toBeDefined();
      expect(isWhiteTextItem(item, new Set(["p:heal"]))).toBe(false);
    }
  });

  it("祝福・呪い・解呪・祝呪反転の状態変化だけでは出現せず、壺の容量変更は出現する", () => {
    const mimic = (item) => {
      item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      return item;
    };
    const scroll = () => ({ ...ITEMS.find((i) => i.type === "scroll" && i.effect !== "blank") });

    // 祝福の水・呪いの水（非壺）→ 出現せず祝呪だけ更新
    for (const [blessed, cursed] of [[true, false], [false, true]]) {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic({ ...scroll(), x: 6, y: 5 });
      dg.items.push(item);
      applyWaterSplash(dg, 6, 5, blessed, cursed, [], p);
      expect(dg.monsters).toHaveLength(0);
      expect(dg.items).toContain(item);
      expect(item.blessed).toBe(blessed);
      expect(item.cursed).toBe(cursed);
      expect(item._hitokuibako).toBeDefined();
    }

    // 祝福の水・呪いの水（壺）→ 容量が変わるので出現
    for (const [blessed, cursed] of [[true, false], [false, true]]) {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const pot = mimic({ ...POTS.find((x) => x.potEffect === "none"), x: 6, y: 5, capacity: 3, contents: [] });
      dg.items.push(pot);
      applyWaterSplash(dg, 6, 5, blessed, cursed, [], p);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // 祝福の壺・呪いの壺（非壺）→ 出現せず祝呪だけ更新
    for (const [potEffect, expectBlessed, expectCursed] of [["bless_pot", true, false], ["curse_pot", false, true]]) {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const pot = { ...POTS.find((x) => x.potEffect === potEffect), capacity: 3, contents: [] };
      const item = mimic(scroll());
      const res = applyPotEffect(pot, item, [], null, dg, p);
      expect(res).toBeUndefined();
      expect(dg.monsters).toHaveLength(0);
      expect(item.blessed).toBe(expectBlessed);
      expect(item.cursed).toBe(expectCursed);
      expect(item._hitokuibako).toBeDefined();
    }

    // 祝福の杖・呪いの杖（床の非壺）→ 出現せず祝呪だけ更新
    for (const [eff, expectBlessed, expectCursed] of [["bless_wand", true, false], ["curse_wand", false, true]]) {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic({ ...scroll(), x: 6, y: 5 });
      dg.items.push(item);
      applyWandEffect(eff, "item", item, 1, 0, dg, p, [], () => {});
      expect(dg.monsters).toHaveLength(0);
      expect(dg.items).toContain(item);
      expect(item.blessed).toBe(expectBlessed);
      expect(item.cursed).toBe(expectCursed);
      expect(item._hitokuibako).toBeDefined();
    }

    // 反転の大箱・呪いの大箱（壺容量-1のみ）・司祭の解呪も出現しない配線を確認
    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain('if (bb.kind === "reverse") {\n          /* 祝呪の反転だけでは出現しない */\n          _wouldChange = false;');
    expect(gameSrc).toContain('} else if (bb.kind === "curse") {\n          /* 壺の容量-1のみ変化とみなす（食料含む通常呪いでは出現しない） */\n          _wouldChange = item.type === "pot" && (item.capacity ?? 1) > 0;');
    expect(gameSrc).toContain('if (!isStatusCure && service !== "remove_curse" && item?._hitokuibako)');
  });

  it("加護を付与すると出現せず、化けていた本物のアイテムに代わる", () => {
    const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "protect-mimic" };
    item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const ml = [];
    expect(applyItemProtect(item, ml)).toBe(true);
    expect(item.protected).toBe(true);
    expect(item._hitokuibako).toBeUndefined();
    expect(item._hitokuRolled).toBe(true);
    expect(item._hitokuVerified).toBe(true);
    expect(ml.join("")).toContain("加護の力で、ひとくいばこは");
    expect(ml.join("")).toContain("になった！");
    // 本物化した後は再び加護付与しても何も起きない
    expect(applyItemProtect(item, ml)).toBe(false);

    const normal = { ...ITEMS.find((i) => i.effect === "heal"), id: "protect-normal" };
    const ml2 = [];
    expect(applyItemProtect(normal, ml2)).toBe(true);
    expect(normal.protected).toBe(true);
    expect(normal._hitokuibako).toBeUndefined();
    expect(ml2).toHaveLength(0);
  });

  it("合成されそうになったら出現して合成は成立せず、変化・換金では出現せずそのまま変わる", () => {
    const mimic = (item) => {
      item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      return item;
    };
    const weapon = (name) => ({ type: "weapon", name, atk: 3, plus: 0 });

    // 合成材料のひとくいばこは全て出現し、他の材料は消費されず残る
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const base = weapon("短剣");
      const mat1 = mimic(weapon("短剣"));
      const mat2 = mimic(weapon("短剣"));
      const bb = { kind: "synthesis", name: "合成の大箱", x: 6, y: 5, capacity: 2, contents: [base, mat1, mat2] };
      dg.bigboxes = [bb];
      expect(revealHitokuibakoSynthesisMaterials(dg, bb, p, [])).toBe(true);
      expect(dg.monsters.filter((m) => m.baseKind === "hitokuibako")).toHaveLength(2);
      expect(bb.contents).toEqual([base]);
    }
    // 材料にひとくいばこがいなければ何も起きない
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const bb = { kind: "synthesis", name: "合成の大箱", x: 6, y: 5, capacity: 2, contents: [weapon("短剣"), weapon("短剣")] };
      expect(revealHitokuibakoSynthesisMaterials(dg, bb, p, [])).toBe(false);
      expect(bb.contents).toHaveLength(2);
      expect(dg.monsters).toHaveLength(0);
    }
    // 変化の杖で床アイテムが変わる場合は出現せず、変化先は本物で再抽選もしない
    {
      const p = makePlayer({ x: 5, y: 5, depth: 20 });
      const dg = makeEmptyDg();
      dg.dungeonType = "advanced";
      const item = mimic({ ...ITEMS.find((i) => i.effect === "heal"), x: 6, y: 5 });
      dg.items.push(item);
      vi.spyOn(Math, "random").mockReturnValue(0);
      applyWandEffect("transform", "item", item, 1, 0, dg, p, [], () => {});
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
      expect(dg.items).not.toContain(item);
      expect(dg.items).toHaveLength(1);
      expect(dg.items[0]._hitokuibako).toBeUndefined();
      expect(maybeDisguiseGeneratedItem(dg.items[0], dg, p)).toBe(false);
      expect(dg.items[0]._hitokuibako).toBeUndefined();
    }
    // 変換の巻物の変化先も本物で再抽選しない
    {
      const source = mimic({ ...ITEMS.find((i) => i.effect === "heal") });
      const changed = makeScrollTransformedItem(source, {}, () => 0.5, { floor: 20 });
      expect(changed).not.toBeNull();
      expect(changed._hitokuibako).toBeUndefined();
      const dg = makeEmptyDg();
      dg.dungeonType = "advanced";
      vi.spyOn(Math, "random").mockReturnValue(0);
      expect(maybeDisguiseGeneratedItem(changed, dg, makePlayer({ depth: 20 }))).toBe(false);
      expect(changed._hitokuibako).toBeUndefined();
    }
    // 換金の大箱では出現せず、そのまま金貨になる
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const item = mimic({ ...ITEMS.find((i) => i.effect === "heal") });
      const bb = { kind: "greed", name: "換金の大箱", x: 6, y: 5, capacity: 3, contents: [item] };
      dg.bigboxes = [bb];
      const result = convertGreedBoxItem(bb, item, () => "gold-1", dg, p, []);
      expect(result.converted).toBe(true);
      expect(result.gold.type).toBe("gold");
      expect(result.gold.value).toBeGreaterThan(0);
      expect(bb.contents).toEqual([result.gold]);
      expect(dg.monsters).toHaveLength(0);
    }
  });

  it("金塊・偽物の金塊と壁埋蔵品にも擬態が混ざる", () => {
    const p = makePlayer({ x: 5, y: 5, depth: 11 });

    // 金塊・偽物の金塊は未鑑定（黄文字）の間は化け、鑑定済みには化けない
    expect(canDisguiseAsHitokuibako(makeGoldNugget(false))).toBe(true);
    expect(canDisguiseAsHitokuibako(makeGoldNugget(true))).toBe(true);
    expect(canDisguiseAsHitokuibako({ ...makeGoldNugget(false), fullIdent: true, bcKnown: true })).toBe(false);

    // 壁破壊ドロップの金塊・偽物の金塊に擬態が付く
    vi.spyOn(Math, "random").mockReturnValue(0);
    const dg1 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    Math.random.mockReturnValueOnce(0).mockReturnValueOnce(0);
    wallBreakDrop(dg1, 6, 5);
    expect(dg1.items[0].type).toBe("gold_nugget");
    expect(dg1.items[0].isFake).toBeFalsy();
    expect(dg1.items[0]._hitokuibako).toBeDefined();
    const dg2 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    Math.random.mockReturnValueOnce(0.007).mockReturnValueOnce(0);
    wallBreakDrop(dg2, 6, 5);
    expect(dg2.items[0].type).toBe("gold_nugget");
    expect(dg2.items[0].isFake).toBe(true);
    expect(dg2.items[0]._hitokuibako).toBeDefined();

    // 壁埋蔵品は壁の中では抽選を消費せず、掘り出した時点で判定される
    const dg3 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const buried = { ...ITEMS.find((i) => i.effect === "heal"), id: "buried-1", x: 6, y: 5, wallEmbedded: true };
    expect(maybeDisguiseGeneratedItem(buried, dg3, p)).toBe(false);
    expect(buried._hitokuRolled).toBeUndefined();
    expect(buried._hitokuibako).toBeUndefined();
    uncoverWallEmbeddedItem(buried, dg3, p);
    expect(buried.wallEmbedded).toBeUndefined();
    expect(buried.discovered).toBe(true);
    expect(buried._hitokuibako).toBeDefined();
    // 掘り出し直しで再抽選はしない
    const rolled = buried._hitokuibako;
    uncoverWallEmbeddedItem(buried, dg3, p);
    expect(buried._hitokuibako).toBe(rolled);

    // 壁埋蔵の金貨は対象外のまま
    const buriedGold = { name: "金貨", type: "gold", value: 200, id: "buried-gold", x: 6, y: 5, wallEmbedded: true };
    uncoverWallEmbeddedItem(buriedGold, dg3, p);
    expect(buriedGold.wallEmbedded).toBeUndefined();
    expect(buriedGold._hitokuibako).toBeUndefined();

    // 金塊に化けたひとくいばこを泉に入れると、願いではなく出現する
    const dg4 = makeEmptyDg({ dungeonType: "advanced", depth: 10 });
    const spr = { id: "spr-nugget", x: 6, y: 5, contents: [], capacity: 3 };
    dg4.springs = [spr];
    const nugget = makeGoldNugget(false);
    nugget._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const springRes = soakItemIntoSpring(spr, nugget, [], dg4, null, p, { allowWish: true, rngFn: () => 0 });
    expect(springRes.wish).toBe(false);
    expect(springRes.hitokuibako).toBe(true);
    expect(dg4.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    expect(spr.contents).not.toContain(nugget);

    // 金塊に化けたひとくいばこを敵に投げ当てると物理投擲ダメージを与えつつ出現する
    Math.random.mockReturnValue(0.99);
    const targetMon = { id: "m-nugget", name: "スライム", hp: 30, maxHp: 30, def: 2, x: 8, y: 5 };
    const dg5 = makeEmptyDg({ monsters: [targetMon] });
    const thrown = makeGoldNugget(false);
    thrown._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
    const hitRes = throwItemAlongLine(p, dg5, thrown, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
    expect(hitRes.consumed).toBe(true);
    expect(targetMon.hp).toBeLessThan(30);
    expect(dg5.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
  });

  it("金塊・偽物の金塊に化けたひとくいばこも識別後はひとくいばこ名で表示される", () => {
    for (const isFake of [false, true]) {
      const nugget = makeGoldNugget(isFake);
      nugget._hitokuibako = { baseKind: "hitokuibako", monLevel: isFake ? 2 : 1, name: isFake ? "ミミック" : "ひとくいばこ", identified: false };
      identifyHitokuibakoItem(nugget, "金塊");
      const expected = isFake ? "ミミック" : "ひとくいばこ";
      expect(itemDisplayName(nugget, {}, new Set(), {})).toBe(expected);
      expect(resolveItemName(nugget)).toBe(expected);
    }
  });

  it("薬に化けたひとくいばこは壁・射程端・ガチャ・重力足元・炎で割れる際に薬効を出さず出現する", () => {
    const makeHealMimic = (id) => {
      const pot = { ...ITEMS.find((i) => i.effect === "heal"), id, value: 40 };
      pot._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      return pot;
    };

    // 射程端（空床）で割れる
    {
      const p = makePlayer({ x: 2, y: 5, hp: 10, maxHp: 100 });
      const dg = makeEmptyDg();
      const potion = makeHealMimic("pot-end");
      const res = throwItemAlongLine(p, dg, potion, 1, 0, 3, [], p, () => {}, { hitChance: 1 });
      expect(res.consumed).toBe(true);
      expect(res.splash).toBeFalsy();
      expect(p.hp).toBe(10);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // 壁に当たって割れる
    {
      const p = makePlayer({ x: 2, y: 5, hp: 10, maxHp: 100 });
      const dg = makeEmptyDg();
      dg.map[5][5] = T.WALL;
      const potion = makeHealMimic("pot-wall");
      const res = throwItemAlongLine(p, dg, potion, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
      expect(res.consumed).toBe(true);
      expect(res.splash).toBeFalsy();
      expect(p.hp).toBe(10);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // ガチャマシーンに当たって割れる
    {
      const p = makePlayer({ x: 2, y: 5, hp: 10, maxHp: 100 });
      const dg = makeEmptyDg({ gachaMachines: [{ id: "g-1", x: 5, y: 5, rank: "C" }] });
      const potion = makeHealMimic("pot-gacha");
      const res = throwItemAlongLine(p, dg, potion, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
      expect(res.consumed).toBe(true);
      expect(res.splash).toBeFalsy();
      expect(p.hp).toBe(10);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // 重力の魔方陣で足元に落ちて割れる
    {
      const p = makePlayer({ x: 5, y: 5, hp: 10, maxHp: 100 });
      const dg = makeEmptyDg();
      const potion = makeHealMimic("pot-gravity");
      const res = dropProjectileAtFeetByGravity(p, dg, potion, [], p, () => {});
      expect(res.consumed).toBe(true);
      expect(res.splash).toBeFalsy();
      expect(p.hp).toBe(10);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // 床の薬が爆発（炎）で割れる
    {
      const p = makePlayer({ x: 2, y: 2, hp: 10, maxHp: 100 });
      const dg = makeEmptyDg();
      const potion = { ...makeHealMimic("pot-fire"), x: 6, y: 5 };
      dg.items.push(potion);
      doExplosion(6, 5, dg, p, [], () => {});
      expect(dg.items).not.toContain(potion);
      expect(p.hp).toBe(10);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }
  });

  it("未識別の罠・物知りの杖で判明済みひとくいばこは巻物同様に未識別に戻り、偽装先の識別キーを消さない", () => {
    // 床アイテム（矢に化けた判明済みひとくいばこ）で未識別の罠を起動
    {
      const p = makePlayer({ x: 1, y: 1 });
      const arrow = makeArrow(3);
      arrow._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: true };
      arrow.fullIdent = true;
      arrow.bcKnown = true;
      const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "ut-1" };
      const dg = makeEmptyDg({ traps: [trap] });
      const ident = new Set(["p:heal"]);
      const ml = [];
      fireTrapItem(trap, arrow, dg, 5, 5, ml, new Set(), p, (it) => itemDisplayName(it, {}, ident, {}), null, ident);
      expect(arrow._hitokuibako.identified).toBe(false);
      expect(arrow.fullIdent).toBe(false);
      expect(arrow.bcKnown).toBe(false);
      expect(ml.join("")).toContain("ひとくいばこが未識別になった");
    }

    // 判明済みひとくいばこ（回復薬に偽装）をプレイヤーが踏む罠で未識別に戻しても p:heal は消えない
    {
      const mimic = { ...ITEMS.find((i) => i.effect === "heal"), id: "id-mimic", fullIdent: true, bcKnown: true };
      mimic._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: true };
      const p = makePlayer({ x: 5, y: 5, inventory: [mimic] });
      const ident = new Set(["p:heal"]);
      const dg = makeEmptyDg();
      const trap = { effect: "unident_trap", name: "未識別の罠", x: 5, y: 5, id: "ut-2" };
      const ml = [];
      fireTrapPlayer(trap, p, dg, ml, null, null, { ident });
      expect(mimic._hitokuibako.identified).toBe(false);
      expect(mimic.fullIdent).toBe(false);
      expect(mimic.bcKnown).toBe(false);
      expect(ident.has("p:heal")).toBe(true);
      expect(ml.join("")).toContain("ひとくいばこのことがわからなくなった");
    }

    // 未判明ひとくいばこ（識別済みの回復薬に偽装）は unidentPlayerItems や呪い物知り候補に入らない
    {
      const hiddenMimic = { ...ITEMS.find((i) => i.effect === "heal"), id: "hid-mimic", fullIdent: true, bcKnown: true };
      hiddenMimic._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      const ident = new Set(["p:heal"]);
      const p = makePlayer({ x: 5, y: 5, inventory: [hiddenMimic] });
      expect(unidentSingleItem(hiddenMimic, ident)).toBe(false);
      expect(unidentPlayerItems(p, ident).count).toBe(0);
      expect(ident.has("p:heal")).toBe(true);
      expect(takeRandomSageInventoryItems([hiddenMimic], ident, { cursed: true, count: 1 })).toEqual([]);
      expect(takeRandomSageInventoryItems([hiddenMimic], ident, { cursed: false, count: 1 })).toEqual([hiddenMimic]);
    }
  });

  it("出現マス探索は石像・聖域を避け、水の上は弾き出し、逃げ場がなければ溺死する", () => {
    // 石像・聖域の上には出現しない
    {
      const p = makePlayer({ x: 10, y: 10, actionTime: 0 });
      const dg = makeEmptyDg({
        statues: [{ id: "st-1", x: 10, y: 9 }],
        pentacles: [{ id: "pc-1", kind: "sanctuary", x: 9, y: 10, name: "聖域の魔方陣" }],
      });
      const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "avoid-blocked" };
      item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      p.inventory.push(item);
      const mon = revealHitokuibakoItem(dg, item, p, [], { x: 10, y: 9, beforeName: "青い薬" });
      expect(mon).toBeDefined();
      expect(!(mon.x === 10 && mon.y === 9)).toBe(true);
      expect(!(mon.x === 9 && mon.y === 10)).toBe(true);
    }

    // 水の上に出現しても周囲に陸地があれば弾き出されて生存する
    {
      const p = makePlayer({ x: 10, y: 10, actionTime: 0 });
      const dg = makeEmptyDg();
      dg.map[10][11] = T.WATER;
      const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "water-eject" };
      item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      p.inventory.push(item);
      const ml = [];
      const mon = revealHitokuibakoItem(dg, item, p, ml, { x: 11, y: 10, beforeName: "青い薬" });
      expect(mon).toBeDefined();
      expect(dg.monsters).toContain(mon);
      expect(dg.map[mon.y][mon.x]).not.toBe(T.WATER);
      expect(ml.join("")).toContain("水から弾き出された");
    }

    // 水と壁だけに囲まれて弾き出す場所がなければ溺死する（アイテムは戻らない）
    {
      const p = makePlayer({ x: 10, y: 10, actionTime: 0, exp: 0 });
      const dg = makeEmptyDg();
      for (let y = 8; y <= 12; y++) {
        for (let x = 8; x <= 12; x++) {
          dg.map[y][x] = T.WALL;
        }
      }
      dg.map[10][10] = T.FLOOR;
      dg.map[10][11] = T.WATER;
      const item = { ...ITEMS.find((i) => i.effect === "heal"), id: "water-drown" };
      item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      p.inventory.push(item);
      const ml = [];
      const mon = revealHitokuibakoItem(dg, item, p, ml, { x: 11, y: 10, beforeName: "青い薬" });
      expect(mon).toBeDefined();
      expect(p.inventory).not.toContain(item);
      expect(dg.monsters).not.toContain(mon);
      expect(ml.join("")).toContain("水没した");
    }
  });

  it("拠点持ち込み品と初期装備はすべて白文字になり擬態抽選対象外になる", () => {
    const carried = [
      { ...ITEMS.find((i) => i.effect === "heal"), id: "ci-pot" },
      { ...ITEMS.find((i) => i.type === "scroll" && i.effect !== "blank"), id: "ci-scr" },
      { type: "weapon", name: "短剣", atk: 3, id: "ci-wep" },
      { type: "armor", name: "革の鎧", def: 2, id: "ci-arm" },
      { type: "food", name: "パン", value: 30, id: "ci-food" },
      makeGoldNugget(false),
      makeArrow(5),
      { ...EMPTY_BOTTLE, id: "ci-bot" },
      { type: "marker", name: "魔法の筆", charges: 2, id: "ci-mk" },
      { type: "gem", name: "ルビー", id: "ci-gem" },
    ];
    const pot = {
      ...POTS.find((x) => x.potEffect === "preservation"),
      id: "ci-container",
      capacity: 3,
      contents: [makeArrow(2), { ...ITEMS.find((i) => i.effect === "heal"), id: "ci-inner" }],
    };
    carried.push(pot);

    vi.spyOn(Math, "random").mockReturnValue(0);
    for (const it of carried) {
      markCarryInItemKnown(it);
      expect(itemTextColor(it, new Set())).toBe("#ccc");
      expect(isWhiteTextItem(it, new Set())).toBe(true);
      expect(maybeDisguiseAsHitokuibako(it, 44, "legend", 1)).toBe(false);
    }
    for (const inner of pot.contents) {
      expect(itemTextColor(inner, new Set())).toBe("#ccc");
      expect(isWhiteTextItem(inner, new Set())).toBe(true);
      expect(maybeDisguiseAsHitokuibako(inner, 44, "legend", 1)).toBe(false);
    }

    const p = makePlayer({ inventory: [] });
    grantDungeonStarterGear(p);
    expect(itemTextColor(p.weapon, new Set())).toBe("#ccc");
    expect(itemTextColor(p.armor, new Set())).toBe("#ccc");

    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain("p.inventory.forEach(markCarryInItemKnown);");
    expect(gameSrc).toContain("_markResumeHitokuRolled");
  });

  it("拠点から持ち出したひとくいばこは擬態を維持して正体判明済みになり、使えば出現し、加護で本物に変わる", () => {
    const mimic1 = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "hub-mimic-1",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const mimic2 = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "hub-mimic-2",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 2, name: "ミミック", identified: false },
    };
    markCarryInItemKnown(mimic1);
    markCarryInItemKnown(mimic2);
    expect(mimic1._hitokuibako).toMatchObject({ name: "ひとくいばこ", identified: true });
    expect(mimic1.fullIdent).toBe(true);
    expect(mimic1.bcKnown).toBe(true);
    expect(itemDisplayName(mimic1, {}, new Set(), {})).toBe("ひとくいばこ");

    // 持ち出した後に使おうとすれば出現する
    const p = makePlayer({ x: 5, y: 5, inventory: [mimic1] });
    const dg = makeEmptyDg();
    const mon = revealHitokuibakoItem(dg, mimic1, p, [], { beforeName: "ひとくいばこ" });
    expect(mon).toBeDefined();
    expect(mon.name).toBe("ひとくいばこ");
    expect(p.inventory).not.toContain(mimic1);

    // 持ち出した後に加護を付与すれば化けていた本物になる
    const ml = [];
    expect(applyItemProtect(mimic2, ml)).toBe(true);
    expect(mimic2._hitokuibako).toBeUndefined();
    expect(mimic2.protected).toBe(true);

    // 拠点画面でも正体名・専用説明・偽装先隠蔽を適用している
    const hubSrc = readFileSync(new URL("../HubScreen.jsx", import.meta.url), "utf8");
    expect(hubSrc).toContain("HITOKUIBAKO_HUB_DESC");
    expect(hubSrc).toContain("hubItemDisplayName(it)");
    expect(hubSrc).toContain('item.type === "pot" && !item._hitokuibako');
  });

  it("店・行商人・倉庫の売買価格は偽装先と完全に同一で、売買では正体が判明しない", () => {
    const withMimic = (item, identified = false) => ({
      ...item,
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified },
    });
    const potion = { ...ITEMS.find((i) => i.effect === "heal"), id: "shop-p" };
    const weapon = { type: "weapon", name: "鉄の剣", atk: 5, plus: 2, sellPrice: 600, id: "shop-w" };
    const gem = { type: "gem", name: "ルビー", sellPrice: 500, originDepth: 5, id: "shop-g" };

    for (const base of [potion, weapon, gem]) {
      const hidden = withMimic(base, false);
      const revealed = withMimic(base, true);
      expect(itemPrice(hidden)).toBe(itemPrice(base));
      expect(itemPrice(revealed)).toBe(itemPrice(base));
      expect(shopResaleListPrice(hidden, 15)).toBe(shopResaleListPrice(base, 15));
      expect(shopResaleListPrice(revealed, 15)).toBe(shopResaleListPrice(base, 15));
      if (base.type === "gem") {
        expect(gemSellPrice(hidden, 15)).toBe(gemSellPrice(base, 15));
        expect(gemSellPrice(revealed, 15)).toBe(gemSellPrice(base, 15));
      }
    }

    // 売却しても売値は同じで、未判明のひとくいばこは化けたまま（正体判明しない）
    const p1 = makePlayer({ gold: 0, depth: 15 });
    const p2 = makePlayer({ gold: 0, depth: 15 });
    const shop1 = { id: "s1", unpaidTotal: 0 };
    const shop2 = { id: "s2", unpaidTotal: 0 };
    const realItem = { ...potion, id: "sell-real" };
    const mimicItem = withMimic({ ...potion, id: "sell-mimic" }, false);
    const earnedReal = sellInventoryItemsToShop([realItem], p1, shop1);
    const earnedMimic = sellInventoryItemsToShop([mimicItem], p2, shop2);
    expect(earnedMimic).toBe(earnedReal);
    expect(p2.gold).toBe(p1.gold);
    expect(shop2.unpaidTotal).toBe(shop1.unpaidTotal);
    expect(mimicItem._hitokuibako).toBeDefined();
    expect(mimicItem._hitokuibako.identified).toBe(false);

    // 購入（請求タグ解除）しても化けたまま正体は判明しない
    clearShopItemTags(mimicItem);
    expect(mimicItem.shopPrice).toBeUndefined();
    expect(mimicItem._hitokuibako).toBeDefined();
    expect(mimicItem._hitokuibako.identified).toBe(false);
  });

  it("ひとくい壺に敵・プレイヤー・ヤドカリ壺荒らしが入ろうとすると正体を現す", () => {
    // とじこめの壺に化けたひとくい壺へ敵を閉じ込めようとすると出現し、敵は閉じ込められない
    {
      const p = makePlayer({ x: 5, y: 5 });
      const targetMon = { id: "m-conf", name: "スライム", hp: 20, maxHp: 20, x: 7, y: 5 };
      const dg = makeEmptyDg({ monsters: [targetMon] });
      const pot = { ...POTS.find((x) => x.potEffect === "imprison"), id: "imp-mimic", capacity: 3, confinedMonsters: [] };
      pot._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      const res = confineMonsterInPot(pot, targetMon, dg, [], null, p);
      expect(res).toBe(false);
      expect(pot.confinedMonsters).toHaveLength(0);
      expect(dg.monsters).toContain(targetMon);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // とじこめの壺に化けたひとくい壺へプレイヤーが入ろうとすると出現し、閉じ込められない
    {
      const p = makePlayer({ x: 5, y: 5 });
      const dg = makeEmptyDg();
      const pot = { ...POTS.find((x) => x.potEffect === "imprison"), id: "imp-mimic-p", capacity: 3, confinedMonsters: [] };
      pot._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      p.inventory.push(pot);
      const res = confinePlayerInImprisonPot(pot, p, dg, []);
      expect(res).toBe(false);
      expect(p.potConfinedTurns || 0).toBe(0);
      expect(p.inventory).not.toContain(pot);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // ヤドカリ壺荒らしは壺の種類を問わずひとくい壺で出現させ、押し込み個体を残さない
    const monSrc = readFileSync(new URL("../monsters.js", import.meta.url), "utf8");
    expect(monSrc).toContain("if (pot._hitokuibako) {\n    dungeon.monsters = (dungeon.monsters || []).filter((entry) => entry !== spawned);");
  });

  it("ひとくいばこの投擲命中は共通で物理ダメージを与えてから出現し、偽装先の特殊効果を出さない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);

    // 武器擬態：武器の投擲物理ダメージを与えて出現
    {
      const p = makePlayer({ x: 2, y: 5 });
      const targetMon = { id: "m-wep", name: "スライム", hp: 50, maxHp: 50, def: 0, x: 5, y: 5 };
      const dg = makeEmptyDg({ monsters: [targetMon] });
      const sword = { type: "weapon", name: "鉄の剣", atk: 12, plus: 3, id: "wep-m" };
      sword._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      const res = throwItemAlongLine(p, dg, sword, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
      expect(res.consumed).toBe(true);
      expect(targetMon.hp).toBeLessThan(50);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // 回復薬擬態：敵は回復せず物理ダメージを受け、その後ひとくいばこが出現
    {
      const p = makePlayer({ x: 2, y: 5 });
      const targetMon = { id: "m-heal", name: "スライム", hp: 20, maxHp: 50, def: 0, x: 5, y: 5 };
      const dg = makeEmptyDg({ monsters: [targetMon] });
      const heal = { ...ITEMS.find((i) => i.effect === "heal"), value: 40, id: "heal-m" };
      heal._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      const res = throwItemAlongLine(p, dg, heal, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
      expect(res.consumed).toBe(true);
      expect(targetMon.hp).toBeLessThan(20);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // プレイヤーに命中（敵投擲）：回復薬・ヤバイ食料でも物理ダメージのみ受けて出現
    {
      const p = makePlayer({ x: 5, y: 5, hp: 50, maxHp: 100 });
      const shooter = { id: "m-sh", name: "ひょい河童", hp: 40, maxHp: 40, def: 0, x: 2, y: 5 };
      const dg = makeEmptyDg({ monsters: [shooter] });
      const yabai = { type: "food", name: "ヤバイ肉", value: 20, yabai: true, id: "yabai-m" };
      yabai._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      const res = throwItemAlongLine(shooter, dg, yabai, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
      expect(res.consumed).toBe(true);
      expect(res.hitPlayer).toBe(true);
      expect(p.hp).toBeLessThan(50);
      expect(p.hp).toBeGreaterThan(35); // ヤバイ追加ダメージ(15〜25)は出ない
      expect(p.poisonTurns || 0).toBe(0);
      expect(p.confusedTurns || 0).toBe(0);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // バリアがあれば物理ダメージは防ぐが、ひとくいばこは出現する
    {
      const p = makePlayer({ x: 2, y: 5 });
      const targetMon = { id: "m-bar", name: "スライム", hp: 30, maxHp: 30, def: 0, barrier: 1, x: 5, y: 5 };
      const dg = makeEmptyDg({ monsters: [targetMon] });
      const pot = { ...ITEMS.find((i) => i.effect === "poison"), id: "bar-m" };
      pot._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      throwItemAlongLine(p, dg, pot, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
      expect(targetMon.hp).toBe(30);
      expect(targetMon.barrier).toBe(0);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    }

    // 物理投擲ダメージで相手を倒しても、着弾位置付近にひとくいばこが出現する
    {
      const p = makePlayer({ x: 2, y: 5 });
      const weakMon = { id: "m-weak", name: "スライム", hp: 1, maxHp: 10, def: 0, exp: 5, x: 5, y: 5 };
      const dg = makeEmptyDg({ monsters: [weakMon] });
      const item = { type: "weapon", name: "鉄の剣", atk: 12, id: "kill-m" };
      item._hitokuibako = { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false };
      throwItemAlongLine(p, dg, item, 1, 0, 10, [], p, () => {}, { hitChance: 1 });
      expect(dg.monsters).not.toContain(weakMon);
      const spawned = dg.monsters.find((m) => m.baseKind === "hitokuibako");
      expect(spawned).toBeDefined();
      expect(spawned.x).toBe(5);
      expect(spawned.y).toBe(5);
    }

    // プレイヤーの手動投擲も共通の物理ダメージ処理を通る
    const useItemSrc = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    expect(useItemSrc).toContain("if (it._hitokuibako) {");
    expect(useItemSrc).toContain("applyHitokuibakoPhysicalHitToMonster");
    expect(useItemSrc).toContain("applyHitokuibakoPhysicalHitToPlayer");
  });

  it("拡散の大箱にひとくいばこを入れると部屋内全員に物理投擲ダメージだけ与えて消滅する", () => {
    const samples = [
      { ...ITEMS.find((i) => i.effect === "heal"), value: 40, id: "sc-heal" },
      { ...ITEMS.find((i) => i.type === "wand"), effect: "lightning", charges: 5, id: "sc-wand" },
      { ...POTS.find((x) => x.potEffect === "gunpowder"), id: "sc-gp", capacity: 3, contents: [] },
      { type: "food", name: "ヤバイ肉", value: 20, yabai: true, id: "sc-yabai" },
      { type: "arrow", name: "爆弾矢", atk: 6, bombArrow: true, count: 5, id: "sc-bomb" },
      { type: "weapon", name: "鉄の剣", atk: 12, plus: 2, id: "sc-wep" },
    ];
    for (const base of samples) {
      const mimic = { ...base, _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false } };
      const monIn = { id: "m-in", name: "スライム", hp: 50, maxHp: 50, def: 0, x: 4, y: 4 };
      const monOut = { id: "m-out", name: "別室の敵", hp: 50, maxHp: 50, def: 0, x: 18, y: 18 };
      const p = makePlayer({ x: 6, y: 6, hp: 50, maxHp: 100 });
      const bb = { kind: "scatter", name: "拡散の大箱", x: 5, y: 5, capacity: 3, contents: [] };
      const dg = makeEmptyDg({
        rooms: [{ x: 2, y: 2, w: 6, h: 6 }],
        monsters: [monIn, monOut],
        bigboxes: [bb],
      });
      const res = scatterHitokuibakoInRoom(bb, mimic, dg, p, [], () => {}, {});
      expect(res.monstersHit).toBe(1);
      expect(res.playerHit).toBe(true);
      expect(monIn.hp).toBeLessThan(50);
      expect(p.hp).toBeLessThan(50);
      expect(monOut.hp).toBe(50);
      expect(p.poisonTurns || 0).toBe(0);
      expect(p.confusedTurns || 0).toBe(0);
      expect(monIn.poisonTurns || 0).toBe(0);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
      expect(dg.bigboxes).toContain(bb);
    }

    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain("scatterHitokuibakoInRoom(bb, item, dg, p, ml, lu");
    expect(gameSrc).not.toContain('bb.kind === "scatter" || bb.kind === "trash"');
  });

  it("正体が判明したひとくいばこは偽装先の付帯情報・祝呪色・壺中身プレビューを隠し、専用説明文を表示する", () => {
    const labelOf = (it, opts = {}) => formatInventoryItem(it, {
      player: null,
      identified: new Set(["p:heal", "w:teleport", "o:none", "r:power_ring"]),
      displayName: (entry) => itemDisplayName(entry, {}, new Set(["p:heal", "w:teleport", "o:none", "r:power_ring"]), {}),
      getIdentKey: (entry) => entry.identKey ?? (entry.type === "potion" ? `p:${entry.effect}` : entry.type === "wand" ? `w:${entry.effect}` : entry.type === "pot" ? `o:${entry.potEffect}` : entry.type === "ring" ? `r:${entry.effect}` : null),
      weaponAbilities: [{ id: "flame", name: "炎" }],
      armorAbilities: [{ id: "dodge", name: "回避" }],
      potOccupancyCount: (pot) => pot.contents?.length || 0,
      getShopItemCharge: (entry) => entry.shopPrice,
      ...opts,
    });
    const asIdentified = (base, name = "ひとくいばこ", monLevel = 1) => ({
      ...base,
      fullIdent: true,
      bcKnown: true,
      _hitokuibako: { baseKind: "hitokuibako", monLevel, name, identified: true },
    });

    const cases = [
      asIdentified({ type: "weapon", name: "鉄の剣", atk: 5, plus: 3, blessed: true, abilities: ["flame"] }),
      asIdentified({ type: "armor", name: "革の鎧", def: 4, plus: -1, cursed: true, abilities: ["dodge"] }, "ミミック", 2),
      asIdentified({ type: "potion", name: "回復薬", effect: "heal", value: 40, blessed: true }),
      asIdentified({ type: "food", name: "パン", value: 30, cooked: false, rotten: true }),
      asIdentified({ type: "wand", name: "テレポートの杖", effect: "teleport", charges: 4, cursed: true }, "パンドラボックス", 3),
      asIdentified({ type: "pot", name: "保存の壺", potEffect: "none", capacity: 3, contents: [{ name: "回復薬" }] }),
      asIdentified({ ...makeArrow(5), blessed: true }),
      asIdentified({ type: "ring", name: "力の指輪", effect: "power_ring", plus: 2 }),
    ];

    for (const it of cases) {
      const expectedName = it._hitokuibako.name;
      expect(labelOf(it)).toBe(expectedName);
      expect(_itemPickupSuffix(it, new Set(["p:heal", "w:teleport", "o:none", "r:power_ring"]))).toBe("");
      expect(itemTextColor(it, new Set(["p:heal", "w:teleport", "o:none", "r:power_ring"]))).toBe("#ccc");
    }

    // 未払い商品なら未払表示と商品色は維持する
    const shopMimic = { ...cases[0], shopPrice: 500 };
    expect(labelOf(shopMimic)).toBe("ひとくいばこ 〔未払:500G〕");
    expect(itemTextColor(shopMimic, new Set())).toBe("#ff8844");

    // 未判明なら通常どおり偽装先の付帯情報を表示する（正体を漏らさない）
    const hiddenWeapon = {
      type: "weapon", name: "鉄の剣", atk: 5, plus: 3, blessed: true, bcKnown: true, fullIdent: true, abilities: ["flame"],
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    expect(labelOf(hiddenWeapon)).toContain("鉄の剣+3 (攻+8) [炎]");

    // 説明カードは専用説明文を使用し、壺中身プレビューも隠す
    expect(HITOKUIBAKO_DISGUISE_DESC).toContain("道具に化けている魔物");
    const modalsSrc = readFileSync(new URL("../GameModals.jsx", import.meta.url), "utf8");
    expect(modalsSrc).toContain("HITOKUIBAKO_DISGUISE_DESC");
    expect(modalsSrc).toContain("mobile && it.type === \"pot\" && !it._hitokuibako?.identified");
    expect(modalsSrc).toContain("!mobile && _selectedPot?.type === \"pot\" && !_selectedPot._hitokuibako?.identified");
  });

  it("ゴミ箱に入れたひとくいばこは出現せずアイテムのまま消滅する", () => {
    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain('} else if (bb.kind === "trash") {\n          /* ゴミ箱はアイテムのまま消滅し出現しない */\n          _wouldChange = false;');
  });

  it("ニトロ箱のひとくいばこは出現せずアイテムのまま爆発して消滅する", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100 });
    const mimic = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "nitro-mimic",
      name: "回復薬",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const bb = {
      id: "nitro-box-1",
      kind: "nitro",
      name: "ニトロ箱",
      x: 6,
      y: 5,
      capacity: 1,
      contents: [mimic],
    };
    dg.bigboxes.push(bb);
    const ml = [];

    expect(detonateNitroBox(bb, dg, p, ml, () => {})).toBe(true);
    expect(dg.bigboxes).not.toContain(bb);
    expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
    expect(ml.some((m) => m.includes("正体を現した"))).toBe(false);
    expect(ml.some((m) => m.includes("ニトロ箱が爆発した"))).toBe(true);
    expect(ml.some((m) => m.includes("ニトロ箱の爆発で消滅した"))).toBe(true);
  });

  it("合成獣にひとくいばこを投げ当てると入らず出現し、強化もされない", () => {
    const p = makePlayer({ x: 4, y: 5, actionTime: 0 });
    const dg = makeEmptyDg();
    const existingItem = { ...ITEMS.find((i) => i.type === "weapon"), id: "existing-sword" };
    const synth = {
      name: "合成獣",
      baseKind: "synthmonster",
      x: 6,
      y: 5,
      hp: 48,
      maxHp: 48,
      atk: 24,
      def: 8,
      speed: 0.5,
      synthBox: { kind: "synthesis", name: "合成獣", contents: [existingItem], capacity: 99, internalMonsterSynthesis: true },
    };
    dg.monsters.push(synth);
    const mimic = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "synth-mimic",
      name: "回復薬",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const ml = [];

    expect(absorbProjectileIntoMonster(synth, mimic, dg, p, ml, () => {})).toBe(true);
    expect(synth.synthBox.contents).toEqual([existingItem]);
    expect(synth.speed).toBe(0.5);
    expect(synth.atk).toBe(24);
    expect(synth._synthAtkBoost).toBeUndefined();
    expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
    expect(ml.some((m) => m.includes("飲み込んだ"))).toBe(false);
    expect(ml.some((m) => m.includes("ひとくいばこだった！"))).toBe(true);

    // 周囲が埋まって出現場所がない場合は正体判明済みで床に落ち、強化されない
    const dgBlocked = makeEmptyDg();
    for (let y = 2; y <= 10; y++) for (let x = 2; x <= 10; x++) dgBlocked.map[y][x] = T.WALL;
    dgBlocked.map[6][6] = T.FLOOR;
    const synth2 = { name: "合成獣", baseKind: "synthmonster", x: 6, y: 6, hp: 48, maxHp: 48, atk: 24, def: 8, speed: 0.5 };
    dgBlocked.monsters.push(synth2);
    const p2 = makePlayer({ x: 1, y: 1, actionTime: 0 });
    const mimic2 = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "synth-mimic-blocked",
      name: "回復薬",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const ml2 = [];

    expect(absorbProjectileIntoMonster(synth2, mimic2, dgBlocked, p2, ml2, () => {})).toBe(true);
    expect(synth2.synthBox).toBeUndefined();
    expect(synth2.speed).toBe(0.5);
    expect(synth2.atk).toBe(24);
    expect(synth2._synthAtkBoost).toBeUndefined();
    expect(mimic2._hitokuibako.identified).toBe(true);
    expect(dgBlocked.items).toContain(mimic2);
    expect(dgBlocked.monsters.filter((m) => m.baseKind === "hitokuibako")).toHaveLength(0);
    expect(ml2.some((m) => m.includes("出現場所がなかった"))).toBe(true);
  });

  it("軟化・穴掘りの杖で床の壺を壊しても中身のひとくいばこは化けたまま床に落ちる", () => {
    for (const eff of ["soften", "dig"]) {
      const p = makePlayer({ x: 4, y: 5, actionTime: 0 });
      const dg = makeEmptyDg();
      const insideMimic = {
        ...ITEMS.find((i) => i.effect === "heal"),
        id: `inside-${eff}`,
        name: "回復薬",
        _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
      };
      const pot = { ...makePot("floor"), potEffect: "none", capacity: 3, x: 6, y: 5, contents: [insideMimic] };
      dg.items.push(pot);
      const ml = [];
      applyWandEffect(eff, "item", pot, 1, 0, dg, p, ml, () => {});
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(false);
      expect(dg.items.some((i) => i === insideMimic && i._hitokuibako && !i._hitokuibako.identified)).toBe(true);
    }
  });

  it("容量0の祝呪付き壺擬態は呪いの壺・呪いの杖で出現せず、reducePotCapacity呼び出し元がhitokuibakoをガードする", () => {
    const mimicPot = {
      ...makePot("floor"),
      potEffect: "none",
      capacity: 0,
      blessed: true,
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, actionTime: 0 });
    p.inventory.push(mimicPot);
    const cursePot = { ...makePot("floor"), potEffect: "curse_pot", capacity: 3 };
    applyPotEffect(cursePot, mimicPot, [], null, dg, p);
    expect(dg.monsters).toHaveLength(0);
    expect(mimicPot._hitokuibako).toBeDefined();

    const dg2 = makeEmptyDg();
    const p2 = makePlayer({ x: 5, y: 5, actionTime: 0 });
    const floorMimicPot = {
      ...makePot("floor"),
      potEffect: "none",
      capacity: 0,
      x: 6,
      y: 5,
      cursed: true,
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    dg2.items.push(floorMimicPot);
    applyWandEffect("curse_wand", "item", floorMimicPot, 1, 0, dg2, p2, [], () => {});
    expect(dg2.monsters).toHaveLength(0);
    expect(dg2.items).toContain(floorMimicPot);

    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    const useActionsSrc = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    const wandsSrc = readFileSync(new URL("../wands.js", import.meta.url), "utf8");
    const itemsSrc = readFileSync(new URL("../items.js", import.meta.url), "utf8");
    const modalsSrc = readFileSync(new URL("../GameModals.jsx", import.meta.url), "utf8");
    const keySrc = readFileSync(new URL("../useKeyHandler.js", import.meta.url), "utf8");
    expect(gameSrc).toContain("!result.broken && !result.hitokuibako");
    expect(useActionsSrc).toContain("!result.broken && !result.hitokuibako");
    expect(itemsSrc).toContain("!result.broken && !result.hitokuibako");
    expect(wandsSrc).toContain("!_r.broken && !_r.hitokuibako");
    expect(wandsSrc).toContain("_r.broken || _r.hitokuibako");
    expect(modalsSrc).toContain("(result.broken || result.hitokuibako)");
    expect(keySrc).toContain("(result.broken || result.hitokuibako)");
  });

  it("投擲物・矢に化けたひとくいばこは投げる・束で投げる・射る時点で飛ばずに即出現する", () => {
    const useActionsSrc = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    const throwIdx = useActionsSrc.indexOf("const doThrow = useCallback(");
    const shootIdx = useActionsSrc.indexOf("const doShoot = useCallback(");
    expect(throwIdx).toBeGreaterThan(-1);
    expect(shootIdx).toBeGreaterThan(throwIdx);
    const throwBody = useActionsSrc.slice(throwIdx, shootIdx);
    expect(throwBody).toContain('if (_it?.type === "arrow" && _it?._hitokuibako)');
    expect(throwBody).toContain("revealHitokuibakoItem(dg, _it, p, ml, { beforeName: _beforeName });");
    const waveIdx = useActionsSrc.indexOf("const doWaveWand = useCallback(");
    const shootBody = useActionsSrc.slice(shootIdx, waveIdx);
    expect(shootBody).toContain("if (_it?._hitokuibako)");
    expect(shootBody).toContain("revealHitokuibakoItem(dg, _it, p, ml, { beforeName: _beforeName });");
    // 魔法の石専用の非吸収分岐が削除されている
    expect(useActionsSrc).not.toContain('} else if (it.type === "arrow" && it.magicStone) {');

    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain("if (item.type === 'arrow' && (actionFn === doShoot || actionFn === doThrow)) floorArrowRef.current = item;");
    expect(gameSrc).toContain('if (item.type === "arrow" && !throwModeRef.current && floorArrowRef.current === item && _p.arrow !== item)');
  });

  it("大箱の売却・変換・呪い複製消滅で中身のひとくいばこは出現せず中身ごと消滅する", () => {
    const modalsSrc = readFileSync(new URL("../GameModals.jsx", import.meta.url), "utf8");
    const keySrc = readFileSync(new URL("../useKeyHandler.js", import.meta.url), "utf8");
    expect(modalsSrc).not.toContain("_revealBbContents");
    expect(keySrc).not.toContain("_revealBbContents");
  });

  it("判明済みひとくいばこ出現時に名前重複メッセージが出ず、拡散時は正体→拡散→命中の順で出る", () => {
    // 判明済み・出現成功
    const p1 = makePlayer({ x: 5, y: 5, actionTime: 0 });
    const dg1 = makeEmptyDg();
    const known1 = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "known-msg-1",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: true },
    };
    p1.inventory.push(known1);
    const ml1 = [];
    expect(revealHitokuibakoItem(dg1, known1, p1, ml1, { beforeName: "ひとくいばこ" })).not.toBeNull();
    expect(ml1).toContain("ひとくいばこが正体を現した！");
    expect(ml1.some((m) => m.includes("ひとくいばこはひとくいばこだった"))).toBe(false);

    // 判明済み・出現場所なし
    const p2 = makePlayer({ x: 10, y: 10, actionTime: 0 });
    const dg2 = makeEmptyDg();
    for (let y = 6; y <= 14; y++) for (let x = 6; x <= 14; x++) dg2.map[y][x] = T.WALL;
    dg2.map[10][10] = T.FLOOR;
    const known2 = {
      ...ITEMS.find((i) => i.effect === "heal"),
      id: "known-msg-2",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: true },
    };
    p2.inventory.push(known2);
    const ml2 = [];
    expect(revealHitokuibakoItem(dg2, known2, p2, ml2, { beforeName: "ひとくいばこ" })).toBeNull();
    expect(ml2).toContain("ひとくいばこは出現場所がなかった！");

    // 拡散時（未判明）: 正体判明 → 拡散 → 敵命中 → プレイヤー命中
    const hidden = {
      ...ITEMS.find((i) => i.effect === "heal"),
      name: "回復薬",
      id: "sc-msg-hidden",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const monIn = { id: "m-sc", name: "スライム", hp: 50, maxHp: 50, def: 0, x: 4, y: 4 };
    const p3 = makePlayer({ x: 6, y: 6, hp: 50, maxHp: 100 });
    const bb = { kind: "scatter", name: "拡散の大箱", x: 5, y: 5, capacity: 3, contents: [] };
    const dg3 = makeEmptyDg({ rooms: [{ x: 2, y: 2, w: 6, h: 6 }], monsters: [monIn], bigboxes: [bb] });
    const ml3 = [];
    scatterHitokuibakoInRoom(bb, hidden, dg3, p3, ml3, () => {}, {});
    expect(ml3[0]).toBe("回復薬はひとくいばこだった！");
    expect(ml3[1]).toBe("ひとくいばこが部屋中に拡散した！");
    expect(ml3[2]).toMatch(/^ひとくいばこがスライムに命中！\d+ダメージ！$/);
    expect(ml3[3]).toMatch(/^ひとくいばこが.+に命中！\d+ダメージ！$/);

    // 拡散時（判明済み）: 重複の「ひとくいばこはひとくいばこだった！」を出さない
    const knownSc = {
      ...hidden,
      id: "sc-msg-known",
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: true },
    };
    const ml4 = [];
    scatterHitokuibakoInRoom(bb, knownSc, dg3, p3, ml4, () => {}, {});
    expect(ml4[0]).toBe("ひとくいばこが部屋中に拡散した！");
    expect(ml4.some((m) => m.includes("ひとくいばこはひとくいばこだった"))).toBe(false);
  });

  it("物知りの杖を振る処理と願いの全識別で偽装先キーを誤登録・誤削除しない", () => {
    const useActionsSrc = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    const sageIdx = useActionsSrc.indexOf("const _sageIdentItem = (gi) => {");
    expect(sageIdx).toBeGreaterThan(-1);
    const sageBody = useActionsSrc.slice(sageIdx, sageIdx + 1200);
    expect(sageBody).toContain("if (gi?._hitokuibako) {");
    expect(sageBody).toContain("identifyHitokuibakoItem(gi, _before)");

    const wishSrc = readFileSync(new URL("../wish.js", import.meta.url), "utf8");
    expect(wishSrc).toContain("if (item._hitokuibako) {\n            identifyHitokuibakoItem(item);\n            return;\n          }");
  });

  it("火薬壺・油系壺に化けたひとくいばこへの吸い出しは爆発や油飛散の前に出現する", () => {
    for (const [potEffect, blessed] of [["gunpowder", false], ["gunpowder", true], ["olive", false], ["mayonnaise", true]]) {
      const dg = makeEmptyDg();
      const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100, actionTime: 0 });
      const mimicPot = {
        ...makePot("floor"),
        potEffect,
        capacity: 3,
        contents: [],
        _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
      };
      p.inventory.push(mimicPot);
      const ml = [];
      extractPotContents(mimicPot, dg, 5, 5, p, ml, () => {}, blessed, false);
      expect(dg.monsters.some((m) => m.baseKind === "hitokuibako")).toBe(true);
      expect(p.inventory).not.toContain(mimicPot);
      expect(p.hp).toBe(100);
      expect(dg.oilyTiles || []).toHaveLength(0);
    }
  });

  it("死亡時全識別でひとくいばこの偽装先キーを永続識別へ誤登録しない", () => {
    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    const idx = gameSrc.indexOf("const identifyOnDeath = (item) => {");
    expect(idx).toBeGreaterThan(-1);
    const body = gameSrc.slice(idx, idx + 420);
    expect(body).toContain("if (item._hitokuibako) {");
    expect(body).toContain("identifyHitokuibakoItem(item);");
    expect(body).toContain("return;");
  });

  it("正体判明済みひとくいばこは足元説明を専用文にし、名付ける選択肢を表示しない", () => {
    const modalsSrc = readFileSync(new URL("../GameModals.jsx", import.meta.url), "utf8");
    const keySrc = readFileSync(new URL("../useKeyHandler.js", import.meta.url), "utf8");
    expect(modalsSrc).toContain('if (entry._hitokuibako?.identified) return HITOKUIBAKO_DISGUISE_DESC;');
    expect(modalsSrc).toContain("if (_nik && gs?.ident && !gs.ident.has(_nik) && !it._hitokuibako?.identified)");
    expect(keySrc).toContain("if (_nik && gs?.ident && !gs.ident.has(_nik) && !it._hitokuibako?.identified)");

    const knownPotItem = {
      ...ITEMS.find((i) => i.type === "potion" && i.effect === "heal"),
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: true },
    };
    const unknownPotItem = {
      ...ITEMS.find((i) => i.type === "potion" && i.effect === "heal"),
      _hitokuibako: { baseKind: "hitokuibako", monLevel: 1, name: "ひとくいばこ", identified: false },
    };
    const knownActs = getPotItemActions(knownPotItem, { ident: new Set() });
    const unknownActs = getPotItemActions(unknownPotItem, { ident: new Set() });
    expect(knownActs.some((a) => a.id === "nickname")).toBe(false);
    expect(unknownActs.some((a) => a.id === "nickname")).toBe(true);
  });

  it("拠点入口の色・モーダルクローズ・矢石拾得ログがひとくいばこに対応する", () => {
    const hubSrc = readFileSync(new URL("../HubScreen.jsx", import.meta.url), "utf8");
    expect(hubSrc).toContain('color: it._hitokuibako ? "#aaa" : (it.blessed ? "#ffd060" : it.cursed ? "#cc88ff" : "#aaa")');

    const gameSrc = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(gameSrc).toContain("setPriestMode(null);\n      setPriestMenuSel(0);\n      priestRef.current = null;");
    expect(gameSrc).toContain("revealHitokuibakoItem(_dg, pot, _p, _ml, { beforeName: dnameRef(pot) });\n      setShowInv(false);");
    expect(gameSrc).toContain("const _stoneLabel = it._hitokuibako?.identified");
    expect(gameSrc).toContain("const _arrowLabel = it._hitokuibako?.identified");
    expect(gameSrc).toContain("const _grStoneLabel = _grIt._hitokuibako?.identified");
    expect(gameSrc).toContain("const _grArrowLabel = _grIt._hitokuibako?.identified");
  });

  it("壁崩しの巻物で壁を壊した時も壁埋めアイテムを露出させる", () => {
    const useActionsSrc = readFileSync(new URL("../useItemActions.js", import.meta.url), "utf8");
    const matches = useActionsSrc.match(/if \(_wi\.x === _bx2 && _wi\.y === _by2 && _wi\.wallEmbedded\) uncoverWallEmbeddedItem\(_wi, dg, p\);/g) || [];
    expect(matches).toHaveLength(2);
  });
});

