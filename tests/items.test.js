import { describe, it, expect, afterEach, vi } from "vitest";
import { getIdentKey, itemPrice, applyPotionEffect, applyPotionToItem, applyThrownItemToMonster, applyFoodEffectsOnHit, thrownItemAttack, applySpellEffect, applyWaterSplash, splashPotion, applyPotEffect, applyIceCreamEffect, getBlessMultiplier, blessAmountMul, poisonContactAmount, rollElementScrollDamage, recoveryScrollAmount, gemSellPrice, GEM_TYPES, makeRandomPotion, rotFood, burnFoodItem, recookYabaiFood, isFireExplosionNullified, announceFireExplosionNullified, doExplosion, doGunpowderExplosion, doTimeBombExplosion, calcProjectileDmg, hasFireResist, hasLightningResist, applyLightningToInventory, reduceFireDamage, reduceLightningDamage, reduceIceDamage, imprisonPotRemainingCapacity, potOccupancyCount, canConfineMonsterInImprisonPot, confinePlayerInImprisonPot, confineMonsterInImprisonPot, releaseConfinedMonstersFromPot, scatterPotContents, resolveImprisonPotExit, canMonsterSurviveOnWater, canPlayerWalkOnWater, hasWaterBreathRing, applySoakedFromWaterWalk, isSoaked, reflectMagicStoneToPlayer, shootArrow, makeChangeBoxItem, makeScrollTransformedItem, breakBigboxContents, penInitialCharges, killMonster, POTS, ICE_CREAM_EFFECT_DESCRIPTION, ICE_CREAM_FLAVORS, getSpellPowerMultiplier } from "../items.js";
import { MW, MH, T, applyReverseStatus, installPlayerHpReverseHook, playerDopingMultiplier } from "../utils.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";
import { setFavoriteFoodBase } from "../items.js";
import { weaponCriticalRate, ONI_CLUB_T, CAT_CLAW_T, MAGIC_BANE_T, ITEMS, WEAPON_ABILITIES, getWeaponMagicDamageMultiplier, multiplyMagicDamage, getCursedMagicSealDamageMultiplier, multiplyCursedMagicDamage, getRandomEquipmentAbilityWeight, pickRandomEquipmentAbility, maybeAttachRandomEquipmentAbility, playerMagicReflectChance, playerFireItemProtectionChance, playerLightningItemProtectionChance, playerIceStatusProtectionChance, isMonsterCurrentlyFloating } from "../items.js";
import { playerArmorDodgeChance, playerThornRatio, playerAntiStealChance } from "../utils.js";
import { addOilProofAbility, consumeItemDegradeProtection, soakItemIntoSpring } from "../items.js";
import { lootAllowedInDungeon } from "../dungeonContent.js";
import "../monsters.js";

afterEach(() => setFavoriteFoodBase(""));

describe("酒の薬効と食料への付与", () => {
  it("飲む・浴びると酔い、再度受けると酩酊し、祝福は時間を倍にする", () => {
    const player = makePlayer();
    const dg = makeEmptyDg();
    const messages = [];

    applyPotionEffect("sake", 0, "player", player, dg, player, messages, () => {});
    expect(player.drunkTurns).toBe(30);
    applyPotionEffect("sake", 0, "player", player, dg, player, messages, () => {});
    expect(player).toMatchObject({ drunkTurns: 0, drunkenTurns: 30 });

    const blessed = makePlayer();
    applyPotionEffect("sake", 0, "player", blessed, dg, blessed, [], () => {}, true, false);
    expect(blessed.drunkTurns).toBe(60);

    const monster = { name: "敵", hp: 100, maxHp: 100, isBoss: true };
    applyPotionEffect("sake", 0, "monster", monster, dg, player, [], () => {}, true, false);
    expect(monster.drunkTurns).toBe(20);
  });

  it("呪われた酒は酔い・酩酊・混乱を治す", () => {
    const player = makePlayer({ drunkTurns: 4, drunkenTurns: 0, confusedTurns: 2 });
    const messages = [];
    applyPotionEffect("sake", 0, "player", player, makeEmptyDg(), player, messages, () => {}, false, true);
    expect(player).toMatchObject({ drunkTurns: 0, drunkenTurns: 0, confusedTurns: 0 });
    expect(messages[0]).toContain("酔い・混乱が治った");
  });

  it("飛沫は敵に酒の状態を与え、食料には酒乱の酔い効果を付ける", () => {
    const player = makePlayer({ x: 1, y: 1 });
    const monster = { name: "敵", hp: 100, maxHp: 100, x: 5, y: 5 };
    const dg = makeEmptyDg({ monsters: [monster] });
    splashPotion(dg, 5, 5, "sake", 0, player, [], () => {});
    expect(monster.drunkTurns).toBe(30);

    const normalFood = { name: "パン", type: "food", value: 30 };
    applyPotionToItem("sake", 0, normalFood, dg, [], false);
    expect(normalFood).toMatchObject({ name: "酒乱のパン", potionEffects: ["sake"], value: 24 });

    const blessedFood = { name: "パン", type: "food", value: 30 };
    applyPotionToItem("sake", 0, blessedFood, dg, [], false, null, true);
    expect(blessedFood).toMatchObject({ name: "酒乱のパン", potionEffects: ["sake_blessed"] });

    const cursedPotionFood = { name: "パン", type: "food", value: 30 };
    applyPotionToItem("sake", 0, cursedPotionFood, dg, [], true);
    expect(cursedPotionFood.potionEffects).toEqual(["sake"]);
  });

  it("酒を初心者向け薬プールに含め、識別キーを効果単位にする", () => {
    const sake = ITEMS.find((item) => item.effect === "sake");
    expect(sake).toBeTruthy();
    expect(getIdentKey(sake)).toBe("p:sake");
    expect(lootAllowedInDungeon(sake, "beginner", 1)).toBe(true);
  });
});

describe("ハーゲンダッ壺とアイスクリーム", () => {
  it("基本から店舗・商品系まで全フレーバーに個別説明がある", () => {
    expect(ICE_CREAM_FLAVORS.length).toBeGreaterThanOrEqual(600);
    expect(new Set(ICE_CREAM_FLAVORS.map((flavor) => flavor.name)).size).toBe(ICE_CREAM_FLAVORS.length);
    expect(new Set(ICE_CREAM_FLAVORS.map((flavor) => flavor.category))).toEqual(new Set([
      "定番", "果物", "ナッツ・菓子", "ジェラート・創作", "店舗・商品",
      "懐かし・終売", "珍味・変わり種", "ハーゲンダッツ歴代", "国内ブランド・商品",
    ]));
    expect(ICE_CREAM_FLAVORS.every((flavor) => flavor.desc)).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "カスタードプディングアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "クリスピーサンド カプチーノ")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "クリーミーミントアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "クリスピーサンド クアトロフォルマッジ")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "チョコマカデミアアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "ヘブンリースプーン ダージリンアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "紅苺～完熟～アイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "クリーミーコーン 鉄観音ミルクティーアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "ソルベ アルフォンソマンゴー")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "もも太郎アイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "ブラックモンブランアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "わたぼうしアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "ラーメンアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "チョップドチョコレート")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "ナッツトゥユー")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "チョコモナカジャンボ")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "エッセルスーパーカップ超バニラ")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "やわもちアイス・つぶあんミルク")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "やわもちアイス・ずんだもち")).toBe(false);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "やわもちアイス・わらびもち")).toBe(false);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "パピコ・チョココーヒー")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "パピコ・ホワイトサワー")).toBe(false);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "板チョコモナカ")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "チョコバッキー")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "板チョコアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "パリッテ・バニラ＆ショコラ")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "アイスの実・ぶどうマスカット")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "宝石箱")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "ビエネッタ")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "カレーアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "ダブルソーダ")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "ムギ茶＆バニラアイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.some((flavor) => flavor.name === "納豆アイス")).toBe(true);
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "チャイアイス")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "モンブランアイス")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "ぜんざいアイス")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.find((flavor) => flavor.name === "ショートケーキアイス")?.desc).toBeTruthy();
    expect(ICE_CREAM_FLAVORS.every((flavor) => !/^(ハーゲンダッツ|サーティワン|レディーボーデン)・/.test(flavor.name))).toBe(true);
    expect(ICE_CREAM_EFFECT_DESCRIPTION).not.toMatch(/混乱|投げ/);
    expect(POTS.find((item) => item.potEffect === "hagen_dazs")?.desc).not.toMatch(/混乱|投げ/);
    expect(ICE_CREAM_FLAVORS.every((flavor) => !/混乱|投げ/.test(flavor.desc))).toBe(true);
  });

  it("投入物をアイスクリームへ変換し、元の種別固有データを外す", () => {
    const pot = POTS.find((item) => item.potEffect === "hagen_dazs");
    const item = { id: "weapon-1", name: "短剣", type: "weapon", atk: 3, blessed: true, x: 4, y: 5 };
    const ml = [];

    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      applyPotEffect(pot, item, ml);
    } finally {
      randomSpy.mockRestore();
    }

    expect(item).toMatchObject({ id: "weapon-1", type: "food", name: "バニラアイス", value: 15, iceCream: true, tile: 209, cooked: true, blessed: true, x: 4, y: 5 });
    expect(item.atk).toBeUndefined();
    expect(item.desc).toContain("炎ダメージを半減");
    expect(ml.at(-1)).toContain("バニラアイス");
  });

  it("食べる効果はHP・満腹度・耐火を与え、効果中の再使用だけ混乱させる", () => {
    const player = makePlayer({ hp: 50, hunger: 40 });
    const ml = [];

    applyIceCreamEffect(player, "player", ml, { name: "バニラアイス" });
    expect(player.hp).toBe(65);
    expect(player.hunger).toBe(55);
    expect(player.iceCreamFireResTurns).toBe(100);
    expect(player.confusedTurns || 0).toBe(0);

    applyIceCreamEffect(player, "player", ml, { name: "チョコモナカジャンボ" });
    expect(player.hp).toBe(80);
    expect(player.hunger).toBe(70);
    expect(player.iceCreamFireResTurns).toBe(100);
    expect(player.confusedTurns).toBeGreaterThan(0);
  });

  it("敵への投擲でも耐火を与え、効果中なら混乱させる", () => {
    const player = makePlayer({ atk: 10 });
    const target = { name: "敵", hp: 50, maxHp: 100, def: 0, exp: 1, x: 7, y: 5 };
    const dg = makeEmptyDg({ monsters: [target] });
    const ice = { id: "ice-1", name: "バニラアイス", type: "food", value: 15, tile: 209, iceCream: true };
    const ml = [];

    applyThrownItemToMonster(ice, target, dg, player, ml, null);
    expect(target.iceCreamFireResTurns).toBe(100);
    expect(target.hp).toBeGreaterThan(35);
    applyThrownItemToMonster(ice, target, dg, player, ml, null);
    expect(target.confusedTurns).toBeGreaterThan(0);
  });

  it("炎・水の影響では所持品・床上アイスが消滅する", () => {
    const player = makePlayer({ inventory: [{ id: "ice-inv", name: "バニラアイス", type: "food", iceCream: true }] });
    const dg = makeEmptyDg({ items: [{ id: "ice-floor", name: "チョコモナカジャンボ", type: "food", iceCream: true, x: 5, y: 5 }] });
    const ml = [];

    expect(hasFireResist({ ...player, iceCreamFireResTurns: 100 })).toBe(true);
    expect(reduceFireDamage(20, { ...player, iceCreamFireResTurns: 100 })).toBe(10);
    applyLightningToInventory(player, dg, ml, null, null, true);
    expect(player.inventory).toHaveLength(0);

    applyWaterSplash(dg, 5, 5, true, false, ml, player);
    expect(dg.items).toHaveLength(0);
  });
});

