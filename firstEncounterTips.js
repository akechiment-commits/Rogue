const MAIN_DUNGEON_TYPES = new Set(["beginner", "intermediate", "advanced", "legend"]);

export const FIRST_ENCOUNTER_TIPS = Object.freeze({
  unidentified_item: { title: "正体不明の道具", trigger: "未識別の薬・巻物・杖・指輪・ペン・壺・魔法書を拾う", text: ["未識別の道具は、見た目では効果が分からない。", "使うか鑑定すると正体が分かる。"] },
  item_potion: { title: "薬", trigger: "初めて薬を拾う", text: ["薬は飲む・投げる・食料にかけることができる。", "未識別なら、敵のいない場所で試すこと。"] },
  item_scroll: { title: "巻物", trigger: "初めて巻物を拾う", text: ["巻物は読むと効果が発動する。", "未識別なら、周囲に敵がいないか確認してから読むこと。"] },
  item_weapon: { title: "武器", trigger: "初めて武器を拾う", text: ["装備すると攻撃力が上がる。", "装備前に＋値・能力・呪いを確認すること。"] },
  item_armor: { title: "防具", trigger: "初めて防具を拾う", text: ["装備すると防御力が上がる。", "装備前に＋値・能力・呪いを確認すること。"] },
  item_arrow: { title: "矢", trigger: "初めて矢を拾う", text: ["装備すると遠くの敵を攻撃できる。", "撃つたびに数が減る。"] },
  item_wand: { title: "杖", trigger: "初めて杖を拾う", text: ["振った方向の対象に効果を与える。", "残り回数と、魔法弾の反射に注意。"] },
  item_pen: { title: "ペン", trigger: "初めてペンを拾う", text: ["足元に魔方陣を描く道具。", "効果は種類と祝福・呪いで変わる。"] },
  item_marker: { title: "魔法の筆", trigger: "初めて魔法の筆を拾う", text: ["白紙の巻物に魔法を書き込める。", "書き込みにはインクを使う。"] },
  item_ring: { title: "指輪", trigger: "初めて指輪を拾う", text: ["装備している間、効果が働き続ける。", "指輪は2個まで装備できる。"] },
  item_spellbook: { title: "魔法書", trigger: "初めて魔法書を拾う", text: ["読むと魔法を覚え、その場で発動する。", "MPが足りないと反動を受けるため、未識別なら注意。"] },
  item_pot: { title: "壺", trigger: "初めて壺を拾う", text: ["道具を入れて使う壺がある。", "種類と容量を確認すること。"] },
  item_food: { title: "食料", trigger: "初めて食料を拾う", text: ["食べると満腹度が回復する。", "空腹になる前に食べること。"] },
  item_gem: { title: "宝石", trigger: "初めて宝石を拾う", text: ["宝石は店で売ると金貨になる。", "買った店から遠い階の店で売るほど高く売れる。"] },
  item_bottle: { title: "空き瓶", trigger: "初めて空き瓶を拾う", text: ["泉で水をくんだり、敵に投げたりできる。", "投げて敵を倒すと、瓶は薬に変わる。"] },
  item_gold: { title: "金貨", trigger: "初めて金貨を拾う", text: ["金貨は店で使える。", "地上へ持ち帰ると銀行に預けられる。"] },
  blessing_curse: { title: "祝福と呪い", trigger: "道具や魔方陣が祝福・呪いの影響を受ける", text: ["祝福された道具は効果が強まり、呪われた道具は効果が反転・弱体化する。", "祝呪が分からないまま使う時は注意。"] },
  trap: { title: "隠れた罠", trigger: "隠れた罠が作動する、罠探しで発見する、または足元から罠を起動する", text: ["罠は普段は見えず、踏むと作動して見えるようになる。", "Sキー（モバイルは「罠」ボタン）で周囲を探せる。"] },
  shop: { title: "ダンジョン内の店", trigger: "ダンジョン内の店へ入る", text: ["店の道具は拾っても未払いのまま。", "代金を払わずに店を出ると泥棒扱いになる。"] },
  spring: { title: "泉", trigger: "初めて泉の上に乗る、または横から存在を調べる", text: ["泉では水を飲んだり、道具を浸したりできる。", "使うと枯れることがある。"] },
  bigbox: { title: "大箱", trigger: "初めて大箱の上に乗る、または横から存在を調べる", text: ["道具を投げ入れると、箱の種類に応じた効果が起きる。", "中身は箱を壊すと取り出せる。"] },
  gacha_machine: { title: "ガチャマシーン", trigger: "足元・正面・フロア一覧からガチャマシーンを調べる", text: ["1000Gで景品が1個出る（各台100個のBox制）。", "店内の台を壊すと泥棒扱いになる。"] },
  dimensional_vault: { title: "次元宝物庫", trigger: "次元宝物庫の部屋へ入る", text: ["中の道具は、時間が経つと消える。", "残りターンを見て、欲しい物から拾うこと。"] },
  wandering_merchant: { title: "行商人", trigger: "行商人に話しかける", text: ["その場で道具を売買できる。", "攻撃すると敵対する。"] },
  altar: { title: "祭壇", trigger: "祭壇を調べる", text: ["食料を捧げると別の道具が返ってくる。", "捧げるほど、良い返礼品が出やすくなる。"] },
  monster_house: { title: "モンスターハウス", trigger: "モンスターハウスへ入り、部屋が起動する", text: ["部屋中の敵が一斉に目覚める。", "入口へ戻るか、道具を使って切り抜けること。"] },
  goal_item: { title: "目標アイテム", trigger: "ダンジョンの目標アイテムを拾う", text: ["拾っただけではクリアにならない。", "地上まで持ち帰ること。"] },
  low_hp: { title: "瀕死", trigger: "HPが最大値の25%以下になる", text: ["HPが残り少ない。", "回復するか、敵から離れて逃げること。"] },
  hunger: { title: "空腹", trigger: "満腹度が25以下になる", text: ["満腹度が0になると、歩くたびにHPが減る。", "食料は早めに食べること。"] },
  inventory_full: { title: "持ち物がいっぱい", trigger: "所持数が上限に達する", text: ["持ち物が満杯だと、新しい道具を拾えない。", "道具欄（Xキー）の「足元」ページで整理できる。"] },
  cursed_equipment: { title: "呪われた装備", trigger: "呪いが判明した武器・防具・矢・指輪を装備している", text: ["呪われた装備は、通常は外せない。", "泉に浸すと外れて泉へ落ちるが、呪いは解けず、武器・防具は錆びる。"] },
  poison: { title: "毒", trigger: "毒状態になる", text: ["毒は毎ターンHPを減らし、自然回復を止める。", "攻撃力も下がり、毒が切れても戻らないため、解毒すること。"] },
  confusion: { title: "混乱", trigger: "混乱状態になる", text: ["移動や攻撃の方向が乱れる。", "敵から離れて、効果が切れるのを待つこと。"] },
  intoxication: { title: "酔いと酩酊", trigger: "酒で酔い状態になる", text: ["酔うと移動・攻撃の方向が8分の1の確率で乱れ、重ねて酒を受けると酩酊して毎回乱れる。", "酩酊中にさらに酒を受けると昏睡し、嘔吐することがある。"] },
  action_disabled: { title: "行動不能", trigger: "睡眠・金縛り状態になる", text: ["睡眠・金縛り中は動けない。", "効果が切れるまで待つしかない。"] },
  slow: { title: "鈍足", trigger: "鈍足状態になる", text: ["鈍足中は2ターンに1回しか動けない。", "敵と距離を取ること。"] },
  immobile: { title: "移動不能・拘束", trigger: "移動封じ・凍結・敵の拘束を受ける", text: ["移動できなくても、攻撃や道具は使えることがある。", "テレポートなどで脱出すること。"] },
  magic_seal: { title: "魔法封印", trigger: "魔法封印状態になる", text: ["魔法・杖・巻物が使えない。", "物理攻撃や薬で対処すること。"] },
  attack_seal: { title: "攻撃封印", trigger: "攻撃封印状態になる", text: ["通常攻撃ができない。", "杖や投擲などで対処すること。"] },
  mp_recovery_block: { title: "MP回復禁止", trigger: "MP回復禁止状態になる", text: ["MP回復だけが封じられ、杖・巻物・魔法の使用自体は制限されない。", "効果が切れるまでMPを温存すること。"] },
  darkness: { title: "暗闇", trigger: "暗闇状態になる", text: ["視界が1マスになり、巻物も読めない。", "明かりや治療で視界を戻すこと。"] },
  bewitch: { title: "幻惑", trigger: "幻惑状態になる", text: ["見た目や「見渡す」の情報が信用できない。", "地形を頼りに安全な場所へ退くこと。"] },
  floating: { title: "浮遊", trigger: "浮遊状態になる", text: ["罠と深い水を踏まずに移動できる。", "階段は使えないため、効果時間に注意。"] },
  soaked: { title: "ずぶ濡れ", trigger: "ずぶ濡れ状態になる", text: ["炎・爆発に強く、雷・氷に弱くなる。", "水の飛沫や水中歩行などで付与される。"] },
  oily: { title: "油まみれ", trigger: "油まみれ状態になる", text: ["炎・爆発のダメージが増える。", "水で油を落としてから戦うこと。"] },
  pot_confined: { title: "壺の中に閉じ込められた", trigger: "とじこめの壺へ入る", text: ["壺の中では一定ターン動けない。", "水中では毎ターンダメージを受ける。"] },
  wall_walk: { title: "壁抜け", trigger: "壁抜け状態になる", text: ["壁の中を移動できる。", "効果が切れる前に床へ戻ること。"] },
  reverse: { title: "ダメージと回復の逆転", trigger: "逆転状態になる", text: ["ダメージと回復の効果が逆になる。", "回復薬を使うとダメージを受けるため注意。"] },
  deep_water: { title: "深い水", trigger: "深い水へ入ろうとする、または深い水へ入る", text: ["深い水へは、浮遊か水中呼吸の指輪がないと歩いて入れない。", "水中呼吸中は、水底の道具を拾える。"] },
  ice_floor: { title: "氷で床を作る", trigger: "氷の杖・氷の魔法・氷ブレスで深い水を凍らせる", text: ["氷の杖・氷の魔法・氷ブレスは、深い水を凍らせて床にできる。", "凍らせたマスは歩いて通れる。沈んだ道具も床へ戻る。"] },
  pentacle: { title: "魔方陣", trigger: "魔方陣の上へ乗る", text: ["魔方陣の効果は種類と祝福・呪いで変わる。", "「見渡す」で性質を確認すること。"] },
  boss: { title: "ボス", trigger: "初めてボスを視界に入れる", text: ["ボスは強力な固有行動を持つ。", "道具を組み合わせて戦い、豪華な専用報酬を狙うこと。"] },
  special_floor: { title: "特殊なフロア", trigger: "通常と異なる構造のフロアへ初めて入る", text: ["通常と違う構造のフロア。", "階段と退路を先に確認すること。"] },
  statue: { title: "石像", trigger: "石像を調べる、または石像へ移動しようとする", text: ["歩いてぶつかっても壊れず、止まるだけ。", "攻撃して壊すと道具と強敵が出て、爆発で壊すとどちらも出ない。"] },
  vent: { title: "風穴", trigger: "風穴の上へ乗る", text: ["近くでは矢や投擲物が風向きへ曲がる。", "杖や魔法弾には影響しない。"] },
  hidden_room: { title: "隠し部屋・宝物庫", trigger: "隠し部屋または宝物庫を発見する", text: ["隠し部屋には道具があるが、罠や敵もいる。", "罠を探してから入り、退路を確保すること。"] },
  item_mimic: { title: "アイテムモドキ", trigger: "床の道具に化けた敵が正体を現す", text: ["道具に化けた敵は、拾おうとすると襲ってくる。", "離れて攻撃すること。"] },
  item_lost: { title: "道具・金貨を奪われた", trigger: "敵や罠に道具・金貨を盗まれる、または弾き飛ばされる", text: ["盗まれた道具は、敵を倒すと戻ることがある。", "弾き飛ばされた道具は同じ階を探すこと。"] },
  item_destroyed: { title: "道具の消失・水濡れ", trigger: "炎・爆発・水などで所持品や床の道具が失われる、または白紙になる", text: ["炎・爆発・水などで道具が壊れたり、白紙になったりする。", "耐性のある装備で守ること。"] },
  wand_wall_reflect: { title: "杖の魔法弾の反射", trigger: "初めて杖を拾う", text: ["杖の魔法弾は壁で反射し、自分へ戻ってくることがある。", "振る前に弾道を確認すること。"] },
  time_bomb: { title: "時限爆弾", trigger: "時限爆弾の罠が作動する", text: ["表示されたターンが過ぎると、周囲5×5が爆発する。", "爆心地から離れるか、消火すること。"] },
  reflection: { title: "反射", trigger: "投擲物・矢・杖・魔法などが反射される", text: ["飛び道具や魔法を跳ね返す敵・装備がある。", "近接攻撃や封印で対処すること。"] },
  enemy_bone_revival: { title: "敵の骨", trigger: "敵を倒したあとに復活する骨が残る", text: ["骨からは5ターン後に敵が復活することがある。", "投擲物や炎の杖で骨を壊すこと。"] },
  mp_revival: { title: "MPによる復活", trigger: "HPが0になったとき、残りMPで復活する", text: ["HPが0になっても、MPが残っていればMPをHPにして復活する。", "復活後1000ターンはMPが回復しない。"] },
  revival_pentacle: { title: "復活の魔方陣", trigger: "復活の魔方陣の力でHP全回復する", text: ["復活の魔方陣はHP0の対象を復活させる。", "呪われていると、復活を封じる。"] },
  fake_stair: { title: "偽階段", trigger: "階段に化けた罠を踏む", text: ["階段に見える罠がある。", "罠探しや遠距離攻撃で確かめること。"] },
  shop_theft: { title: "泥棒扱い", trigger: "未払いの商品を持って店外へ出る", text: ["未払いの商品を持って店を出たため、泥棒扱いになった。", "店主や警備員から逃げるか、戦うこと。"] },
  equipment_broken: { title: "装備の劣化・破損", trigger: "装備が錆びる、または耐久を使い切って壊れる", text: ["錆びると装備の＋値が下がる。", "耐久のある装備は、使い切る前に交換すること。"] },
  long_stay: { title: "長居の危険", trigger: "同じ階に1000ターン以上滞在し、長居専用の強敵が現れる", text: ["同じ階に長くいると追跡者が現れる。", "用事を済ませたら早めに進むこと。"] },
  forced_move: { title: "強制移動", trigger: "敵や罠に吹き飛ばされる、引き寄せられる、または位置を変えられる", text: ["吹き飛ばしや引き寄せで位置を変えられる。", "壁や罠の位置に注意すること。"] },
  elemental_combat: { title: "属性弱点", trigger: "炎・氷・雷などの弱点特効を初めて発生させる", text: ["弱点属性で攻撃すると大ダメージになる。", "油まみれ・水濡れなどの状態も活用すること。"] },
});