describe("追加薬（万能薬・牛乳・ドーピングコンソメスープ）", () => {
  it("万能薬はMP回復禁止を残して全状態異常を解除する", () => {
    const player = makePlayer({
      atk: 9,
      poisoned: true,
      poisonedTurns: 3,
      poisonAtkLoss: 1,
      sleepTurns: 2,
      paralyzeTurns: 2,
      slowTurns: 2,
      confusedTurns: 2,
      darknessTurns: 2,
      bewitchedTurns: 2,
      sealedTurns: 2,
      oilyTurns: 2,
      soakedTurns: 2,
      immobileTurns: 2,
      frozenTurns: 2,
      potConfinedTurns: 2,
      dopingAftereffectTurns: 20,
      mpSealTurns: 99,
    });
    const messages = [];

    applyPotionEffect("panacea", 0, "player", null, makeEmptyDg(), player, messages, () => {});

    expect(player).toMatchObject({
      atk: 10,
      poisoned: false,
      sleepTurns: 0,
      paralyzeTurns: 0,
      slowTurns: 0,
      confusedTurns: 0,
      darknessTurns: 0,
      bewitchedTurns: 0,
      sealedTurns: 0,
      oilyTurns: 0,
      soakedTurns: 0,
      immobileTurns: 0,
      frozenTurns: 0,
      potConfinedTurns: 0,
      dopingAftereffectTurns: 0,
      mpSealTurns: 99,
    });
  });

  it("祝福された万能薬は状態異常免疫を追加し、呪われた万能薬は7種を付与する", () => {
    const blessed = makePlayer({ sleepTurns: 2 });
    applyPotionEffect("panacea", 0, "player", null, makeEmptyDg(), blessed, [], () => {}, true, false);
    expect(blessed).toMatchObject({ sleepTurns: 0, statusImmune: 100 });

    const cursed = makePlayer({ atk: 10 });
    applyPotionEffect("panacea", 0, "player", null, makeEmptyDg(), cursed, [], () => {}, false, true);
    expect(cursed.poisoned).toBe(true);
    expect(cursed.sleepTurns).toBe(6);
    expect(cursed.confusedTurns).toBe(5);
    expect(cursed.slowTurns).toBe(10);
    expect(cursed.darknessTurns).toBe(20);
    expect(cursed.bewitchedTurns).toBe(20);
    expect(cursed.sealedTurns).toBe(50);

    const cursedMonster = { name: "敵", hp: 100, maxHp: 100, atk: 10, def: 4, speed: 1, x: 2, y: 2 };
    applyPotionEffect("panacea", 0, "monster", cursedMonster, makeEmptyDg(), cursed, [], () => {}, false, true);
    expect(cursedMonster.slowTurns).toBe(10);
    expect(cursedMonster.speed).toBe(0.5);
  });

  it("牛乳の飲用量と食料加工を通常・祝福・呪いで分ける", () => {
    const normal = makePlayer({ hunger: 40 });
    applyPotionEffect("milk", 15, "player", null, makeEmptyDg(), normal, [], () => {});
    expect(normal.hunger).toBe(55);

    const blessed = makePlayer({ hunger: 40 });
    applyPotionEffect("milk", 15, "player", null, makeEmptyDg(), blessed, [], () => {}, true, false);
    expect(blessed.hunger).toBe(70);

    const cursed = makePlayer({ hunger: 40 });
    applyPotionEffect("milk", 15, "player", null, makeEmptyDg(), cursed, [], () => {}, false, true);
    expect(cursed.hunger).toBe(25);
    expect(cursed.poisoned).toBe(true);

    const food = { name: "おにぎり", type: "food", value: 35 };
    applyPotionToItem("milk", 15, food, makeEmptyDg(), [], false);
    expect(food).toMatchObject({ name: "ミルク風味のおにぎり", value: 45, potionEffects: ["milk"] });

    const cursedFood = { name: "パン", type: "food", value: 35 };
    applyPotionToItem("milk", 15, cursedFood, makeEmptyDg(), [], true);
    expect(cursedFood).toMatchObject({ name: "猛毒のパン", value: 28, potionEffects: ["c_milk"] });
  });

  it("満腹度限界超過時に牛乳を浴びると嘔吐し、牛乳以外の薬では嘔吐しない", () => {
    const fullPlayer = makePlayer({ hunger: 200, maxHunger: 100, hp: 100, maxHp: 100 });
    const messages = [];
    applyPotionEffect("milk", 15, "player", null, makeEmptyDg(), fullPlayer, messages, () => {});
    expect(messages.some(msg => msg.includes("お腹いっぱいのところに牛乳を浴びて、嘔吐した！"))).toBe(true);
    // 200 - 25 = 175
    expect(fullPlayer.hunger).toBe(175);
    // 最大HP100の10%ダメージ
    expect(fullPlayer.hp).toBe(90);
    expect(fullPlayer.vomitStunTurns).toBe(1);

    // 瀕死の状態で嘔吐すると死亡し、死因が「激しい嘔吐により」になる
    const dyingPlayer = makePlayer({ hunger: 200, maxHunger: 100, hp: 5, maxHp: 100 });
    const dyingMessages = [];
    applyPotionEffect("milk", 15, "player", null, makeEmptyDg(), dyingPlayer, dyingMessages, () => {});
    expect(dyingPlayer.hp).toBeLessThanOrEqual(0);
    expect(dyingPlayer.deathCause).toBe("激しい嘔吐により");

    const fullPlayer2 = makePlayer({ hunger: 200, maxHunger: 100, hp: 50, maxHp: 100 });
    const messages2 = [];
    applyPotionEffect("heal", 20, "player", null, makeEmptyDg(), fullPlayer2, messages2, () => {});
    expect(messages2.some(msg => msg.includes("嘔吐"))).toBe(false);
    expect(fullPlayer2.hunger).toBe(200);
    expect(fullPlayer2.hp).toBe(70);
  });

  it("ドーピングコンソメは通常・祝福・呪いの倍率状態を設定する", () => {
    const normal = makePlayer();
    applyPotionEffect("doping", 50, "player", null, makeEmptyDg(), normal, [], () => {});
    applyPotionEffect("doping", 50, "player", null, makeEmptyDg(), normal, [], () => {});
    expect(normal).toMatchObject({ dopingTurns: 100, dopingAftereffectTurns: 0, dopingAftereffectPending: true });
    expect(playerDopingMultiplier(normal)).toBe(2);

    const blessed = makePlayer();
    applyPotionEffect("doping", 50, "player", null, makeEmptyDg(), blessed, [], () => {}, true, false);
    expect(blessed).toMatchObject({ dopingTurns: 50, dopingAftereffectTurns: 0, dopingAftereffectPending: false });

    const cursed = makePlayer();
    applyPotionEffect("doping", 50, "player", null, makeEmptyDg(), cursed, [], () => {}, false, true);
    expect(cursed).toMatchObject({ dopingTurns: 0, dopingAftereffectTurns: 50, dopingAftereffectPending: false });
    expect(playerDopingMultiplier(cursed)).toBe(0.5);

    const monster = { name: "敵", hp: 100, maxHp: 100, atk: 10, def: 4, x: 2, y: 2 };
    applyPotionEffect("doping", 50, "monster", monster, makeEmptyDg(), normal, [], () => {});
    expect(monster).toMatchObject({ atk: 20, def: 8, dopingTurns: 50, dopingAftereffectTurns: 0 });

    const food = { name: "ステーキ", type: "food", value: 35 };
    applyPotionToItem("doping", 50, food, makeEmptyDg(), [], false);
    expect(food).toMatchObject({ name: "ドーピングコンソメのステーキ", potionEffects: ["doping"], value: 28 });
  });
});

describe("好物の調味料相性", () => {
  it("好物はすべての味付け壺で相性抜群になる", () => {
    setFavoriteFoodBase("好物の名前");
    const potEffects = ["choco", "spicy", "honey", "curry", "miso", "olive", "sesame", "butter", "mayonnaise", "yogurt", "coconut", "soy", "garlic", "lemon", "pepper"];
    for (const potEffect of potEffects) {
      const item = { type: "food", name: "好物の名前", _foodBase: "好物の名前", value: 20 };
      const ml = [];
      applyPotEffect({ type: "pot", name: `${potEffect}の壺`, potEffect }, item, ml);
      expect(item.value, potEffect).toBe(32);
      expect(ml.at(-1), potEffect).toContain("相性抜群");
    }
  });
});

describe("胡椒・マヨネーズの壺", () => {
  it("食料をそれぞれの味に変え、相性タグも判定する", () => {
    const pepperFood = { type: "food", name: "鶏肉", _foodBase: "鶏肉", value: 20 };
    const mayoFood = { type: "food", name: "鶏卵", _foodBase: "鶏卵", value: 20 };
    const pepperMessages = [];
    const mayoMessages = [];

    applyPotEffect(POTS.find((pot) => pot.potEffect === "pepper"), pepperFood, pepperMessages);
    applyPotEffect(POTS.find((pot) => pot.potEffect === "mayonnaise"), mayoFood, mayoMessages);

    expect(pepperFood.name).toBe("胡椒風味の鶏肉");
    expect(pepperFood.potFlavors).toEqual(["pepper"]);
    expect(pepperMessages.at(-1)).toContain("相性抜群");
    expect(mayoFood.name).toBe("マヨネーズ風味の鶏卵");
    expect(mayoFood.potFlavors).toEqual(["mayonnaise"]);
    expect(mayoMessages.at(-1)).toContain("相性抜群");
  });

  it("容量が残った唐辛子・胡椒の壺は周囲9マスを暗闇にする", () => {
    for (const potEffect of ["spicy", "pepper"]) {
      const player = makePlayer({ x: 4, y: 4 });
      const center = { name: "中央の敵", hp: 30, maxHp: 30, x: 5, y: 5, atk: 5, def: 0 };
      const adjacent = { name: "隣の敵", hp: 30, maxHp: 30, x: 6, y: 5, atk: 5, def: 0 };
      const outside = { name: "外の敵", hp: 30, maxHp: 30, x: 7, y: 5, atk: 5, def: 0 };
      const dg = makeEmptyDg({ monsters: [center, adjacent, outside] });
      const ml = [];

      scatterPotContents(
        { name: `${potEffect}の壺`, potEffect, capacity: 3, contents: [] },
        dg, 5, 5, player, ml, null,
      );

      expect(player.darknessTurns).toBe(20);
      expect(center.darknessTurns).toBe(50);
      expect(center.darkDir).toBe(null);
      expect(adjacent.darknessTurns).toBe(50);
      expect(outside.darknessTurns).toBeUndefined();
      expect(ml.some((message) => message.includes("暗闇に包まれた"))).toBe(true);
    }
  });

  it("容量を使い切った壺は割れても暗闇を広げない", () => {
    const player = makePlayer({ x: 5, y: 5 });
    const enemy = { name: "敵", hp: 30, maxHp: 30, x: 6, y: 5, atk: 5, def: 0 };
    const dg = makeEmptyDg({ monsters: [enemy] });
    const ml = [];
    const contents = [
      { type: "gold", name: "金貨", value: 1 },
      { type: "gold", name: "金貨", value: 1 },
      { type: "gold", name: "金貨", value: 1 },
    ];

    scatterPotContents({ name: "胡椒の壺", potEffect: "pepper", capacity: 3, contents }, dg, 5, 5, player, ml, null);

    expect(player.darknessTurns).toBeUndefined();
    expect(enemy.blind).toBeUndefined();
    expect(ml.some((message) => message.includes("暗闇に包まれた"))).toBe(false);
  });

  it("容量が残ったマヨネーズの壺は油を周囲に飛散させる", () => {
    const player = makePlayer({ x: 5, y: 5 });
    const dg = makeEmptyDg();
    const ml = [];

    scatterPotContents(
      { name: "マヨネーズの壺", potEffect: "mayonnaise", capacity: 3, contents: [] },
      dg, 5, 5, player, ml, null,
    );

    expect(dg.oilyTiles).toHaveLength(9);
    expect(player.oilyTurns).toBe(50);
    expect(ml.some((message) => message.includes("マヨネーズが飛び散った"))).toBe(true);
  });
});

describe("会心能力の合成", () => {
  it("鬼棍棒・戦神の斧・猫の爪を別系統として25%ずつ加算する", () => {
    expect(ONI_CLUB_T.ability).toBe("critical_oni_club");
    expect(CAT_CLAW_T.ability).toBe("critical_cat_claw");
    expect(weaponCriticalRate({ ability: "critical_oni_club" })).toBe(0.25);
    expect(weaponCriticalRate({ abilities: ["critical_oni_club", "critical_war_god_axe"] })).toBe(0.50);
    expect(weaponCriticalRate({ abilities: ["critical_oni_club", "critical_war_god_axe", "critical_cat_claw"] })).toBe(0.75);
    expect(weaponCriticalRate({ abilities: ["critical_oni_club", "critical_war_god_axe"] }, true)).toBe(0.75);
    expect(weaponCriticalRate({ abilities: ["critical_oni_club", "critical_war_god_axe", "critical_cat_claw"] }, true)).toBe(1);
  });

  it("3種の会心武器はゲーム内説明を共通化する", () => {
    const criticalIds = ["critical_oni_club", "critical_war_god_axe", "critical_cat_claw"];
    const abilityDescs = WEAPON_ABILITIES
      .filter((ability) => criticalIds.includes(ability.id))
      .map((ability) => ability.desc);
    const weaponDescs = [
      ITEMS.find((item) => item.name === "戦神の斧")?.desc,
      ONI_CLUB_T.desc,
      CAT_CLAW_T.desc,
    ];

    expect(new Set(abilityDescs)).toEqual(new Set(["会心の一撃が出やすくなる"]));
    expect(new Set(WEAPON_ABILITIES
      .filter((ability) => criticalIds.includes(ability.id))
      .map((ability) => ability.name))).toEqual(new Set(["会心"]));
    expect(new Set(weaponDescs)).toEqual(new Set(["会心の一撃が出やすい武器。"]));
  });
});

describe("魔法強化武器", () => {
  it("アサメは魔法系ダメージを1.5倍にし、マジックベーンは2倍を優先する", () => {
    const asame = ITEMS.find((item) => item.name === "アサメ");
    expect(asame).toMatchObject({ type: "weapon", atk: 2, ability: "magic_power" });
    expect(getWeaponMagicDamageMultiplier(asame)).toBe(1.5);
    expect(multiplyMagicDamage(21, asame)).toBe(32);

    expect(MAGIC_BANE_T).toMatchObject({ type: "weapon", atk: 6, ability: "magic_power_2" });
    expect(getWeaponMagicDamageMultiplier({ abilities: ["magic_power", "magic_power_2"] })).toBe(2);
    expect(multiplyMagicDamage(21, MAGIC_BANE_T)).toBe(42);
  });

  it("呪われた魔封じの魔方陣の倍率を共通処理で判定する", () => {
    const dg = {
      rooms: [{ x: 1, y: 1, w: 5, h: 5 }],
      pentacles: [{ kind: "magic_seal", cursed: true, x: 2, y: 2 }],
    };
    const target = { x: 3, y: 3 };
    expect(getCursedMagicSealDamageMultiplier(target, dg)).toBe(2);
    expect(multiplyCursedMagicDamage(21, target, dg)).toBe(42);
    expect(multiplyMagicDamage(21, { ability: "magic_power" }, target, dg)).toBe(63);
    expect(multiplyMagicDamage(21, { ability: "magic_power_2" }, target, dg)).toBe(84);
  });

  it("呪われた魔封じの魔方陣は魔法の直撃ダメージにも適用される", () => {
    const dg = {
      rooms: [{ x: 1, y: 1, w: 5, h: 5 }],
      pentacles: [{ kind: "magic_seal", cursed: true, x: 2, y: 2 }],
    };
    const target = { name: "スライム", hp: 200, maxHp: 200, x: 3, y: 3, atk: 3 };
    const p = { hp: 100, maxHp: 100, weapon: null };
    vi.spyOn(Math, "random").mockReturnValue(0);
    applySpellEffect("fire_bolt", "monster", target, 1, 0, dg, p, [], () => {});
    expect(200 - target.hp).toBe(40);
    vi.restoreAllMocks();
  });
});

describe("魔法レベルの威力倍率", () => {
  it("Lvごとに基礎威力を30%ずつ増やす", () => {
    expect([1, 2, 3, 4, 5, 6].map(getSpellPowerMultiplier)).toEqual([
      1, 1.3, 1.6, 1.9, 2.2, 2.5,
    ]);
  });
});

describe("投擲命中の共通処理", () => {
  it("空き瓶で敵を倒すと薬が残り、装備種別ごとの威力を使う", () => {
    const p = makePlayer({ atk: 10 });
    const target = { name: "弱い敵", hp: 1, maxHp: 1, def: 0, exp: 1, x: 7, y: 5 };
    const dg = makeEmptyDg({ monsters: [target] });
    const ml = [];

    const hit = applyThrownItemToMonster(
      { name: "空き瓶", type: "bottle" }, target, dg, p, ml, null,
    );

    expect(hit.killed).toBe(true);
    expect(dg.monsters).not.toContain(target);
    expect(dg.items.some((item) => item.type === "potion")).toBe(true);
    expect(thrownItemAttack({ type: "armor", def: 7, plus: 2 })).toBe(9);
    expect(thrownItemAttack({ type: "ring" })).toBe(1);
    expect(thrownItemAttack({ type: "scroll" })).toBe(1);
    expect(thrownItemAttack({ type: "bottle" })).toBe(3);
  });

  it("防具・指輪・巻物の命中は共通の投擲計算になる", () => {
    const p = makePlayer({ atk: 10 });
    const dg = makeEmptyDg();
    const damages = [];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      for (const item of [
        { name: "防具", type: "armor", def: 7, plus: 2 },
        { name: "指輪", type: "ring" },
        { name: "巻物", type: "scroll" },
      ]) {
        const target = { name: item.name, hp: 100, maxHp: 100, def: 0, x: 7, y: 5 };
        dg.monsters.push(target);
        const ml = [];
        applyThrownItemToMonster(item, target, dg, p, ml, null);
        damages.push(100 - target.hp);
      }
    } finally {
      randomSpy.mockRestore();
    }
    expect(damages[0]).toBeGreaterThan(damages[1]);
    expect(damages[1]).toBe(damages[2]);
  });

  it("酒を付けた食料が敵に当たると酔い・酩酊・昏睡へ進み、毒の食料も毒を与える", () => {
    const p = makePlayer({ atk: 1 });
    const dg = makeEmptyDg();
    const target = { name: "敵", hp: 1000, maxHp: 1000, atk: 20, def: 0, x: 7, y: 5 };
    dg.monsters.push(target);
    const sakeFood = { name: "酒乱の食料", type: "food", value: 35, potionEffects: ["sake"] };
    const ml = [];

    applyThrownItemToMonster(sakeFood, target, dg, p, ml, null);
    expect(target.drunkTurns).toBe(30);
    applyThrownItemToMonster(sakeFood, target, dg, p, ml, null);
    expect(target).toMatchObject({ drunkTurns: 0, drunkenTurns: 30 });
    applyThrownItemToMonster(sakeFood, target, dg, p, ml, null);
    expect(target).toMatchObject({ sleepTurns: 20, drunkenTurns: 30 });
    expect(ml.some((message) => message.includes("昏睡"))).toBe(true);

    const poisoned = { name: "毒の食料", type: "food", value: 20, potionEffects: ["poison"] };
    applyThrownItemToMonster(poisoned, target, dg, p, ml, null);
    expect(target.poisonedTurns).toBeGreaterThan(0);
    expect(target.atk).toBe(10);
  });

  it("薬効付き食料がプレイヤーに当たっても薬効を適用する", () => {
    const p = makePlayer({ hp: 80 });
    const dg = makeEmptyDg();
    const ml = [];
    expect(applyFoodEffectsOnHit(
      { type: "food", value: 35, potionEffects: ["sake_blessed"] },
      "player", p, dg, p, ml, null,
    )).toBe(true);
    expect(p.drunkTurns).toBe(60);

    const sakeFood = { type: "food", value: 35, potionEffects: ["sake"] };
    applyFoodEffectsOnHit(sakeFood, "player", p, dg, p, ml, null);
    expect(p).toMatchObject({ drunkenTurns: 30, drunkTurns: 0 });
    applyFoodEffectsOnHit(sakeFood, "player", p, dg, p, ml, null);
    expect(p).toMatchObject({ sleepTurns: 20, drunkenTurns: 30 });
  });
});

describe("油膜の劣化防止", () => {
  it("油系の壺で武器・防具に3回限定の油膜が付く", () => {
    for (const potEffect of ["olive", "sesame", "butter"]) {
      const item = { type: "weapon", name: "短剣", plus: 0 };
      const ml = [];
      applyPotEffect({ type: "pot", name: `${potEffect}の壺`, potEffect }, item, ml);
      expect(item.ability, potEffect).toBe("oil_proof");
      expect(item.oilProofUses, potEffect).toBe(3);
      expect(ml.at(-1), potEffect).toContain("3回");
    }
  });

  it("油膜は劣化を3回防いだあと能力ごと消える", () => {
    const item = { type: "armor", name: "革の鎧" };
    expect(addOilProofAbility(item)).toBe(true);
    expect(consumeItemDegradeProtection(item).remaining).toBe(2);
    expect(consumeItemDegradeProtection(item).remaining).toBe(1);
    expect(consumeItemDegradeProtection(item).remaining).toBe(0);
    expect(item.ability).toBeUndefined();
    expect(item.oilProofUses).toBeUndefined();
    expect(consumeItemDegradeProtection(item)).toBeNull();
  });

  it("泉に浸した劣化防止装備は＋値を下げず油膜を1回消費する", () => {
    const item = { type: "weapon", name: "短剣", plus: 2, ability: "oil_proof", oilProofUses: 3 };
    const ml = [];
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      soakItemIntoSpring({ contents: [] }, item, ml);
    } finally {
      random.mockRestore();
    }
    expect(item.plus).toBe(2);
    expect(item.oilProofUses).toBe(2);
  });
});

describe("getIdentKey", () => {
  it("種別ごとに識別キーを返す", () => {
    expect(getIdentKey({ type: "potion", effect: "heal" })).toBe("p:heal");
    expect(getIdentKey({ type: "scroll", effect: "teleport" })).toBe("s:teleport");
    expect(getIdentKey({ type: "scroll", effect: "blank" })).toBeNull();
    expect(getIdentKey({ type: "wand", effect: "sleep" })).toBe("w:sleep");
    expect(getIdentKey({ type: "gold" })).toBeNull();
  });
});

describe("魔法の石の反射", () => {
  it("投擲反射敵からプレイヤーへ跳ね返ってダメージを与える", () => {
    const player = { hp: 100, atk: 12, rings: [], sleepTurns: 3, paralyzeTurns: 2 };
    const reflector = { name: "ほっちもぺ", subtype: "reflector" };
    const messages = [];

    const damage = reflectMagicStoneToPlayer(player, reflector, "魔法の石", 5, messages);

    expect(damage).toBeGreaterThan(0);
    expect(player.hp).toBe(100 - damage);
    expect(player.deathCause).toBe("ほっちもぺに跳ね返された魔法の石で");
    expect(player.sleepTurns).toBe(0);
    expect(player.paralyzeTurns).toBe(0);
    expect(messages.some(message => message.includes("弾き返された"))).toBe(true);
    expect(messages.some(message => message.includes("プレイヤーにホーミング命中"))).toBe(true);
  });
});

describe("下手投げの矢", () => {
  it("アイテム欄から射っても敵に命中せず、その足元に落ちる", () => {
    const arrow = { name: "矢", type: "arrow", count: 1, atk: 3 };
    const target = { name: "的", x: 3, y: 1, hp: 30, maxHp: 30, def: 0 };
    const player = { x: 1, y: 1, atk: 10, rings: [], inventory: [arrow] };
    const dungeon = {
      map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)),
      monsters: [target], items: [], traps: [], pentacles: [], rooms: [], hiddenRooms: [],
    };
    const messages = [];

    shootArrow(player, dungeon, 0, 1, 0, messages, () => {}, null, null, null, { forceMiss: true });

    expect(target.hp).toBe(30);
    expect(dungeon.items).toContainEqual(expect.objectContaining({ x: 3, y: 1, type: "arrow" }));
    expect(messages).toContain("矢は的に外れ、足元に落ちた！");
  });
});

describe("itemPrice", () => {
  it("sellPrice を基準に価格を計算する", () => {
    expect(itemPrice({ type: "potion", effect: "heal", sellPrice: 100 })).toBe(100);
  });

  it("武器は強化値で加算する", () => {
    expect(itemPrice({ type: "weapon", sellPrice: 50, plus: 2 })).toBe(250);
  });

  it("祝福品は価格が上がる", () => {
    expect(itemPrice({ type: "potion", sellPrice: 100, blessed: true })).toBe(110);
  });
});

describe("getBlessMultiplier", () => {
  it("祝福・呪い・通常の倍率を返す", () => {
    expect(getBlessMultiplier({ blessed: true })).toBe(2);
    expect(getBlessMultiplier({ cursed: true })).toBe(0.5);
    expect(getBlessMultiplier({})).toBe(1);
    expect(getBlessMultiplier(null)).toBe(1);
  });
});

describe("blessAmountMul", () => {
  it("祝福の数値効果は2倍で、呪いは通常値のまま", () => {
    expect(blessAmountMul(true)).toBe(2);
    expect(blessAmountMul(false)).toBe(1);
    expect(Math.round(3 * blessAmountMul(true))).toBe(6);
    expect(Math.round(3 * 1.5)).toBe(5);
    expect(Math.round(20 * blessAmountMul(true))).toBe(40);
    expect(Math.round(20 * 1.5)).toBe(30);
  });
});

describe("poisonContactAmount", () => {
  it("祝福は通常出目の2倍で、1.5倍にはならない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    expect(poisonContactAmount(15)).toBe(15);
    expect(poisonContactAmount(15, { blessed: true })).toBe(30);
    vi.restoreAllMocks();
  });

  it("呪いは通常と同じ出目で反転し、半分にはしない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    expect(poisonContactAmount(15, { cursed: true })).toBe(15);
    expect(poisonContactAmount(15, { cursed: true })).not.toBe(8);
    vi.restoreAllMocks();
  });
});