export function getFirstEncounterTip(key, dungeonType, seenTips = []) {
  if (!MAIN_DUNGEON_TYPES.has(dungeonType)) return null;
  if (seenTips instanceof Set ? seenTips.has(key) : seenTips.includes(key)) return null;
  const tip = FIRST_ENCOUNTER_TIPS[key];
  return tip ? { key, ...tip } : null;
}

export function getSeenFirstEncounterTips(seenTips = []) {
  const seen = seenTips instanceof Set ? seenTips : new Set(seenTips || []);
  return Object.entries(FIRST_ENCOUNTER_TIPS)
    .filter(([key]) => seen.has(key))
    .map(([key, tip]) => ({ key, name: tip.title, ...tip }));
}

const IDENTIFIED_TYPES = new Set(["potion", "scroll", "wand", "ring", "pen", "marker", "spellbook", "pot"]);
const ITEM_PICKUP_TIP_KEYS = Object.freeze({
  potion: "item_potion",
  scroll: "item_scroll",
  weapon: "item_weapon",
  armor: "item_armor",
  arrow: "item_arrow",
  wand: "item_wand",
  pen: "item_pen",
  marker: "item_marker",
  ring: "item_ring",
  spellbook: "item_spellbook",
  pot: "item_pot",
  food: "item_food",
  gem: "item_gem",
  bottle: "item_bottle",
  gold: "item_gold",
});