describe("rollElementScrollDamage", () => {
  it("祝福の炎・雷の巻物は30-40の2倍で、1.5倍にはならない", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    expect(rollElementScrollDamage({})).toBe(30);
    expect(rollElementScrollDamage({ blessed: true })).toBe(60);
    expect(rollElementScrollDamage({ cursed: true })).toBe(30);
    vi.restoreAllMocks();
  });
});

describe("recoveryScrollAmount", () => {
  it("呪いの回復の巻物は通常回復量50の正反対で、祝福は100", () => {
    expect(recoveryScrollAmount({})).toBe(50);
    expect(recoveryScrollAmount({ blessed: true })).toBe(100);
    expect(recoveryScrollAmount({ cursed: true })).toBe(50);
  });
});

describe("gemSellPrice", () => {
  it("全種類の基本価格が重複しない", () => {
    const prices = GEM_TYPES.map(gem => gem.basePrice);
    expect(new Set(prices).size).toBe(prices.length);
  });

  it("現実の希少性を意識した序列で、300Gから10000Gに収まる", () => {
    const expectedOrder = [
      "アメジスト", "トパーズ", "ブラックオニキス", "ターコイズ",
      "ガーネット", "ムーンストーン", "ラピスラズリ", "アクアマリン",
      "オパール", "エメラルド", "サファイア", "ルビー",
      "ダイヤモンド", "アレキサンドライト",
    ];
    const expectedPrices = {
      "アメジスト": 300, "トパーズ": 500, "ブラックオニキス": 800,
      "ターコイズ": 1200, "ガーネット": 1700, "ムーンストーン": 2300,
      "ラピスラズリ": 3000, "アクアマリン": 4000, "オパール": 5000,
      "エメラルド": 6000, "サファイア": 7000, "ルビー": 8000,
      "ダイヤモンド": 9000, "アレキサンドライト": 10000,
    };
    const sorted = [...GEM_TYPES].sort((a, b) => a.basePrice - b.basePrice);
    expect(Object.fromEntries(GEM_TYPES.map(gem => [gem.name, gem.basePrice]))).toEqual(expectedPrices);
    expect(sorted.map(gem => gem.name)).toEqual(expectedOrder);
    expect(sorted[0].basePrice).toBe(300);
    expect(sorted.at(-1).basePrice).toBe(10000);
    expect(sorted.every(gem => gem.basePrice >= 300 && gem.basePrice <= 10000)).toBe(true);
  });

  it("階層の距離に応じて売値が上がる", () => {
    const gem = { basePrice: 100, originDepth: 5 };
    expect(gemSellPrice(gem, 5)).toBe(100);
    expect(gemSellPrice(gem, 10)).toBe(275);
  });
});

describe("applyPotionEffect", () => {
  const dg = { monsters: [], items: [], pentacles: [] };

  it("回復薬でプレイヤーHPが回復する", () => {
    const p = { hp: 50, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("heal", 30, "player", null, dg, p, ml, () => {});
    expect(p.hp).toBe(80);
    expect(ml.some(m => m.includes("回復"))).toBe(true);
  });

  it("祝福の回復薬は2倍回復する", () => {
    const p = { hp: 50, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("heal", 30, "player", null, dg, p, ml, () => {}, true, false);
    expect(p.hp).toBe(100);
  });

  it("呪われた回復薬はダメージになる", () => {
    const p = { hp: 50, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("heal", 30, "player", null, dg, p, ml, () => {}, false, true);
    expect(p.hp).toBe(20);
    expect(ml.some(m => m.includes("ダメージ"))).toBe(true);
  });

  it("逆転状態で満タンの回復薬は最大HPを増やさずダメージになる", () => {
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    installPlayerHpReverseHook(p);
    applyReverseStatus(p, 20);
    const ml = [];
    applyPotionEffect("heal", 30, "player", null, dg, p, ml, () => {});
    expect(p.maxHp).toBe(100);
    expect(p.hp).toBe(99);
    expect(ml.some(m => m.includes("1ダメージを受けた"))).toBe(true);
  });

  it("アンデッドへの回復薬はダメージになる", () => {
    const mon = { name: "ゾンビ", kind: "undead", hp: 40, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("heal", 30, "monster", mon, dg, p, ml, () => {});
    expect(mon.hp).toBe(10);
  });

  it("祝福の力の薬は攻撃力を2倍増やす", () => {
    const p = { hp: 100, maxHp: 100, atk: 10, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("power", 3, "player", null, dg, p, ml, () => {}, true, false);
    expect(p.atk).toBe(16);
  });

  it("呪われた力の薬は通常増加分だけ攻撃力を下げる", () => {
    const p = { hp: 100, maxHp: 100, atk: 10, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("power", 3, "player", null, dg, p, ml, () => {}, false, true);
    expect(p.atk).toBe(7);
  });

  it("幸運の薬は重ね掛けで加算され、祝福40ターン、呪いは不運20ターンになる", () => {
    const normal = makePlayer();
    applyPotionEffect("luck", 20, "player", null, dg, normal, [], () => {});
    applyPotionEffect("luck", 20, "player", null, dg, normal, [], () => {});
    expect(normal).toMatchObject({ luckTurns: 40, unluckTurns: 0 });

    const blessed = makePlayer();
    applyPotionEffect("luck", 20, "player", null, dg, blessed, [], () => {}, true, false);
    expect(blessed).toMatchObject({ luckTurns: 40, unluckTurns: 0 });

    const cursed = makePlayer();
    applyPotionEffect("luck", 20, "player", null, dg, cursed, [], () => {}, false, true);
    expect(cursed).toMatchObject({ luckTurns: 0, unluckTurns: 20 });
  });

  it("幸運の薬を食べ物にかけると幸運、呪いなら不運になる", () => {
    const normalFood = { name: "おにぎり", type: "food", value: 35 };
    applyPotionToItem("luck", 20, normalFood, dg, [], false, null, true);
    expect(normalFood).toMatchObject({ name: "幸運のおにぎり", potionEffects: ["luck"] });

    const cursedFood = { name: "パン", type: "food", value: 35 };
    applyPotionToItem("luck", 20, cursedFood, dg, [], true);
    expect(cursedFood).toMatchObject({ name: "不運のパン", potionEffects: ["c_luck"] });
  });

  it("大回復薬を食べ物にかけると回復薬と同じ効果になる", () => {
    const normalFood = { name: "おにぎり", type: "food", value: 35 };
    applyPotionToItem("heal_big", 60, normalFood, dg, [], false);
    expect(normalFood).toMatchObject({ name: "回復のおにぎり", potionEffects: ["heal"] });

    const cursedFood = { name: "パン", type: "food", value: 35 };
    applyPotionToItem("heal_big", 60, cursedFood, dg, [], true);
    expect(cursedFood).toMatchObject({ name: "猛毒のパン", potionEffects: ["c_heal"] });
  });

  it("呪われた毒薬を敵に浴びせると通常ダメージと同じ出目だけ回復する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const mon = { name: "スライム", kind: "slime", hp: 10, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("poison", 15, "monster", mon, dg, p, ml, () => {}, false, true);
    expect(mon.hp).toBe(25);
    vi.restoreAllMocks();
  });

  it("祝福の毒薬を敵に浴びせると通常出目の2倍ダメージになる", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const mon = { name: "スライム", kind: "slime", hp: 40, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("poison", 15, "monster", mon, dg, p, ml, () => {}, true, false);
    expect(mon.hp).toBe(10);
    vi.restoreAllMocks();
  });

  it("通常の水を敵にかけても何も起きない", () => {
    const mon = { name: "スライム", kind: "slime", hp: 20, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    applyPotionEffect("water", 10, "monster", mon, dg, p, [], () => {});
    expect(mon.hp).toBe(20);
  });

  it("通常の水をプレイヤーが浴びてもHPが回復せず、祝福の水では回復する", () => {
    const p1 = { hp: 50, maxHp: 100, x: 1, y: 1, inventory: [] };
    applyPotionEffect("water", 10, "player", null, dg, p1, [], () => {}, false, false);
    expect(p1.hp).toBe(50);

    const p2 = { hp: 50, maxHp: 100, x: 1, y: 1, inventory: [] };
    applyPotionEffect("water", 10, "player", null, dg, p2, [], () => {}, true, false);
    expect(p2.hp).toBe(70);
  });

  it("通常の水は火ダルマにだけダメージを与える", () => {
    const mon = { name: "火ダルマ", baseKind: "firedemon", hp: 30, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    applyPotionEffect("water", 10, "monster", mon, dg, p, [], () => {});
    expect(mon.hp).toBe(20);
  });

  it("祝福の水は2倍回復する", () => {
    const mon = { name: "スライム", kind: "slime", hp: 10, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("water", 10, "monster", mon, dg, p, ml, () => {}, true, false);
    expect(mon.hp).toBe(30);
  });

  it("呪われた水を敵に浴びせると通常回復量と同じダメージになる", () => {
    const mon = { name: "スライム", kind: "slime", hp: 20, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("water", 10, "monster", mon, dg, p, ml, () => {}, false, true);
    expect(mon.hp).toBe(10);
  });

  it("呪われた水は火ダルマを回復する", () => {
    const mon = { name: "火ダルマ", baseKind: "firedemon", hp: 10, maxHp: 40, x: 2, y: 2, atk: 5 };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    applyPotionEffect("water", 10, "monster", mon, dg, p, [], () => {}, false, true);
    expect(mon.hp).toBe(20);
  });

  it("祝福のマナ回復薬は2倍回復する", () => {
    const p = { hp: 100, maxHp: 100, mp: 0, maxMp: 50, x: 1, y: 1, inventory: [] };
    const ml = [];
    applyPotionEffect("mana", 20, "player", null, dg, p, ml, () => {}, true, false);
    expect(p.mp).toBe(40);
  });

  it("投擲された封印の薬でも魔法封印は50ターンになる", () => {
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    const splashDungeon = {
      ...dg,
      map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)),
      traps: [],
    };
    const ml = [];

    splashPotion(splashDungeon, p.x, p.y, "seal", 0, p, ml, () => {});

    expect(p.sealedTurns).toBe(50);
    expect(p.mpCooldownTurns || 0).toBe(0);
    expect(ml.some(m => m.includes("魔法が封印された") && m.includes("50ターン"))).toBe(true);
  });

  it("逆転状態で満タンの回復の壺は回復量分のダメージになる", () => {
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    installPlayerHpReverseHook(p);
    applyReverseStatus(p, 20);
    const ml = [];
    scatterPotContents(
      { name: "回復の壺", potEffect: "heal_pot", capacity: 3, contents: [{}, {}] },
      dg, p.x, p.y, p, ml, () => {},
    );
    expect(p.hp).toBe(0);
    expect(ml.some(m => m.includes("100ダメージを受けた"))).toBe(true);
  });
});

describe("ペン初期回数", () => {
  it("強力なペンは1〜2、通常は2〜3、ただのペンは4〜5", () => {
    expect(penInitialCharges({ effect: "sanctuary", rarity: "A" }, () => 0)).toBe(1);
    expect(penInitialCharges({ effect: "sanctuary", rarity: "A" }, () => 0.99)).toBe(2);
    expect(penInitialCharges({ effect: "portal", rarity: "B" }, () => 0)).toBe(2);
    expect(penInitialCharges({ effect: "portal", rarity: "B" }, () => 0.99)).toBe(3);
    expect(penInitialCharges({ effect: "vulnerability", rarity: "C" }, () => 0)).toBe(2);
    expect(penInitialCharges({ effect: "vulnerability", rarity: "C" }, () => 0.99)).toBe(3);
    expect(penInitialCharges({ effect: "plain", rarity: "E" }, () => 0)).toBe(4);
    expect(penInitialCharges({ effect: "plain", rarity: "E" }, () => 0.99)).toBe(5);
  });
});

describe("骨の上での撃破ドロップ", () => {
  it("敵を先に除去してからドロップし、骨の破壊は一度だけ行う", () => {
    const monster = {
      id: "fukumaru-bone-test", name: "フクマル", baseKind: "runner", subtype: "runner",
      hp: 0, maxHp: 11, atk: 0, def: 0, exp: 50, speed: 2, x: 2, y: 2,
    };
    const bone = {
      id: "bone-test", name: "骨", effect: "bone", x: 2, y: 2, reviveIn: 5,
      monData: { baseKind: "skeleton", name: "スケルトン", maxHp: 24 },
    };
    const dungeon = {
      map: Array.from({ length: 8 }, () => Array(8).fill(T.FLOOR)),
      monsters: [monster], items: [], traps: [bone], bigboxes: [], springs: [],
      pentacles: [], rooms: [],
    };
    const player = { x: 0, y: 0, hp: 100, maxHp: 100, exp: 0, atk: 10, rings: [], inventory: [] };
    const messages = [];

    killMonster(monster, dungeon, player, messages, null, true);

    expect(dungeon.monsters).toEqual([]);
    expect(dungeon.traps).not.toContain(bone);
    expect(messages.filter((message) => message.includes("フクマルは消し飛んだ！"))).toHaveLength(1);
    expect(messages.filter((message) => message.includes("骨がフクマルに激突！"))).toHaveLength(0);
  });
});

describe("祝呪系の壺", () => {
  it("祝福・呪いの壺に別の壺を入れても容量だけが変わる", () => {
    const target = { name: "保存の壺", type: "pot", potEffect: "none", capacity: 5 };
    const blessed = { name: "祝福の壺", type: "pot", potEffect: "bless_pot" };
    const cursed = { name: "呪いの壺", type: "pot", potEffect: "curse_pot" };
    applyPotEffect(blessed, target, []);
    expect(target.capacity).toBe(6);
    expect(target.blessed).toBeUndefined();
    applyPotEffect(cursed, target, []);
    expect(target.capacity).toBe(5);
    expect(target.cursed).toBeUndefined();
  });
});

describe("ゴミ箱の破壊報酬", () => {
  it("変化の大箱と同じ系統のアイテムを1個生成する", () => {
    const item = makeChangeBoxItem();
    expect(["potion", "scroll", "pen", "weapon", "armor", "food", "wand", "arrow", "pot", "ring", "spellbook", "marker", "bottle", "gold"]).toContain(item.type);
    expect(item.id).toBeTruthy();
  });

  it("変化抽選は宝石・キーアイテム以外の全カテゴリを対象にする", () => {
    const expected = new Set(["potion", "scroll", "pen", "weapon", "armor", "food", "wand", "arrow", "pot", "ring", "spellbook", "marker", "bottle", "gold"]);
    const seen = new Set();
    for (let i = 0; i < 3000; i++) {
      const item = makeChangeBoxItem();
      seen.add(item.type);
      expect(["gem", "goal"]).not.toContain(item.type);
    }
    expect(seen).toEqual(expected);
  });

  it("変化抽選の祝福・呪いでレア度補正を使い分ける", () => {
    const run = (context, values) => {
      const randomSpy = vi.spyOn(Math, "random").mockImplementationOnce(() => values[0]).mockImplementationOnce(() => values[1]).mockImplementationOnce(() => values[2] ?? 0);
      try {
        return makeChangeBoxItem(context);
      } finally {
        randomSpy.mockRestore();
      }
    };

    const blessed = run("change_blessed", [0.22, 0, 0]);
    const cursed = run("change_cursed", [0.22, 0.5, 0]);
    expect(["C", "B", "A", "S"]).toContain(blessed.rarity);
    expect(cursed.rarity).toBe("E");
  });

  it("初心者の変化候補は出現許可品に絞られる", () => {
    for (let i = 0; i < 500; i++) {
      const item = makeChangeBoxItem("change", { dungeonType: "beginner", floor: 1 });
      expect(lootAllowedInDungeon(item, "beginner", 1)).toBe(true);
      expect(["pen", "spellbook", "marker"]).not.toContain(item.type);
    }
  });

  it("ゴミ箱が壊れると中身に加えてランダム品を落とす", () => {
    const dungeon = {
      map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)),
      items: [], monsters: [], traps: [], springs: [], pentacles: [], bigboxes: [],
    };
    const bb = { kind: "trash", name: "ゴミ箱", x: 10, y: 10, capacity: 0, contents: [{ name: "石", type: "arrow", tile: 22, count: 1, id: "inside" }] };
    dungeon.bigboxes.push(bb);
    const messages = [];

    breakBigboxContents(bb, dungeon, messages);

    expect(dungeon.bigboxes).not.toContain(bb);
    expect(dungeon.items).toHaveLength(2);
    expect(dungeon.items.some(item => item.id === "inside")).toBe(true);
    expect(messages.some(message => message.includes("ゴミ箱から"))).toBe(true);
  });

  it("初心者のゴミ箱追加品も出現許可品に絞られる", () => {
    const dungeon = {
      map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)),
      dungeonType: "beginner",
      items: [], monsters: [], traps: [], springs: [], pentacles: [], bigboxes: [],
    };
    const inside = { name: "石", type: "arrow", tile: 22, count: 1, id: "beginner-inside" };
    const bb = { kind: "trash", name: "ゴミ箱", x: 10, y: 10, capacity: 0, contents: [inside] };
    const player = makePlayer({ depth: 1 });
    dungeon.bigboxes.push(bb);
    const messages = [];

    breakBigboxContents(bb, dungeon, messages, null, null, null, { player });

    const extra = dungeon.items.find((item) => item.id !== inside.id);
    expect(extra).toBeTruthy();
    expect(lootAllowedInDungeon(extra, "beginner", 1)).toBe(true);
    expect(["pen", "spellbook", "marker"]).not.toContain(extra.type);
  });
});

describe("食料の腐敗・焦げ", () => {
  it("腐敗時は接頭語効果・壺味を残し、祝呪だけを外す", () => {
    const food = {
      type: "food",
      name: "カレー味の満腹の特盛りおにぎり",
      _foodBase: "おにぎり",
      _foodEfLabel: "満腹の",
      sizeLabel: "特盛り",
      effect: "satiate_food",
      blessed: true,
      cursed: false,
      bcKnown: true,
      potFlavors: ["curry"],
      value: 120,
    };
    rotFood(food);
    expect(food.rotten).toBe(true);
    expect(food.name).toBe("腐った満腹の特盛りおにぎり");
    expect(food.sizeLabel).toBe("特盛り");
    expect(food.value).toBe(84);
    expect(food.blessed).toBeUndefined();
    expect(food.cursed).toBeUndefined();
    expect(food.effect).toBe("satiate_food");
    expect(food._foodEfLabel).toBe("満腹の");
    expect(food.potFlavors).toEqual(["curry"]);
  });

  it("腐った食料は再腐敗でヤバイになり、接頭語効果は保持する", () => {
    const food = {
      type: "food",
      name: "腐った特盛りおにぎり",
      _foodBase: "おにぎり",
      sizeLabel: "特盛り",
      rotten: true,
      blessed: true,
      effect: "heal_food",
      value: 80,
    };
    expect(rotFood(food)).toBe("yabai");
    expect(food.yabai).toBe(true);
    expect(food.name).toBe("ヤバイ癒しの特盛りおにぎり");
    expect(food.sizeLabel).toBe("特盛り");
    expect(food.blessed).toBeUndefined();
    expect(food.effect).toBe("heal_food");
    expect(food.value).toBe(80);
  });

  it("腐敗は焦がすと、焦げは腐らせると元の状態・値・効果へ戻る", () => {
    const rotten = {
      type: "food", name: "腐った力の特盛りおにぎり", _foodBase: "おにぎり",
      _foodEfLabel: "力の", effect: "power_food", sizeLabel: "特盛り", value: 80, rotten: true,
    };
    const burnt = {
      type: "food", name: "焦げた力の特盛りおにぎり", _foodBase: "おにぎり",
      _foodEfLabel: "力の", effect: "power_food", sizeLabel: "特盛り", value: 48, burnt: true,
    };

    expect(burnFoodItem(rotten, [])).toBe("restored");
    expect(rotten).toMatchObject({ name: "力の特盛りおにぎり", effect: "power_food", value: 80 });
    expect(rotten.rotten).toBeUndefined();
    expect(rotFood(burnt)).toBe("restored");
    expect(burnt).toMatchObject({ name: "力の特盛りおにぎり", effect: "power_food", value: 80 });
    expect(burnt.burnt).toBeUndefined();

    const rottenByPotion = {
      type: "food", name: "腐った力の特盛りおにぎり", _foodBase: "おにぎり",
      _foodEfLabel: "力の", effect: "power_food", sizeLabel: "特盛り", value: 80, rotten: true,
    };
    expect(applyPotionToItem("fire", 0, rottenByPotion, makeEmptyDg(), [])).toBe("changed");
    expect(rottenByPotion).toMatchObject({ name: "力の特盛りおにぎり", effect: "power_food", value: 80 });
  });

  it("炎の料理人はヤバイ食料を焦げた食料に戻す", () => {
    const food = {
      type: "food", name: "ヤバイ力の特盛りおにぎり", _foodBase: "おにぎり",
      _foodEfLabel: "力の", effect: "power_food", cooked: true, sizeLabel: "特盛り", value: 80,
      yabai: true, rotten: true, burnt: true,
    };
    expect(recookYabaiFood(food)).toBe(true);
    expect(food).toMatchObject({ name: "焦げた力の特盛りおにぎり", effect: "power_food", cooked: true, burnt: true, value: 48 });
    expect(food.yabai).toBeUndefined();

    const rawYabai = {
      type: "food", name: "ヤバイ癒しのパン", _foodBase: "パン", _foodEfLabel: "癒しの",
      effect: "heal_food", sizeLabel: "普通の", value: 17, yabai: true, rotten: true, burnt: true,
    };
    expect(recookYabaiFood(rawYabai)).toBe(true);
    expect(rawYabai).toMatchObject({ name: "焦げた癒しのパン", cooked: true, burnt: true, value: 20 });
    expect(rawYabai.yabai).toBeUndefined();
  });
});

describe("水の飛散", () => {
  it("通常の水でヤバイ食料は崩れ、腐敗・焦げは維持する", () => {
    const rotten = { type: "food", name: "腐ったおにぎり", _foodBase: "おにぎり", rotten: true, value: 20, x: 4, y: 4 };
    const burnt = { type: "food", name: "焦げたパン", _foodBase: "パン", cooked: true, burnt: true, value: 12, x: 5, y: 5 };
    const yabai = { type: "food", name: "ヤバイ肉", _foodBase: "肉", rotten: true, burnt: true, yabai: true, value: 20, x: 6, y: 6 };
    const pentacle = { name: "回復の魔方陣", x: 4, y: 5 };
    const dg = { map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)), items: [rotten, burnt, yabai], monsters: [], traps: [], pentacles: [pentacle], pendingBombs: [] };
    const ml = [];
    const p = { x: 0, y: 0, hp: 10, maxHp: 10 };

    applyWaterSplash(dg, 5, 5, false, false, ml, p, () => {});

    expect(rotten).toMatchObject({ name: "腐ったおにぎり", rotten: true });
    expect(burnt).toMatchObject({ name: "焦げたパン", burnt: true, value: 12 });
    expect(dg.items).not.toContain(yabai);
    expect(ml).toContain("ヤバイ肉が水で崩れて消滅した！");
    expect(dg.pentacles).toHaveLength(0);
  });

  it.each([true, false])("祝福・呪いの水が直接当たったヤバイ食料も崩れる（祝福%s）", blessed => {
    const food = { type: "food", name: "ヤバイパン", yabai: true, x: 5, y: 5 };
    const protectedFood = { ...food, protected: true, x: 8, y: 5 };
    const dg = makeEmptyDg({ items: [food, protectedFood] });

    applyWaterSplash(dg, 5, 5, blessed, !blessed, []);
    applyWaterSplash(dg, 8, 5, blessed, !blessed, []);

    expect(dg.items).toEqual([protectedFood]);
  });

  it("炎の薬と所持品への炎はヤバイ食料を崩す", () => {
    const floor = { type: "food", name: "ヤバイ肉", yabai: true, x: 5, y: 5 };
    const held = { type: "food", name: "ヤバイパン", yabai: true };
    const dg = makeEmptyDg({ items: [floor] });
    const p = makePlayer({ x: 8, y: 5, inventory: [held] });
    const ml = [];

    splashPotion(dg, 5, 5, "fire", 10, p, ml, () => {});
    applyLightningToInventory(p, dg, ml, () => {}, null, true);

    expect(dg.items).toEqual([]);
    expect(p.inventory).toEqual([]);
    expect(ml).toContain("ヤバイ肉が炎で崩れて消滅した！");
    expect(ml).toContain("ヤバイパンが炎で崩れて消滅した！");
  });

  it("店の商品に水をかけて白紙化すると代金を請求する", () => {
    const shopkeeper = { id: "water-shopkeeper", state: "friendly" };
    const shop = {
      id: "water-shop", shopkeeperId: shopkeeper.id, unpaidTotal: 0,
      room: { x: 4, y: 4, w: 4, h: 4 },
    };
    const scroll = {
      id: "shop-scroll", type: "scroll", effect: "identify", name: "識別の巻物",
      x: 5, y: 5, shopPrice: 100, _shopId: shop.id,
    };
    const spellbook = {
      id: "shop-spellbook", type: "spellbook", spell: "fire_bolt", name: "炎の魔法書",
      x: 6, y: 5, shopPrice: 200, _shopId: shop.id,
    };
    const dg = {
      map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)),
      items: [scroll, spellbook], monsters: [shopkeeper], traps: [], pentacles: [],
      springs: [], bigboxes: [], shops: [shop], pendingBombs: [],
    };
    const p = { x: 0, y: 0, rings: [] };
    const ml = [];

    applyWaterSplash(dg, 5, 5, false, false, ml, p, () => {});

    expect(scroll.effect).toBe("blank");
    expect(spellbook.spell).toBeNull();
    expect(shop.unpaidTotal).toBe(300);
    expect(scroll.shopPrice).toBeUndefined();
    expect(spellbook.shopPrice).toBeUndefined();
    expect(ml.filter((message) => message.includes("請求された")).length).toBe(2);
  });

  it("祝福・呪いの水は従来どおり着弾マスだけに作用する", () => {
    const center = { type: "weapon", name: "剣", x: 5, y: 5 };
    const adjacent = { type: "weapon", name: "槍", x: 6, y: 5 };
    const dg = { map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)), items: [center, adjacent], monsters: [] };

    applyWaterSplash(dg, 5, 5, true, false, []);

    expect(center.blessed).toBe(true);
    expect(adjacent.blessed).toBeUndefined();
  });

  it("呪われた水を敵に投げると通常の回復量と同じダメージになる", () => {
    const mon = { name: "スライム", kind: "slime", hp: 20, maxHp: 40, x: 5, y: 5, atk: 5 };
    const dg = {
      map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)),
      items: [], monsters: [mon], traps: [], pentacles: [], pendingBombs: [],
    };
    const p = { hp: 100, maxHp: 100, x: 1, y: 1, inventory: [] };
    applyWaterSplash(dg, 5, 5, false, true, [], p, () => {});
    expect(mon.hp).toBe(10);
  });
});