export function isUnidentifiedEncounterItem(item, ident, allBcKnown = false) {
  if (!item || allBcKnown || item.fullIdent || !IDENTIFIED_TYPES.has(item.type)) return false;
  let identKey = null;
  if (item.type === "potion") identKey = `p:${item.effect}`;
  else if (item.type === "scroll" && item.effect !== "blank") identKey = `s:${item.effect}`;
  else if (item.type === "wand") identKey = `w:${item.effect}`;
  else if (item.type === "ring") identKey = `r:${item.effect}`;
  else if (item.type === "pen") identKey = `n:${item.effect}`;
  else if (item.type === "pot") identKey = `o:${item.potEffect}`;
  else if (item.type === "spellbook" && item.spell) identKey = `b:${item.spell}`;
  if (!identKey || identKey.endsWith(":undefined")) return false;
  return !(ident instanceof Set ? ident.has(identKey) : (ident || []).includes(identKey));
}

export function getFirstEncounterPickupTipKeys(item, ident, allBcKnown = false) {
  const keys = [];
  if (isUnidentifiedEncounterItem(item, ident, allBcKnown)) keys.push("unidentified_item");
  const itemTipKey = ITEM_PICKUP_TIP_KEYS[item?.type];
  if (itemTipKey) keys.push(itemTipKey);
  if (item?.blessed || item?.cursed) keys.push("blessing_curse");
  if (item?.type === "wand") keys.push("wand_wall_reflect");
  return keys;
}