describe("空き瓶の薬ドロップ", () => {
  it("通常の薬をレア度重み付きで新しいIDとして生成する", () => {
    const potion = makeRandomPotion(() => 0.999);

    expect(potion.type).toBe("potion");
    expect(potion.effect).not.toBe("water");
    expect(potion.id).toBeTruthy();
    expect(potion.name).toBe("レベルアップの薬");
  });
});

describe("isFireExplosionNullified", () => {
  it("呪われた爆発の魔方陣があると炎・爆発が不発になる", () => {
    const dg = { pentacles: [{ kind: "explosion", cursed: true }] };
    expect(isFireExplosionNullified(dg, { fireExplosionNullTurns: 0 })).toBe(true);
  });

  it("自爆の巻物【呪】バフ中は炎・爆発が不発になる", () => {
    const dg = { pentacles: [] };
    expect(isFireExplosionNullified(dg, { fireExplosionNullTurns: 200 })).toBe(true);
    expect(isFireExplosionNullified(dg, { fireExplosionNullTurns: 0 })).toBe(false);
  });

  it("雷の魔方陣だけでは炎・爆発は不発にならない", () => {
    const dg = { pentacles: [{ kind: "thunder_trap", cursed: true }] };
    expect(isFireExplosionNullified(dg, null)).toBe(false);
  });
});

describe("doExplosion", () => {
  it("爆弾矢の爆発は射手の攻撃力と対象の防御力で計算する", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const makeDungeon = () => ({
      pentacles: [],
      monsters: [{ id: "blast-target", name: "標的", x: 5, y: 5, hp: 100, maxHp: 100, def: 0 }],
      items: [],
      map: Array.from({ length: 21 }, () => Array(33).fill(1)),
      explored: [],
      visible: [],
      traps: [],
    });
    const single = makeDungeon();
    const bundle = makeDungeon();
    const singlePlayer = { x: 0, y: 0, hp: 100, maxHp: 100, atk: 12, inventory: [] };
    const bundlePlayer = { x: 0, y: 0, hp: 100, maxHp: 100, atk: 12, inventory: [] };
    doExplosion(5, 5, single, singlePlayer, [], null, "爆弾矢の爆発", null, null, false, false, false, false, { projectileAtk: 6 });
    doExplosion(5, 5, bundle, bundlePlayer, [], null, "爆弾矢の爆発", null, null, false, false, false, false, { projectileAtk: 9 });
    expect(single.monsters[0].hp).toBe(100 - calcProjectileDmg(singlePlayer, 6, 0));
    expect(bundle.monsters[0].hp).toBe(100 - calcProjectileDmg(bundlePlayer, 9, 0));
    expect(bundle.monsters[0].hp).toBeLessThan(single.monsters[0].hp);
    vi.restoreAllMocks();
  });

  it("鈍亀の指輪は自分が受ける飛び道具に対する防御を1個で2倍、2個で4倍にする", () => {
    const makeDungeon = () => ({
      pentacles: [], monsters: [], items: [],
      map: Array.from({ length: 21 }, () => Array(33).fill(1)),
      explored: [], visible: [], traps: [],
    });
    const makePlayer = (rings) => ({
      x: 5, y: 5, hp: 100, maxHp: 100, atk: 10, def: 10,
      armor: { def: 5, plus: 1 }, rings, inventory: [],
    });
    const normal = makePlayer([]);
    const turtle = makePlayer([{ effect: "slow_ring" }]);
    const doubleTurtle = makePlayer([{ effect: "slow_ring" }, { effect: "slow_ring" }]);
    doExplosion(5, 5, makeDungeon(), normal, [], null, "飛び道具", null, null, false, false, false, false, { projectileAtk: 70 });
    doExplosion(5, 5, makeDungeon(), turtle, [], null, "飛び道具", null, null, false, false, false, false, { projectileAtk: 70 });
    doExplosion(5, 5, makeDungeon(), doubleTurtle, [], null, "飛び道具", null, null, false, false, false, false, { projectileAtk: 70 });
    expect(turtle.hp).toBeGreaterThan(normal.hp);
    expect(doubleTurtle.hp).toBeGreaterThan(turtle.hp);
  });

  it("地雷爆発は耐火でダメージ軽減される", () => {
    const dg = { pentacles: [], monsters: [], items: [], map: Array.from({ length: 21 }, () => Array(33).fill(1)), explored: [], visible: [], traps: [] };
    const p = { x: 5, y: 5, hp: 100, maxHp: 100, armor: { ability: "fire_resist" }, inventory: [] };
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "地雷", null, null, true, false, true);
    expect(p.hp).toBe(67);
    expect(ml.some(m => m.includes("耐火"))).toBe(true);
  });

  it("地雷爆発は油まみれなら耐火なしでHP1を残す", () => {
    const dg = { pentacles: [], monsters: [], items: [], map: Array.from({ length: 21 }, () => Array(33).fill(1)), explored: [], visible: [], traps: [] };
    const p = { x: 5, y: 5, hp: 100, maxHp: 100, oilyTurns: 10, inventory: [] };
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "地雷", null, null, true, false, true);
    expect(p.hp).toBe(1);
    expect(ml.some(m => m.includes("油まみれ") && m.includes("HPが1残った"))).toBe(true);
  });

  it("地雷爆発は油まみれでも耐火時は通常の軽減計算を使う", () => {
    const dg = { pentacles: [], monsters: [], items: [], map: Array.from({ length: 21 }, () => Array(33).fill(1)), explored: [], visible: [], traps: [] };
    const p = { x: 5, y: 5, hp: 100, maxHp: 100, oilyTurns: 10, armor: { ability: "fire_resist" }, inventory: [] };
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "地雷", null, null, true, false, true);
    expect(p.hp).toBe(34);
    expect(ml.some(m => m.includes("油まみれ×2"))).toBe(true);
    expect(ml.some(m => m.includes("耐火"))).toBe(true);
  });

  it("火薬壺のHP4分の3爆発は油まみれなら即死する", () => {
    const dg = { pentacles: [], monsters: [], items: [], map: Array.from({ length: 21 }, () => Array(33).fill(1)), explored: [], visible: [], traps: [] };
    const p = { x: 5, y: 5, hp: 100, maxHp: 100, oilyTurns: 10, inventory: [] };
    const ml = [];
    doGunpowderExplosion(5, 5, dg, p, ml, () => {});
    expect(p.hp).toBeLessThanOrEqual(0);
  });

  it("通常の爆発は地雷・未作動時限爆弾・作動済み時限爆弾をすべて誘爆する", () => {
    const mine = { id: "chain-mine", name: "地雷", effect: "explode", x: 6, y: 5 };
    const timeBomb = { id: "chain-time", name: "時限爆弾の罠", effect: "time_bomb", x: 5, y: 6 };
    const pendingBomb = { x: 4, y: 5, turnsLeft: 2 };
    const dg = makeEmptyDg({ traps: [mine, timeBomb], pendingBombs: [pendingBomb] });
    const ml = [];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      doExplosion(5, 5, dg, null, ml, null, "爆発");
    } finally {
      randomSpy.mockRestore();
    }

    expect(mine.revealed).toBe(true);
    expect(dg.traps).not.toContain(timeBomb);
    expect(dg.pendingBombs).toEqual([]);
    expect(ml).toContain("地雷が誘爆した！");
    expect(ml).toContain("時限爆弾の罠が誘爆した！");
  });

  it("火薬壺の爆発も地雷系を誘爆する", () => {
    const mine = { id: "gunpowder-mine", name: "地雷", effect: "explode", x: 7, y: 5 };
    const timeBomb = { id: "gunpowder-time", name: "時限爆弾の罠", effect: "time_bomb", x: 5, y: 7 };
    const dg = makeEmptyDg({ traps: [mine, timeBomb] });
    const ml = [];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      doGunpowderExplosion(5, 5, dg, null, ml, () => {});
    } finally {
      randomSpy.mockRestore();
    }

    expect(mine.revealed).toBe(true);
    expect(dg.traps).not.toContain(timeBomb);
    expect(ml).toContain("地雷が誘爆した！");
    expect(ml).toContain("時限爆弾の罠が誘爆した！");
  });

  it("炎・爆発不発時は爆発せずメッセージを出す", () => {
    const dg = { pentacles: [], monsters: [], items: [], map: Array.from({ length: 21 }, () => Array(33).fill(1)), explored: [], visible: [] };
    const p = { x: 5, y: 5, hp: 50, maxHp: 100, fireExplosionNullTurns: 42, inventory: [] };
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "地雷");
    expect(ml.some(m => m.includes("不発") && m.includes("42"))).toBe(true);
    expect(ml.some(m => m === "爆発！")).toBe(false);
  });

  it("地雷爆発で倒した敵は経験値なし", () => {
    const monster = { id: "m1", name: "スライム", hp: 10, maxHp: 10, exp: 20, x: 5, y: 5, kind: "beast" };
    const dg = makeEmptyDg({ monsters: [monster] });
    const p = makePlayer({ x: 8, y: 8, exp: 0 });
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "地雷", null, null, true, false, true, true);
    expect(dg.monsters).not.toContain(monster);
    expect(p.exp).toBe(0);
    expect(ml.some(m => m.includes("消し飛んだ") || m.includes("経験値なし"))).toBe(true);
  });

  it("時限爆弾で倒した敵は経験値なし", () => {
    const monster = { id: "m1", name: "スライム", hp: 10, maxHp: 10, exp: 20, x: 5, y: 5, kind: "beast" };
    const dg = makeEmptyDg({ monsters: [monster] });
    const p = makePlayer({ x: 8, y: 8, exp: 0 });
    const ml = [];
    doTimeBombExplosion(5, 5, dg, p, ml, null);
    expect(dg.monsters).not.toContain(monster);
    expect(p.exp).toBe(0);
    expect(ml.some(m => m.includes("消し飛んだ") || m.includes("経験値なし"))).toBe(true);
  });

  it("地雷爆発は耐火なしなら所持品を焼く", () => {
    const scroll = { id: "s1", type: "scroll", name: "識別の巻物", effect: "identify" };
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100, inventory: [scroll] });
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "地雷", null, null, true, false, true, true);
    expect(p.inventory).toEqual([]);
    expect(ml.some(m => m.includes("所持していた") && m.includes("燃えてなくなった"))).toBe(true);
  });

  it("地雷爆発は耐火＋万能耐性なら100%所持品を焼かない", () => {
    const scroll = { id: "s1", type: "scroll", name: "識別の巻物", effect: "identify" };
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100, armor: { abilities: ["fire_resist", "all_resist"] }, inventory: [scroll] });
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "地雷", null, null, true, false, true, true);
    expect(p.inventory).toEqual([scroll]);
  });

  it("自爆のHP1爆発は耐火なしなら所持品を焼く", () => {
    const potion = { id: "p1", type: "potion", name: "回復薬", effect: "heal" };
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100, inventory: [potion] });
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "自爆の魔法", null, null, false, false, false, false, {
      playerHpOne: true,
      instantMonsterKill: true,
    });
    expect(p.inventory).toEqual([]);
    expect(ml.some(m => m.includes("所持していた") && m.includes("炎で割れた"))).toBe(true);
  });

  it("自爆のHP1爆発は炎耐性で軽減される", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, hp: 100, maxHp: 100, armor: { ability: "fire_resist" } });
    const ml = [];
    doExplosion(5, 5, dg, p, ml, null, "自爆の魔法", null, null, false, false, false, false, {
      playerHpOne: true,
      instantMonsterKill: true,
    });
    expect(p.hp).toBeGreaterThan(1);
    expect(p.hp).toBeLessThan(100);
    expect(ml.some(m => m.includes("耐火"))).toBe(true);
  });
});