const SPECIAL_FLOOR_TYPES = new Set(["bigRoom", "middleRoom", "miniRoom", "shoppingMall", "spinFloor", "corridorFloor", "gridRoom", "treasureRoom", "ringCorridorFloor", "caveFloor", "floodedFloor", "twinWingFloor"]);

export function getFirstEncounterStateTipKeys(session, { isDeepWater = false } = {}) {
  const p = session?.player;
  const dg = session?.dungeon;
  if (!p || !dg) return [];
  const keys = [];
  const equipped = [p.weapon, p.armor, p.arrow, ...(p.rings || [])].filter(Boolean);
  const hasKnownCurse = equipped.some((item) => item.cursed && (session.allBcKnown || item.fullIdent || item.bcKnown));
  const visibleBoss = (dg.monsters || []).some((monster) => monster.isBoss && dg.visible?.[monster.y]?.[monster.x]);
  if (p.hp > 0 && p.maxHp > 0 && p.hp <= p.maxHp * 0.25) keys.push("low_hp");
  if ((p.hunger ?? p.maxHunger ?? 100) <= 25) keys.push("hunger");
  if ((p.inventory?.length || 0) >= (p.maxInventory || 30)) keys.push("inventory_full");
  if (hasKnownCurse) keys.push("cursed_equipment");
  if (p.poisoned || (p.poisonedTurns || 0) > 0) keys.push("poison");
  if ((p.confusedTurns || 0) > 0) keys.push("confusion");
  if ((p.drunkTurns || 0) > 0 || (p.drunkenTurns || 0) > 0) keys.push("intoxication");
  if ((p.sleepTurns || 0) > 0 || (p.paralyzeTurns || 0) > 0) keys.push("action_disabled");
  if ((p.slowTurns || 0) > 0 || p.slowSkip) keys.push("slow");
  if ((p.immobileTurns || 0) > 0 || (p.frozenTurns || 0) > 0 || p.capturedBy) keys.push("immobile");
  if ((p.sealedTurns || 0) > 0) keys.push("magic_seal");
  if ((p.attackSealTurns || 0) > 0) keys.push("attack_seal");
  if ((p.mpSealTurns || 0) > 0) keys.push("mp_recovery_block");
  if ((p.darknessTurns || 0) > 0) keys.push("darkness");
  if ((p.bewitchedTurns || 0) > 0) keys.push("bewitch");
  if ((p.floatTurns || 0) > 0) keys.push("floating");
  if ((p.soakedTurns || 0) > 0) keys.push("soaked");
  if ((p.oilyTurns || 0) > 0) keys.push("oily");
  if ((p.potConfinedTurns || 0) > 0) keys.push("pot_confined");
  if ((p.wallWalkTurns || 0) > 0) keys.push("wall_walk");
  if ((p.reverseTurns || 0) > 0) keys.push("reverse");
  if (isDeepWater) keys.push("deep_water");
  if ((dg.pentacles || []).some((pc) => pc.x === p.x && pc.y === p.y)) keys.push("pentacle");
  if (visibleBoss) keys.push("boss");
  if (SPECIAL_FLOOR_TYPES.has(dg.floorType)) keys.push("special_floor");
  return keys;
}

export const FIRST_ENCOUNTER_MESSAGE_RULES = Object.freeze([
  { key: "fake_stair", pattern: /が罠に化けた！/ },
  { key: "shop_theft", pattern: /泥棒扱い|店から盗んで逃げた/ },
  { key: "long_stay", pattern: /長居しすぎたせいか/ },
  { key: "time_bomb", pattern: /時限爆弾の罠が作動！|時限爆弾の罠：あと/ },
  { key: "deep_water", pattern: /水に阻まれた。/ },
  { key: "ice_floor", pattern: /氷が水を凍らせた！|水や泉が凍りついた！/ },
  { key: "hidden_room", pattern: /隠し部屋を発見|宝物庫を発見/ },
  { key: "item_mimic", pattern: /アイテムモドキ.*正体を現した|強アイテムモドキ.*正体を現した|アイテムモドキ王.*正体を現した/ },
  { key: "item_lost", pattern: /を盗んだ！|金貨\d+枚を盗ん|どこかへ飛んでいった|弾き飛ばし/ },
  { key: "equipment_broken", pattern: /が錆びた！|が壊れてしまった！/ },
  { key: "item_destroyed", pattern: /燃えてなくなった|割れてなくなった|水に濡れて白紙になった|文字が消えた！→白紙/ },
  { key: "reflection", pattern: /跳ね返され|跳ね返した|跳ね返ってきた|反射された/ },
  { key: "revival_pentacle", pattern: /復活の魔方陣の力/ },
  { key: "mp_revival", pattern: /残りMP\d+でHP\d+として復活/ },
  { key: "enemy_bone_revival", pattern: /骨から.*復活|骨が残った/ },
  { key: "statue", pattern: /石像がある/ },
  { key: "vent", pattern: /風穴がある/ },
  { key: "forced_move", pattern: /吹き飛ばされた|引き寄せられ|場所を入れ替えられ/ },
  { key: "elemental_combat", pattern: /弱点特効|弱点×|雷弱点！|油まみれ×2/ },
]);

export function getFirstEncounterMessageTipKeys(messages) {
  const text = (messages || []).map((message) => typeof message === "string" ? message : message?.text || "").join("\n");
  return FIRST_ENCOUNTER_MESSAGE_RULES.filter(({ pattern }) => pattern.test(text)).map(({ key }) => key);
}