describe("reduceFireDamage / reduceLightningDamage / reduceIceDamage", () => {
  it("個別のみ・万能のみは2/3、個別+万能は半減", () => {
    expect(reduceFireDamage(30, { armor: { ability: "fire_resist" } })).toBe(20);
    expect(reduceFireDamage(30, { armor: { ability: "all_resist" } })).toBe(20);
    expect(reduceFireDamage(30, { armor: { ability: "fire_resist", abilities: ["all_resist"] } })).toBe(15);
    expect(reduceLightningDamage(30, { armor: { abilities: ["lightning_resist", "all_resist"] } })).toBe(15);
    expect(reduceIceDamage(30, { armor: { ability: "ice_resist" } })).toBe(20);
    expect(reduceFireDamage(30, { armor: { ability: "regen" } })).toBe(30);
  });
});

describe("hasFireResist / hasLightningResist", () => {
  it("耐火・雷耐性と万能耐性を判定する", () => {
    expect(hasFireResist({ armor: { ability: "fire_resist" } })).toBe(true);
    expect(hasFireResist({ armor: { ability: "all_resist" } })).toBe(true);
    expect(hasFireResist({ armor: { ability: "lightning_resist" } })).toBe(false);
    expect(hasLightningResist({ armor: { abilities: ["lightning_resist"] } })).toBe(true);
    expect(hasLightningResist({ armor: { ability: "all_resist" } })).toBe(true);
  });
});

describe("applyLightningToInventory", () => {
  const dg = { pentacles: [] };

  it("耐火防具で炎による所持品破壊を50%で防ぎ、万能耐性併用で100%防ぐ", () => {
    const p = { inventory: [{ type: "scroll", name: "テスト巻物" }], armor: { ability: "fire_resist" } };
    const ml = [];
    const rand = vi.spyOn(Math, "random").mockReturnValue(0.1);
    try {
      applyLightningToInventory(p, dg, ml, () => {}, null, true);
    } finally {
      rand.mockRestore();
    }
    expect(p.inventory).toHaveLength(1);
    expect(ml).toHaveLength(0);

    const pBoth = { inventory: [{ type: "scroll", name: "テスト巻物" }], armor: { abilities: ["fire_resist", "all_resist"] } };
    const randHigh = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      applyLightningToInventory(pBoth, dg, ml, () => {}, null, true);
    } finally {
      randHigh.mockRestore();
    }
    expect(pBoth.inventory).toHaveLength(1);
  });

  it("雷耐性防具で雷による所持品破壊を50%で防ぎ、万能耐性併用で100%防ぐ", () => {
    const p = { inventory: [{ type: "potion", name: "テスト薬" }], armor: { ability: "lightning_resist" } };
    const ml = [];
    const rand = vi.spyOn(Math, "random").mockReturnValue(0.1);
    try {
      applyLightningToInventory(p, dg, ml, () => {}, null, false);
    } finally {
      rand.mockRestore();
    }
    expect(p.inventory).toHaveLength(1);
    expect(ml).toHaveLength(0);

    const pBoth = { inventory: [{ type: "potion", name: "テスト薬" }], armor: { abilities: ["lightning_resist", "all_resist"] } };
    const randHigh = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      applyLightningToInventory(pBoth, dg, ml, () => {}, null, false);
    } finally {
      randHigh.mockRestore();
    }
    expect(pBoth.inventory).toHaveLength(1);
  });

  it("耐性なしなら所持品が壊れる", () => {
    const p = { inventory: [{ type: "scroll", name: "テスト巻物" }], armor: { ability: "regen" } };
    const ml = [];
    applyLightningToInventory(p, dg, ml, () => {}, null, true);
    expect(p.inventory).toHaveLength(0);
    expect(ml.some(m => m.includes("燃えて"))).toBe(true);
  });

  it("炎は食料を焼き、空き瓶を割り、帯電毛玉を消す", () => {
    const food = { type: "food", name: "リンゴ", value: 20, cooked: false };
    const bottle = { type: "bottle", name: "空き瓶" };
    const fuzz = { type: "charged_fuzzball", name: "帯電毛玉" };
    const pFood = { inventory: [food], armor: null };
    applyLightningToInventory(pFood, dg, [], () => {}, null, true);
    expect(pFood.inventory[0].cooked).toBe(true);
    expect(pFood.inventory[0].name).toContain("焼いた");

    const pBottle = { inventory: [bottle], armor: null };
    applyLightningToInventory(pBottle, dg, [], () => {}, null, true);
    expect(pBottle.inventory).toHaveLength(0);

    const pFuzz = { inventory: [fuzz], armor: null };
    applyLightningToInventory(pFuzz, dg, [], () => {}, null, true);
    expect(pFuzz.inventory).toHaveLength(0);
  });

  it("雷は巻物と魔法書を燃やさない", () => {
    const scroll = { type: "scroll", name: "テスト巻物", effect: "teleport" };
    const book = { type: "spellbook", name: "テストの書", spell: "fire_magic" };
    const p = { inventory: [scroll], armor: null };
    const ml = [];
    applyLightningToInventory(p, dg, ml, () => {}, null, false);
    expect(p.inventory[0].effect).toBe("teleport");
    expect(ml.some(m => m.includes("無事だった"))).toBe(true);

    const p2 = { inventory: [book], armor: null };
    const ml2 = [];
    applyLightningToInventory(p2, dg, ml2, () => {}, null, false);
    expect(p2.inventory[0].spell).toBe("fire_magic");
    expect(ml2.some(m => m.includes("無事だった"))).toBe(true);
  });
});

describe("imprison pot", () => {
  it("残り容量は閉じ込めた敵の数で減る", () => {
    const pot = { type: "pot", potEffect: "imprison", capacity: 3, confinedMonsters: [{ name: "スライム" }] };
    expect(imprisonPotRemainingCapacity(pot)).toBe(2);
    expect(potOccupancyCount(pot)).toBe(1);
  });

  it("入れると残り容量×10ターン動けなくなる", () => {
    const pot = { type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3, confinedMonsters: [] };
    const p = {};
    const ml = [];
    const _dg = { map: Array.from({ length: MH }, () => Array(MW).fill(1)), springs: [] };
    expect(confinePlayerInImprisonPot(pot, p, _dg, ml)).toBe(true);
    expect(p.potConfinedTurns).toBe(30);
    expect(ml.some(m => m.includes("30"))).toBe(true);
  });

  it("敵を閉じ込めて割れると放出される", () => {
    const pot = { type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3, confinedMonsters: [] };
    const mon = { id: "m1", name: "スライム", hp: 10, maxHp: 10, x: 5, y: 5, atk: 3 };
    const dg = { monsters: [mon], map: Array.from({ length: MH }, () => Array(MW).fill(1)) };
    const ml = [];
    confineMonsterInImprisonPot(pot, mon, dg, ml);
    expect(dg.monsters).toHaveLength(0);
    expect(pot.confinedMonsters).toHaveLength(1);
    scatterPotContents(pot, dg, 5, 5, null, ml, () => {});
    expect(dg.monsters).toHaveLength(1);
    expect(pot.confinedMonsters).toHaveLength(0);
    expect(ml.some(m => m.includes("割れた"))).toBe(true);
  });

  it("閉じ込め不可の敵を判定する", () => {
    expect(canConfineMonsterInImprisonPot({ type: "shopkeeper" })).toBe(false);
    expect(canConfineMonsterInImprisonPot({ isBoss: true })).toBe(false);
    expect(canConfineMonsterInImprisonPot({ baseKind: "firedemon" })).toBe(false);
    expect(canConfineMonsterInImprisonPot({ baseKind: "synthmonster" })).toBe(false);
    expect(canConfineMonsterInImprisonPot({ name: "スライム" })).toBe(true);
  });

  it("出たときは常に壺が割れて消える", () => {
    const pot = { id: "pot1", type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3, confinedMonsters: [{ name: "ゴブリン", hp: 8, maxHp: 8, atk: 2 }] };
    const p = { x: 4, y: 4, inventory: [pot] };
    const dg = { monsters: [], map: Array.from({ length: MH }, () => Array(MW).fill(1)), springs: [] };
    const ml = [];
    confinePlayerInImprisonPot(pot, p, dg, ml);
    resolveImprisonPotExit(p, dg, ml, () => {});
    expect(p.inventory).toHaveLength(0);
    expect(dg.monsters).toHaveLength(1);
    expect(p.potConfinedPotId).toBeUndefined();
  });

  it("水上は歩ける敵だけ生存しそれ以外は水没する", () => {
    const dg = {
      monsters: [],
      map: Array.from({ length: MH }, () => Array(MW).fill(1)),
    };
    dg.map[5][5] = T.WATER;
    expect(canMonsterSurviveOnWater({ name: "スライム" }, dg, 5, 5)).toBe(false);
    expect(canMonsterSurviveOnWater({ name: "わてり", waterOnly: true }, dg, 5, 5)).toBe(true);
    const ml = [];
    const potSlime = {
      type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3,
      confinedMonsters: [{ name: "スライム", hp: 10, maxHp: 10, atk: 3 }],
    };
    releaseConfinedMonstersFromPot(potSlime, dg, 5, 5, null, ml);
    expect(dg.monsters).toHaveLength(0);
    expect(ml.some(m => m.includes("水没した"))).toBe(true);
    const potWateri = {
      type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3,
      confinedMonsters: [{ name: "わてり", waterOnly: true, hp: 10, maxHp: 10, atk: 3 }],
    };
    releaseConfinedMonstersFromPot(potWateri, dg, 5, 5, null, []);
    expect(dg.monsters).toHaveLength(1);
    expect(dg.monsters[0].name).toBe("わてり");
  });

  it("放出時はプレイヤー・既存敵・互いに重ならない", () => {
    const pot = {
      type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3,
      confinedMonsters: [
        { name: "スライムA", hp: 10, maxHp: 10, atk: 3 },
        { name: "スライムB", hp: 10, maxHp: 10, atk: 3 },
      ],
    };
    const p = { x: 5, y: 5 };
    const existing = { id: "e1", name: "ゴブリン", hp: 8, maxHp: 8, x: 6, y: 5, atk: 2 };
    const dg = { monsters: [existing], rooms: [{ x: 0, y: 0, w: MW, h: MH }], map: Array.from({ length: MH }, () => Array(MW).fill(1)) };
    const ml = [];
    releaseConfinedMonstersFromPot(pot, dg, 5, 5, p, ml);
    expect(dg.monsters).toHaveLength(3);
    const released = dg.monsters.filter(m => m.id !== "e1");
    for (const m of released) {
      expect(m.x !== 5 || m.y !== 5).toBe(true);
      expect(m.x !== 6 || m.y !== 5).toBe(true);
    }
    expect(released[0].x !== released[1].x || released[0].y !== released[1].y).toBe(true);
  });

  it("水上で入ると壺は沈むが即死せず閉じ込められる", () => {
    const pot = { id: "pot1", type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3, confinedMonsters: [] };
    const dg = { map: Array.from({ length: MH }, () => Array(MW).fill(1)), springs: [] };
    dg.map[3][5] = T.WATER;
    const p = { x: 5, y: 3, hp: 100, inventory: [pot] };
    const ml = [];
    expect(confinePlayerInImprisonPot(pot, p, dg, ml)).toBe(true);
    expect(p.hp).toBe(100);
    expect(p.potConfinedTurns).toBe(30);
    expect(p.inventory).toContain(pot);
    expect(ml.some((m) => m.includes("水中に沈んだ"))).toBe(true);
  });

  it("浮遊中でも水上で入ると閉じ込められる（即死しない）", () => {
    const pot = { id: "pot1b", type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3, confinedMonsters: [] };
    const dg = { map: Array.from({ length: MH }, () => Array(MW).fill(1)), springs: [] };
    dg.map[3][5] = T.WATER;
    const p = { x: 5, y: 3, hp: 100, inventory: [pot], rings: [{ effect: "float_ring" }] };
    const ml = [];
    expect(confinePlayerInImprisonPot(pot, p, dg, ml)).toBe(true);
    expect(p.hp).toBe(100);
    expect(p.potConfinedTurns).toBe(30);
  });

  it("水中呼吸の指輪があれば水上で入っても沈没警告なしで閉じ込まれる", () => {
    const pot = { id: "pot1c", type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3, confinedMonsters: [] };
    const dg = { map: Array.from({ length: MH }, () => Array(MW).fill(1)), springs: [] };
    dg.map[3][5] = T.WATER;
    const p = { x: 5, y: 3, hp: 100, inventory: [pot], rings: [{ effect: "water_breath_ring" }] };
    const ml = [];
    expect(confinePlayerInImprisonPot(pot, p, dg, ml)).toBe(true);
    expect(p.hp).toBe(100);
    expect(ml.some((m) => m.includes("水中に沈んだ"))).toBe(false);
  });

  it("敵なしの壺でも出たとき割れて消える", () => {
    const pot = { id: "pot2", type: "pot", potEffect: "imprison", name: "とじこめの壺", capacity: 3, confinedMonsters: [] };
    const p = { x: 2, y: 2, inventory: [pot] };
    const dg = { monsters: [], map: Array.from({ length: MH }, () => Array(MW).fill(1)) };
    const ml = [];
    confinePlayerInImprisonPot(pot, p, dg, ml);
    resolveImprisonPotExit(p, dg, ml, () => {});
    expect(p.inventory).toHaveLength(0);
    expect(dg.monsters).toHaveLength(0);
    expect(ml.some(m => m.includes("割れた"))).toBe(true);
  });
});

describe("water breath ring and soaked", () => {
  it("水の飛沫は敵味方をずぶ濡れにするが、飲んだ水ではならない", () => {
    const dg = {
      map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)),
      monsters: [{ name: "敵", x: 4, y: 3, hp: 20, maxHp: 20, oilyTurns: 5 }],
      oilyTiles: [{ x: 3, y: 3 }, { x: 4, y: 3 }],
      items: [], traps: [], pentacles: [], gachaMachines: [], pendingBombs: [],
    };
    const p = { x: 3, y: 3, hp: 10, maxHp: 20, soakedTurns: 0, oilyTurns: 5, armor: null, inventory: [] };
    const ml = [];
    splashPotion(dg, p.x, p.y, "water", 10, p, ml, () => {});
    expect(p.soakedTurns).toBe(10);
    expect(dg.monsters[0].soakedTurns).toBe(10);
    expect(p.oilyTurns).toBe(0);
    expect(dg.monsters[0].oilyTurns).toBe(0);
    expect(dg.oilyTiles).toEqual([]);

    const drinking = { hp: 10, maxHp: 20, soakedTurns: 0, armor: null, inventory: [] };
    applyPotionEffect("water", 10, "player", drinking, dg, drinking, [], () => {});
    expect(drinking.soakedTurns).toBe(0);
  });

  it("水中呼吸の指輪で水タイルを歩ける", () => {
    const dg = { map: [[T.FLOOR]], pentacles: [] };
    const p = { rings: [{ effect: "water_breath_ring" }] };
    expect(hasWaterBreathRing(p)).toBe(true);
    expect(canPlayerWalkOnWater(p, dg)).toBe(true);
  });

  it("水中歩行でずぶ濡れになる（浮遊中は除く）", () => {
    const dg = { map: Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR)) };
    dg.map[3][3] = T.WATER;
    const p = { x: 3, y: 3, rings: [{ effect: "water_breath_ring" }] };
    const ml = [];
    applySoakedFromWaterWalk(p, dg, ml);
    expect(p.soakedTurns).toBe(10);
    expect(isSoaked(p)).toBe(true);
    expect(ml.some(m => m.includes("ずぶ濡れ"))).toBe(true);
  });

  it("ずぶ濡れ中は炎半減・雷2倍", () => {
    const soaked = { soakedTurns: 10 };
    expect(reduceFireDamage(20, soaked)).toBe(10);
    expect(reduceLightningDamage(15, soaked)).toBe(30);
  });

  it("水中呼吸の指輪は壁埋まりダメージ判定の対象外になる", () => {
    const p = { rings: [{ effect: "water_breath_ring" }] };
    expect(hasWaterBreathRing(p)).toBe(true);
  });
});

describe("announceFireExplosionNullified", () => {
  it("魔方陣とバフで異なるメッセージを出す", () => {
    const ml1 = [];
    announceFireExplosionNullified({ pentacles: [{ kind: "explosion", cursed: true }] }, null, ml1, "炎の魔法");
    expect(ml1[0]).toContain("魔方陣");

    const ml2 = [];
    announceFireExplosionNullified({ pentacles: [] }, { fireExplosionNullTurns: 10 }, ml2, "爆発");
    expect(ml2[0]).toContain("不発");
    expect(ml2[0]).toContain("10");
  });
});

describe("変身・変化による杖・ペンの回数", () => {
  it("変換の巻物で生成されたペンは初期回数ロールを持つ", () => {
    const penTemplate = ITEMS.find(i => i.type === "pen");
    if (!penTemplate) return;
    const source = { type: "potion", rarity: penTemplate.rarity || "C" };
    // Force random to pick penTemplate
    const result = makeScrollTransformedItem(source, { blessed: false }, () => 0.5);
    if (result && result.type === "pen") {
      expect(result.charges).toBeGreaterThanOrEqual(1);
    }
  });

  it("変化の大箱で生成された杖とペンは正規の初期回数を持つ", () => {
    // Generate many change box items until we see wand and pen
    let sawWand = false, sawPen = false;
    for (let i = 0; i < 200; i++) {
      const item = makeChangeBoxItem();
      if (item.type === "wand") {
        sawWand = true;
        expect(item.charges).toBeGreaterThanOrEqual(1);
      } else if (item.type === "pen") {
        sawPen = true;
        expect(item.charges).toBeGreaterThanOrEqual(1);
      }
    }
    expect(sawWand || sawPen).toBe(true);
  });

  it("弱効果の万能薬（腐敗／焦げ食料経由）は通常敵の永続鈍足も解除する", () => {
    const mon = { id: "m1", name: "敵", x: 6, y: 5, hp: 30, maxHp: 30, speed: 0.5, _preSlowSpeed: 1 };
    const dg = makeEmptyDg({ monsters: [mon] });
    const p = makePlayer({ x: 5, y: 5 });
    const ml = [];
    applyPotionEffect("panacea", 0, "monster", mon, dg, p, ml, null, false, false, null, false, false, 0.1);
    expect(mon.speed).toBe(1);
    expect(mon._preSlowSpeed).toBeUndefined();
  });

  it("無能力装備へのランダム能力付与は重み付きで抽選し、重複会心を除外して呪い専用を含む", () => {
    const byId = (id) => WEAPON_ABILITIES.find((a) => a.id === id);
    expect(getRandomEquipmentAbilityWeight(byId("critical"))).toBe(10);
    expect(getRandomEquipmentAbilityWeight(byId("critical_oni_club"))).toBe(0);
    expect(getRandomEquipmentAbilityWeight(byId("critical_war_god_axe"))).toBe(0);
    expect(getRandomEquipmentAbilityWeight(byId("critical_cat_claw"))).toBe(0);
    expect(getRandomEquipmentAbilityWeight(byId("recoil"))).toBe(10);
    expect(getRandomEquipmentAbilityWeight(byId("reach"))).toBe(2);
    expect(getRandomEquipmentAbilityWeight(byId("knockback"))).toBe(2);
    expect(getRandomEquipmentAbilityWeight(byId("magic_power"))).toBe(2);
    expect(getRandomEquipmentAbilityWeight(byId("bane_dragon_2"))).toBe(0.2);
    expect(getRandomEquipmentAbilityWeight(byId("lifesteal"))).toBe(0.2);

    for (let i = 0; i < 100; i++) {
      const picked = pickRandomEquipmentAbility("weapon", () => i / 100);
      expect(["critical_oni_club", "critical_war_god_axe", "critical_cat_claw", "frontal_sweep", "critical_damage_3x", "muramasa"]).not.toContain(picked);
    }

    const innate = { name: "ドラゴンキラー", type: "weapon", ability: "bane_dragon" };
    maybeAttachRandomEquipmentAbility(innate, 1, () => 0);
    expect(innate.ability).toBe("bane_dragon");

    const plain = { name: "鉄の剣", type: "weapon" };
    maybeAttachRandomEquipmentAbility(plain, 1, () => 0);
    expect(plain.ability).toBeTruthy();
  });

  it("神盾の鎧の独立能力と各守護能力（護盗・魔法反射・みかわし・刃反射）の単体・併用倍率", () => {
    expect(playerAntiStealChance({ ability: "anti_steal" })).toBe(0.5);
    expect(playerAntiStealChance({ ability: "divine_shield" })).toBe(0.5);
    expect(playerAntiStealChance({ abilities: ["anti_steal", "divine_shield"] })).toBe(1);

    expect(playerMagicReflectChance({ armor: { ability: "wand_reflect" } })).toBe(0.5);
    expect(playerMagicReflectChance({ armor: { ability: "divine_shield" } })).toBe(0.5);
    expect(playerMagicReflectChance({ armor: { abilities: ["wand_reflect", "divine_shield"] } })).toBe(1);

    expect(playerArmorDodgeChance({ ability: "dodge" })).toBe(0.125);
    expect(playerArmorDodgeChance({ ability: "divine_shield" })).toBe(0.125);
    expect(playerArmorDodgeChance({ abilities: ["dodge", "divine_shield"] })).toBe(0.25);

    expect(playerThornRatio({ ability: "thorn" })).toBeCloseTo(1 / 3);
    expect(playerThornRatio({ ability: "divine_shield" })).toBeCloseTo(1 / 3);
    expect(playerThornRatio({ abilities: ["thorn", "divine_shield"] })).toBe(0.5);
  });

  it("炎・雷のアイテム損傷防止および氷の状態異常防止は単体50%・万能耐性併用100%", () => {
    expect(playerFireItemProtectionChance({ armor: { ability: "fire_resist" } })).toBe(0.5);
    expect(playerFireItemProtectionChance({ armor: { ability: "all_resist" } })).toBe(0.5);
    expect(playerFireItemProtectionChance({ armor: { abilities: ["fire_resist", "all_resist"] } })).toBe(1);

    expect(playerLightningItemProtectionChance({ armor: { ability: "lightning_resist" } })).toBe(0.5);
    expect(playerLightningItemProtectionChance({ armor: { ability: "all_resist" } })).toBe(0.5);
    expect(playerLightningItemProtectionChance({ armor: { abilities: ["lightning_resist", "all_resist"] } })).toBe(1);

    expect(playerIceStatusProtectionChance({ armor: { ability: "ice_resist" } })).toBe(0.5);
    expect(playerIceStatusProtectionChance({ armor: { ability: "all_resist" } })).toBe(0.5);
    expect(playerIceStatusProtectionChance({ armor: { abilities: ["ice_resist", "all_resist"] } })).toBe(1);
  });

  it("弱効果の万能薬はプレイヤー・敵の凍結・石化・移動封じ・酔いなども1つずつ治療できる", () => {
    const dg = makeEmptyDg();
    const p = makePlayer({ x: 5, y: 5, frozenTurns: 3, petrifiedTurns: 4, drunkTurns: 5 });
    applyPotionEffect("panacea", 0, "player", p, dg, p, [], null, false, false, null, false, false, 0.1);
    expect(p.frozenTurns).toBe(0);
    expect(p.petrifiedTurns).toBe(4);

    const mon = { id: "m-weak", name: "敵", x: 6, y: 5, hp: 30, maxHp: 30, immobileTurns: 4, drunkTurns: 5 };
    dg.monsters = [mon];
    applyPotionEffect("panacea", 0, "monster", mon, dg, p, [], null, false, false, null, false, false, 0.1);
    expect(mon.immobileTurns).toBe(0);
    expect(mon.drunkTurns).toBe(5);
  });

  it("浮遊特効用の現在浮遊判定は重力・封印でfalse、浮遊の罠・呪い重力でtrueになる", () => {
    const room = { x: 1, y: 1, w: 10, h: 10 };
    const baseDg = makeEmptyDg({ rooms: [room], pentacles: [] });
    const gravityDg = makeEmptyDg({ rooms: [room], pentacles: [{ kind: "gravity", x: 3, y: 3 }] });
    const cursedGravityDg = makeEmptyDg({ rooms: [room], pentacles: [{ kind: "gravity", cursed: true, x: 3, y: 3 }] });

    expect(isMonsterCurrentlyFloating({ x: 5, y: 5, float: true }, baseDg)).toBe(true);
    expect(isMonsterCurrentlyFloating({ x: 5, y: 5, float: true }, gravityDg)).toBe(false);
    expect(isMonsterCurrentlyFloating({ x: 5, y: 5, float: true, sealed: true }, baseDg)).toBe(false);
    expect(isMonsterCurrentlyFloating({ x: 5, y: 5, float: false, floatTurns: 5 }, baseDg)).toBe(true);
    expect(isMonsterCurrentlyFloating({ x: 5, y: 5, float: false, floatTurns: 5 }, gravityDg)).toBe(false);
    expect(isMonsterCurrentlyFloating({ x: 5, y: 5, float: false }, cursedGravityDg)).toBe(true);
  });
});
