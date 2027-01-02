import { isStatusImmune, statusResultMessage } from "./statusDuration.js";
import { monsterOccupiesCell, monsterBodySize, monsterBodyCells, monsterPointDistance, monsterDistance, monsterBounds, canPlaceMonsterBody } from "./monsterGeometry.js";
import { releaseInvalidCapture } from "./captureRules.js";
import { isRevivalSuppressedAt, REVIVAL_SUPPRESS_MSG } from "./revivalRules.js";
import { castMeteor, canCastMeteor } from './meteor.js';
import { castPetroBreath, canCastPetroBreath } from './petroBreath.js';
import {
  canUseChiranikuttsunnokuSpecial,
  chiranikuttsunnokuEarthbreaker,
  chiranikuttsunnokuDeathScissors,
  getVenomStingOriginAndDir,
  chiranikuttsunnokuVenomSting,
  chiranikuttsunnokuSharpStrike,
  setChiranikuCombatDeps,
} from './chiranikuttsunnoku.js';
import {
  canUseTaisaijinSpecial,
  isFarLineToPlayer as isTaisaijinFarLine,
  taisaijinHypnosis,
  taisaijinBlazeSpike,
  taisaijinRefresh,
  setTaisaijinCombatDeps,
} from './taisaijin.js';
import { absorbGelCubeProjectile } from "./synthMonster.js";
import {
  canUseOhplentySpecial,
  isFarLineToPlayer as isOhplentyFarLine,
  ohplentyPullPlayer,
  castCaswack,
  ohplentyDeathTrap,
} from './ohplenty.js';
import {
  canUseMireuSpecial,
  isMireuFarLine,
  mireuHyperthermicBreath,
  mireuSpikeFlail,
  mireuAbsoluteTerror,
} from './mireu.js';
import {
  getHexachromaticBreathLine,
  hexachromaticFireBreath,
  hexachromaticWindBreath,
  hexachromaticDarkBreath,
  hexachromaticEarthquake,
  hexachromaticLightning,
  hexachromaticVicoloLiberatio,
  setHexachromaticCombatDeps,
} from './hexachromatic.js';
import {
  getOmegaShinryuLine, chooseOmegaAttack, chooseShinryuAttack,
  queueOmegaShinryuAttack, castOmegaMustardBomb, castOmegaStatusRay,
  castOmegaAtomicRay, castShinryuAtomicRay,
  castShinryuLightning, castShinryuMightyGuard,
  attackOmegaShinryuAdjacentCells, hasPendingOmegaShinryuCharge, setOmegaShinryuCombatDeps,
} from './omegaShinryu.js';
import {
  getAbsoluteVirtueLine, castAbsoluteVirtueAeroga, castAbsoluteVirtuePull,
  castAbsoluteVirtueGoddessBlessing,
} from './absoluteVirtue.js';
import { installShinryuMightyGuardHpHook } from './mightyGuardHp.js';
import {
  rng, pick, uid, MW, MH, FARCAST_RANGE, T, DRO, removeFloorItem, clearDimensionalVaultItemCounter, itemAt,
  ensureItemMimicFloorItems, clamp, findVulnPentacle, hasAbility, hasGravityPentacle, hasCursedGravityPentacle,
  getDodgePentacleMode, isEvasionDisabledByStatus, shuffle, randomTeleportDest, consumeBarrier, calcAtkDefDmg, clampDmgFixed,
  calcPlayerDefense, stepProjectile, getWindAt, ensureMonsterWindDir, playerHpEffectLabel, playerDopingMultiplier,
  resolveRuntimeSpawnPoolFloor, checkPlayerPhysicalAttackEvasion, checkMonsterEvasion,
  rollArmorDodge, playerThornRatio, rollAntiSteal
} from "./utils.js";
import { weakenOrClearParalysis, resolveItemName, getFarcastMode, absorbProjectileIntoMonster, placeItemAt, makeStone, makeRightStone, makeMagicStone, makeArrow, makeStrongArrow, makePiercingArrow, applyLightningToInventory, hasFireResist, hasIceResist, rollIceStatusProtection, reduceFireDamage, reduceIceDamage, reduceWaterDamage, fireResistDamageLabel, iceResistDamageLabel, waterResistDamageLabel, hasCursedExplosionPentacle, isFireExplosionNullified, hasCursedTeleportPentacle, killMonster, doExplosion, fireTrapItem, cookFoodMeta, genFood, soakItemIntoSpring, TRAPS, pickTrap, createTrapInstance, rotFood, burnFoodItem, recookYabaiFood, splashPotion, scatterPotContents, getBlessMultiplier, hasRingEffect, hasPlayerMagicReflect, playerMagicReflectLabel, SOBURO_T, maybeKatanaToSoboro, CHARGED_FUZZBALL_T, throwItemAlongLine, dropProjectileAtFeetByGravity, resolveMonsterForcedMoveLanding, inMagicSealRoom, removeTrap, trapStepBreakChance, maybeBreakTrapAfterStep, applyWaterGunToInventory, applySoakedStatus, applySoakedStatusToMonster, hasWaterProof, freezeWaterTile, applyWaterIceFreeze, isPlayerOnWater, applyFrozenPhysicalMult, frozenPhysicalLabel, getFixtureItemDeps, applyPlayerTrip, launchMonsterHomingProjectile, destroyEnemyHomingProjectileAt, pushEntity, blockPlayerStatus, applyPlayerSeal, imprisonPotRemainingCapacity, potOccupancyCount, potConsumesInsertedContent, canMonsterSurviveOnWater, detonateNitroBox, isItemProtected, isPlayerPermanentTrapVisible, isPlayerTrapVisible, canStealInventoryItem, maybeDisguiseGeneratedItem, revealHitokuibakoOnItemChange, revealHitokuibakoItem, triggerThrownItemLandingTrap } from "./items.js";
import { pushMonsterBoltAnim, pushSplashAnim, pushBoltAnim, pushAnim, pushPlayerKnockbackAnim } from "./animEvents.js";
import { unequipPlayerItem } from "./equipmentEffects.js";
import { hitStatueWithAction, setStatueSpawnHandler } from "./fixtures.js";
import { crumbleYabaiFood, crumbleFloorYabaiFood } from "./items.js";
import { statueAt } from "./fixtureQueries.js";
import { blockLargeMonsterStatus, startLargeMonsterStatusCooldown } from "./largeMonsterStatus.js";
import { registerMonsterRuntime, wakeIfDormant } from "./monsterRuntime.js";
import { applyDamageToMonster } from "./monsterDamage.js";
import { statusTurns, applyPlayerParalyze, applyPlayerPoison, applyPlayerConfusion, applyMonsterDarkness, applyMonsterParalyze, isAttackSealed, installMonsterHpHook, resolveParalysisHit } from "./statusDuration.js";
import { isAlcoholDirectionRandomized } from "./intoxication.js";
import { interruptPlayerSleep } from "./turnUpkeep.js";
import { plName } from "./playerLabel.js";
import { trackItem, trackTrap } from "./DiscoveryTracker.js";
import { advancedMonsterAllowed, advancedMonsterSpawnLevel, advancedMonsterAffinityMultiplier } from "./advancedMonsterRules.js";
import { intermediateMonsterAllowed, intermediateMonsterSpawnLevel, intermediateMonsterPackMultiplier } from "./intermediateMonsterRules.js";
import {
  legendMonsterAllowed,
  legendMonsterSpawnLevel,
  legendMonsterSpawnWeight,
  legendMonsterAffinityMultiplier,
} from "./legendMonsterRules.js";
import { trapPoolForDungeon } from "./dungeonContent.js";
import { isWanderingNpc } from "./wanderingAdventurer.js";
import { formatEquipmentPlusChange } from "./inventoryLabel.js";
import { beginNpcRetaliation } from "./npcRetaliation.js";
import {
  addArmorBreathBuff, getArmorBreathDefBonus, ARMOR_BREATH_DEF_BONUS,
  addDiamondWeaponBuff, getDiamondWeaponAtkBonus, DIAMOND_WEAPON_ATK_BONUS,
} from "./monsterBuffs.js";

/* ボスモジュールへ戦闘関数を登録する（循環依存の回避。関数宣言は巻き上げられるため、この時点で参照できる） */
setChiranikuCombatDeps({ _resolveBolt, hasLOS, monsterAttackPlayer });
setTaisaijinCombatDeps({ hasLOS });
setHexachromaticCombatDeps({
  monsterAttackPlayer,
  monsterShootWaterGun,
  scaleMonFireDmg,
  weakenOrClearParalysis,
  interruptPlayerSleep,
});
setOmegaShinryuCombatDeps({
  monsterAttackPlayer,
  monsterCanInteractAtRange,
  castFireBreath: hexachromaticFireBreath,
  resolveStatusRay: resolveOmegaShinryuStatusRay,
  findRoom,
  inMagicSealRoom,
  interruptPlayerSleep,
  weakenOrClearParalysis,
});

const MONSTER_SPECIAL_RATE = Object.freeze({
  ranged: 0.50,
  room: 0.20,
  floor: 0.10,
  status: 0.25,
  defDown: 0.15,
  steal: 0.50,
  rust: 0.50,
  buff: 0.25,
  barrier: 0.50,
  heal: 0.50,
  selfDestruct: 0.50,
});
const DANGEROUS_PETAL_SPECIAL_RATE = Object.freeze({ adjacent: 0.25, ranged: 0.125 });
export const STATUS_WAND_EFFECTS = Object.freeze(["curse_wand", "confuse_wand", "sleep_wand", "teleport_wand", "slow_wand"]);
export const ELEMENTAL_WAND_EFFECTS = Object.freeze(["fire_wand", "lightning", "ice_wand"]);
const GWEN_VETERAN_WAND_EFFECTS = Object.freeze(["slow_wand", "confuse_wand", "sleep_wand", "darkness_wand"]);
const FLOCK_MAGIC_EFFECTS = Object.freeze(["fire_bolt", "ice_wand", "poison_bolt", "curse_wand"]);
export const FLOCK_MAGIC_MP_COSTS = Object.freeze({
  fire_bolt: 10, ice_wand: 10, poison_bolt: 8, curse_wand: 10, teleport_magic: 8, summon_monster: 20,
  sleep_bolt: 8, drain_hp: 14, lightning_magic: 18, reflect_magic: 12,
  guard_magic: 12, flame_mantle: 12, purify_magic: 10, clone_magic: 20,
  self_destruct_magic: 7,
});
const FLOCK_REVENGE_ATTACK_EFFECTS = Object.freeze([
  ...FLOCK_MAGIC_EFFECTS, "drain_hp", "sleep_bolt",
]);
const FLOCK_REVENGE_ROOM_EFFECTS = Object.freeze([
  "lightning_magic", "reflect_magic", "guard_magic", "flame_mantle",
]);
export const FLOCK_SPELL_LINES = Object.freeze({
  fire_bolt: Object.freeze([
    "紅蓮よ、周囲ごと灰燼に帰せ！巻き込み？それは演出だ！",
    "燃え盛れ炎！敵だけを焼け！……細かい指定はできない！",
    "火焔よ、派手に爆ぜろ！避難訓練は各自で済ませておけ！",
    "業火よ、すべてを焼き尽くせ！消火器の位置は把握していない！",
    "灼熱の炎球！直撃すれば消し炭！外れたら壁が焦げる！",
    "燃え上がれ！我が激情の赤き炎！火力調節ボタンは壊れている！",
  ]),
  ice_wand: Object.freeze([
    "絶対零度の氷獄よ！このあと衣替えする！",
    "氷獄の鎖よ、時を止めて跪かせよ！暖房は切っておいた！",
    "凍てつけ！手加減？氷の温度に聞いてくれ！",
    "白銀の吹雪よ、永遠の静寂を与えよ！霜焼けには注意しろ！",
    "凍れ！我が絶対零度の魔力！……ちょっと手が悴んできた！",
    "氷結の刃よ！カキ氷のシロップは各自で用意せよ！",
  ]),
  poison_bolt: Object.freeze([
    "紫毒よ、魂まで蝕め！解毒薬は持っていない！",
    "猛毒よ、敵を侵せ！毒消しの指輪は反則だからな！",
    "毒をもって毒を制す！なお解毒剤の在庫はゼロ！",
    "深淵の劇毒よ、五臓六腑を溶かせ！味見はしていない！",
    "紫煙の毒霧！うがいと手洗いは効かないぞ！",
    "毒胞子よ弾けろ！換気扇は回していない！",
  ]),
  curse_wand: Object.freeze([
    "禁忌の契約よ、その運命を呪縛せよ！まず持ち物からだ！",
    "呪われし運命よ！呪う品はちゃんと選んでね！",
    "深淵の呪詛！本当に呪われると困るのは私も同じ！",
    "黒き呪縛よ！所持品をすべて重くせよ！おはらいはお断りだ！",
    "運命の糸を呪い縛れ！お祓い棒はへし折っておいた！",
    "呪縛の刻印！後悔してもクーリングオフは効かない！",
  ]),
  summon_monster: Object.freeze([
    "深淵の眷属よ集え！数は……来た者に任せる！",
    "我が魔力に応えよ！この階の誰か、至急集合！",
    "召喚陣よ開け！名簿は現地調達だ！",
    "冥府の軍勢よ、喚び声に応えよ！交通費は出ない！",
    "いでよ魔獣！……ちゃんと味方の認識はあるな！？",
    "我がしもべ達よ、蹂躙せよ！定員オーバーは自己申告で！",
  ]),
});
export const FLOCK_TELEPORT_LINES = Object.freeze([
  "近い近い！……こほん、紫電転移！",
  "我に触れるな！あっ、もう目の前！？転移！",
  "空間よ、扉を開け！出口はそっちじゃない！",
  "間合いが近すぎる！パーソナルスペースを確保！転移！",
  "深淵の歪みへ跳躍！……着地点の床は抜けてないな！？",
  "フフフ、捉えられるか？……あっ、壁にぶつかりそう！転移！",
]);
export const FLOCK_DEATH_LINES = Object.freeze([
  "深淵へ還る時が来たか……って、本当に消えちゃうの！？ 痛い、ひどいよぉ……っ！",
  "我が魔眼の契約が……切れた……？ うぅ、そこまで本気で殴らなくてもいいじゃない……！",
  "馬鹿な、私が消滅するなんて……嘘でしょ？ ごめんなさい、もう威張らないからぁ……っ！",
  "我が漆黒の翼が……折れた……っ。痛い、痛いよぉ……ちょっと手加減してよぉ……！",
  "深淵の扉が……閉じていく……。待って、暗いよ……置いていかないでよぉ……っ！",
  "くっ、我が宿命もここまでか……。……って、これ本当に死んじゃうやつじゃん！ あんまりだよぉ！",
  "第二形態なんて最初からなかった……！ ごめんなさい、調子乗ってましたぁ……っ！",
  "身体がサラサラ崩れてく……っ。え、経験値になんてなりたくないよぉ……！",
  "我が深淵よ永遠なれ……痛っ！ 倒れる床が硬い……冷たいよぉ……っ！",
  "ご、ごめんってば……！ もう悪ぶったりしないから……許してよぉ……っ！",
]);
export const FLOCK_REVENGE_DEATH_LINES = Object.freeze([
  "逆襲の最終奥義が……出る前に終わった！？ うぅ、また痛い目にあうなんて聞いてないよぉ……！",
  "我がリベンジ計画、完全崩壊……っ！ だからって、そんなボコボコにしなくても……！",
  "二人になっても勝てないなんて……！ 痛い、もうやめてぇ……ごめんなさいぃ……っ！",
  "嘘でしょ……また消滅なの！？ 私、ただかっこよく勝ちたかっただけなのにぃ……！",
  "今度こそ深淵の覇者となるはずが……っ。ひどいよ……そこまで嫌わなくてもいいじゃん……！",
  "ぐぬぬ……二度目の敗北……っ。身体が、消えちゃう……っ、嫌だよぉ、置いていかないで……！",
  "我が復讐の炎が……鎮火した……。痛いよぉ……もう二度と悪さしないから許してぇ……！",
  "逆襲の逆襲の計画は……ない……っ！ うぇえん、ちょっとくらい花を持たせてくれたってぇ……！",
  "視界が真っ白に……っ。ごめんなさい、調子に乗ってまた挑んでごめんなさいぃ……！",
  "深淵の大魔導士、ここに散る……って、本当に消えちゃう！ 待って、消えたくないよぉ……！",
]);
export const FLOCK_IDLE_LINES = Object.freeze([
  "この眼帯は封印具！……ただのゴム紐ではない！",
  "我が右目の封印が疼く……あれ、眼帯は左だったか？",
  "世界の終焉を見届ける！まずは昼食の後だ！",
  "我が力は無限！ただし詠唱は一日三回まで！",
  "深淵が告げている……お腹が空いたと！",
  "ククク、この程度の傷……いや、普通に痛い！",
  "見よ、この完璧な作戦！細部はこれから考える！",
  "深淵の闇より出でし我が魔力、恐れおののくがよい！",
  "我が黒き翼が見えるか？……あ、マントが引っかかった！",
  "フフフ……我が魔眼が貴様の運命を見通しているぞ！たぶん！",
  "我が名はフロック！深淵を統べ……痛っ、舌噛んだ！",
  "闇の眷属たちよ、我が声を聞け！……誰も返事しないな？",
  "このダンジョンの支配者となるのは私だ！家賃は払わない！",
  "深淵を覗く時、深淵もまた……何を見てるんだろうね？",
  "我が魔導書に刻まれた禁断の秘儀……どこにメモしたっけ？",
  "ククク……愚かな挑戦者よ、我が深淵の前に平伏せよ！",
  "今日の衣装も決まっている！ゴスロリこそ至高の魔導衣！",
]);
export const FLOCK_SEALED_LINES = Object.freeze([
  "ふ、フン……我が魔力を恐れて封印具を使うとは、小賢しい真似を！ ……で、でも近寄らないで？",
  "深淵の力を一時的に休眠させているだけだ！ 決して魔法が出なくて焦ってなどいない！",
  "ククク、我が真の力は封印されてこそ……あ、あれ？ 本当に一文字も詠唱できない！？ ちょ、待て！",
  "貴様、卑怯だぞ！ 魔法使いから魔法を奪うなど言語道断！ ……お願いだから武器を構えないで！",
  "我が魔眼の封印が重なっただけだ！ すぐに解ける……はず！ だから、ちょっとタンマ！",
  "我が深淵の秘術に恐れをなしたか！ ……って、杖を振るな！ 近づくな！ 今は停戦協定の時間だ！",
  "な、何を勘違いしている！ これはあえて魔法を使わない縛りプレイだ！ ……あっち行って！",
  "我が魔導障壁が……あれ？ 出ない？ ……えっと、さっきの無礼は水に流してやるから穏便にね？",
  "封印ごときで我が尊厳は揺らぎはせぬ！ ……ひっ、そんな怖い顔で間合いを詰めるな！",
  "大魔導士フロックの力を見せて……あれぇ！？ 術式が起動しない！？ ば、バカ、来るな来るな！",
]);
export const FLOCK_REVENGE_SEALED_LINES = Object.freeze([
  "またしても封印の小細工か！ 我が深淵の復讐心は封じられぬぞ！ ……ひぃ、棒を振り上げるな！",
  "フハハ！ 魔法封じなど織り込み済みよ！ ……嘘です！ 魔法が出ないと何もできないです！",
  "貴様、正々堂々と魔法で勝負せんか！ ……えっ、正々堂々殴る気！？ 暴力反対！ タンマタンマ！",
  "我が真の奥義は封印中にも……ない！ 何もない！ だから武器を下ろせと言っているのだ！",
  "逆襲の大魔導士たるもの、封印程度で動じ……動揺などしてない！ 手が震えてるのは武者震いだ！",
  "我が復讐の術式が沈黙しただと……！？ 馬鹿な！ ちょ、待て、話し合いの余地はあるはずだ！",
  "ククク……無駄だ、封印など我が気迫で……すいません、無理です！ 頼むから殴らないで！",
  "これしきの封印、すぐに解いてくれるわ！ ……解けるまでの間、ちょっと休憩にしないか！？",
  "雷も炎も出ないが我が威厳は不滅……！ ひっ、頼むからその痛そうな武器をしまってくれ！",
  "我が深淵の軍勢よ……あ、召喚も出ない！？ 貴様、大魔導士相手に素手で殴りかかる気かぁ！？",
]);
export const FLOCK_SEALED_HURT_LINES = Object.freeze([
  "痛っ……！ ふ、フン、大魔導士たる我には蚊が刺した程度……嘘、普通に痛い！ やめて！",
  "ぐぬぬ……魔法さえ使えれば貴様など……！ ひぃっ、二撃目を構えるな！",
  "いたたたっ！ 無抵抗の可憐な魔法少女を殴るなど、騎士道精神にもとるぞ！",
  "痛い！ 我が誇り高きローブに何をする！ ……うぅ、殴らないでぇ……！",
  "くっ……この無礼者め！ 封印が解けたらただじゃ……痛い痛い、ごめんなさい！",
]);
export const FLOCK_SEALED_CRITICAL_LINES = Object.freeze([
  "た、大魔導士のHPが残りわずか！？ 馬鹿な、こんなタコ殴りで散るなど台本にない！",
  "ひ、ひぃ……！ 待て、降伏だ！ 大魔導士だが降伏を宣言する！ 武器を引けぇ……！",
  "ぐわっ……！ し、死んじゃう！ 魔法も出せないまま撲殺なんて屈辱すぎるぅ……っ！",
  "ま、参った！ 我が負けでよい！ だからトドメを刺そうとするな！ 痛いのは嫌だぁ……！",
]);
export const FLOCK_REVENGE_SEALED_HURT_LINES = Object.freeze([
  "痛ぇっ！ 逆襲の主役に対してなんという暴挙！ ……うぅ、お願いだから叩かないで！",
  "ぐはっ……！ 封印して殴るなんて卑怯者のすることだぞ！ ……ひぃ、睨むな睨むな！",
  "いたたたっ！ せっかくのドレスが！ 弁償……いや、怒ってないから振り下ろさないで！",
  "うぐっ……！ 我が深淵の肉体美が……って、普通にアザになる！ タイム、タイム！",
]);
export const FLOCK_REVENGE_SEALED_CRITICAL_LINES = Object.freeze([
  "HPゲージが消滅寸前！？ 嘘でしょ、また負けるの！？ しかも封印撲殺とかあんまりだ！",
  "ま、待て待て待て！ 命乞いではない、これは戦略的休戦の提案だ！ 叩くなぁ……っ！",
  "ひぃっ……！ 逆襲に来てボコボコにされて終わりなんて……！ 許して、許してぇ……！",
  "あわわ……死線の淵が見える……っ！ 大魔導士フロック、全面降伏を認めますぅ……！",
]);
export const FLOCK_REVENGE_SPELL_LINES = Object.freeze({
  summon_monster: Object.freeze([
    "逆襲の軍勢よ集え！今度こそ数で押す！",
    "B25Fの魔物よ、反撃の時だ！配置は現場に任せる！",
    "我が復讐に加われ！出欠確認は後だ！",
    "集え我が精鋭たち！前回の雪辱をここで晴らす！",
    "深淵の援軍よ！前線への突撃を命ずる！",
  ]),
  drain_hp: Object.freeze([
    "魂の残量をいただく！返済期限は……考えていない！",
    "生命力よ、こちらへ！えっ、吸いすぎ注意？",
    "汝のHPを我が糧に！領収書は出ない！",
    "生命のエキスを抽出！お肌のハリもついでに回復！",
    "いただきまーす！……吸い取りすぎても胸焼けはしない！",
  ]),
  sleep_bolt: Object.freeze([
    "眠りの帳よ落ちよ！寝坊したら自己責任だ！",
    "夢の底へ沈め！枕は各自で用意せよ！",
    "安らかな眠りを……戦闘中だけど！",
    "羊が一匹、羊が二匹……早く寝てくれ！",
    "子守唄の波動！二度寝の心地よさを思い知れ！",
  ]),
  lightning_magic: Object.freeze([
    "雷よ部屋ごと貫け！避雷針は……私も持ってない！",
    "天雷よ全員に平等を！敵味方の区別？今は後回し！",
    "この部屋に落雷を！天井の修理代は知らない！",
    "紫電一閃、部屋ごと吹き飛べ！漏電ブレーカーは落ちている！",
    "轟け神鳴り！感電の準備はいいか！",
  ]),
  reflect_magic: Object.freeze([
    "魔法反射の結界！跳ね返ったら自己責任！",
    "鏡界よ開け！姿見としては使えないぞ！",
    "あらゆる魔法を返す盾！返品対応は不可！",
    "跳ね返せ鏡の盾！自分の魔法が跳ね返ってきたらどうしよう！",
    "リフレクション！魔法はすべて倍返しだ！",
  ]),
  guard_magic: Object.freeze([
    "鉄壁の守護よ！気持ちの上では完全防御！",
    "防御力を上げる！数値はあとで確認する！",
    "守りの結界！請求は戦闘終了後に！",
    "カチコチになれ我が魔導衣！洗濯板くらい硬くなれ！",
    "絶対防壁！叩いても叩いても痛くない……はず！",
  ]),
  flame_mantle: Object.freeze([
    "我が身を炎で包め！熱くない、たぶん！",
    "紅蓮の衣よ燃え上がれ！洗濯はできない！",
    "炎のまとい！火加減は最大で！",
    "燃えさかるマント！近づく者はバーベキューだ！",
    "火焔のオーラ！マシュマロでも焼いてみるか！？",
  ]),
  purify_magic: Object.freeze([
    "不浄なる状態よ去れ！封印だけは対象外！",
    "浄化の光よ、デバフを洗い流せ！汚れ落ちは保証外！",
    "状態異常を解除！眼帯の向きはそのままで！",
    "クレンジングマジック！薬用成分でスッキリ爽快！",
    "穢れを祓え！ただし封印だけは勘弁して！",
  ]),
  clone_magic: Object.freeze([
    "我が影よ二人に増えよ！交代で宿題をしてくれ！",
    "分身の術！どちらが本物かは本人にも不明！",
    "増えよ、我！報酬は一人分で頼む！",
    "ツインフロック結成！どちらがリーダーかで揉めないように！",
    "幻影実体化！二人いれば勝率も二倍！……たぶん！",
  ]),
  self_destruct_magic: Object.freeze([
    "転移の詠唱は……あれ？自爆の方を唱えていた！",
    "空間よ逃がせ！違う、これは爆発の詠唱だ！",
    "紫電転移！……なぜ私のHPが1になった！？",
    "ドカーン！……って、私が吹っ飛んでどうするの！？",
    "転移呪文のページと自爆呪文のページがくっついてたぁ！？",
  ]),
});
export const FLOCK_EMPTY_MP_LINES = Object.freeze([
  "ま、魔力切れ……これは戦略的静止！",
  "震えてなどいない！深淵が共鳴しているだけだ！",
  "魔力が空っぽ！？今のは聞かなかったことに！",
  "MPが……ない！？ちょっとエーテルか何か持ってない！？",
  "う、動けない……！これは瞑想！深淵との精神対話中だ！",
  "ちょ、ちょっと休憩！チャージタイムだから攻撃しないで！",
]);
export const FLOCK_REVENGE_EMPTY_MP_LINES = Object.freeze([
  "逆襲の魔力が……MP欄に残っていない！？",
  "まだ呪文はある！……MPが戻ればの話だ！",
  "う、動けない！これは魔力切れであって恐怖ではない！",
  "嘘でしょ……逆襲用に増やしたMPがもう底をついた！？",
  "ま、待って！リベンジマッチなんだから待ったありでしょ！？",
  "あわわ……MPが……！杖で殴るのはやめてぇ！",
]);
export const FLOCK_HURT_LINES = Object.freeze([
  "いてっ！？今のは演出じゃない！",
  "ぐっ……ダメージ表示が本物だと！？",
  "この傷は計算外！計画書にもない！",
  "痛い！いや、深淵の痛覚が反応しただけ！",
  "ひゃんっ！？ど、どこを狙っている！",
  "うぐっ……！我が魔導障壁を貫通しただと！？",
  "痛っ……！服が破れたら弁償しろ！",
  "くっ……この程度の痛み、深淵の闇に比べれば……痛い！",
]);
export const FLOCK_CRITICAL_LINES = Object.freeze([
  "HPが赤い！画面の警告が容赦ない！",
  "我が深淵が……浅くなっている！？",
  "ま、まだ第二形態の前段階！予定は未定！",
  "倒れるわけには……台詞がまだ残っている！",
  "ひ、ひぃ……！HPバーがもう見えない！？",
  "ま、待て！命乞いの台詞はまだ推敲中だ！",
  "クソッ……こんなところで……眼帯の封印が……！",
  "あ、頭がクラクラする……これが死線のリアル……！？",
]);
export const FLOCK_REVENGE_HURT_LINES = Object.freeze([
  "復讐計画に被弾の欄はなかった！",
  "やるな……分身しても痛みは半分じゃない！",
  "今度こそ本気のはずなのに！",
  "反撃の前にまずHPを確認させて！",
  "いったぁ……！痛覚耐性の秘薬は効いてないのか！？",
  "くっ……！せっかく仕立て直したゴスロリドレスが！",
  "ちょ、ちょっとタイム！深呼吸させて！",
  "ぐぎゃっ！？今クリティカル入ったでしょ！？",
]);
export const FLOCK_REVENGE_CRITICAL_LINES = Object.freeze([
  "復讐の炎よりHPバーが赤い！？",
  "ここで倒れたら二度目の再戦が……！",
  "まだ魔力はある！体力がないだけだ！",
  "分身しても本体のHPは増えないの！？",
  "嘘でしょ……また負けるの！？悪夢再びなの！？",
  "た、耐えろ私の身体……！台本通りにいかない！",
  "ひぃっ……！視界が点滅してる……！？",
  "ま、まだだ……！逆襲の逆襲の準備がある……はず！",
]);
export const FLOCK_STALKER_SPAWN_LINES = Object.freeze([
  "ふっふっふ……深淵の主たる私が、直々にその禁書を回収してあげるわ！",
  "待ちなさい！ 深淵の禁書を持ち出すなんて、絶対に絶対に許さないんだから！",
  "よくも私の禁書を奪ってくれたわね……！ 深淵の底で練り上げた極大魔力で捻り潰してあげるわ！",
  "地上へお持ち帰り？ 冗談じゃないわ！ その禁書は私のものよ！",
]);
export const FLOCK_STALKER_PURSUIT_LINES = Object.freeze([
  "逃げても無駄よ！ 私の探知魔法からは逃れられないんだから！",
  "はぁ、はぁ……階段上るの疲れるのよ！ でも禁書のためなら……！",
  "追いついたわ！ ここでその禁書を置いていきなさい！",
  "どこまで逃げる気！？ 執念のフロックを舐めないでよね！",
]);
export const FLOCK_STALKER_CHASE_LINES = Object.freeze([
  "返しなさい！ それは私の禁書よ！",
  "ちょっと足が速すぎない！？ 待ちなさいって言ってるでしょ！",
  "禁書さえ手に入れば、私の魔力は無限……返せぇぇ！",
  "大人しく渡せば痛い目には遭わせないであげるわよ！",
  "ふふふ……私の倍速の俊足からは誰も逃れられないわ！",
]);
export const FLOCK_STALKER_ANTI_STEAL_LINES = Object.freeze([
  "な、なによその鎧！？ 私の手が弾かれたんだけど！？",
  "嘘でしょ！？ 護盗なんて聞いてないわよ！ 卑怯よ！",
  "くっ……ガードが堅いわね！ でも諦めないんだから！",
  "ちょっと！ 防御力高すぎ！ 禁書だけ素直に渡しなさいよ！",
]);
export const FLOCK_STALKER_STEAL_SUCCESS_LINES = Object.freeze([
  "あーっはっは！ 禁書はいただいたわ！ 追ってきても無駄よ、じゃあね！",
  "やった！ ついに深淵の禁書を取り戻したわ！ さっさとズラかるわよ！",
  "ふふん、油断したわね！ この禁書は私のコレクションに戻させてもらうわ！",
]);
export const FLOCK_STALKER_PICKUP_FLOOR_LINES = Object.freeze([
  "あんなところに禁書が落ちてる！？ ……ラッキー、回収完了よ！",
  "地面に放置するなんてバチが当たるわよ！ 私が保護してあげるわ！",
  "ふふん、床に落ちてるものは拾った人のものよ！ いただきっ！",
]);
export const FLOCK_STALKER_HURT_LINES = Object.freeze([
  "痛っ！ 乱暴なことしないでよ！",
  "きゃっ！？ 禁書に傷がついたらどうするの！",
  "ぐぬぬ……相変わらず手加減を知らないやつね！",
  "ちょ、ちょっと！ ドレスが焦げたら弁償してもらうわよ！",
]);
export const FLOCK_STALKER_CRITICAL_LINES = Object.freeze([
  "ひ、ひぃぃ……！ 深淵の極限まで強化した魔力をもってしてもこれなの！？",
  "ま、まずいわ……禁書を取り返すどころか消滅しちゃう……！",
  "う、嘘でしょ……逆襲の逆襲のさらにその次なのに……！？",
  "痛い、痛いってばぁ……！ もうやめてぇ……！",
]);
export const FLOCK_STALKER_DEATH_LINES = Object.freeze([
  "あ……もう……指一本……動かないわ……魔力も……気力も……からっぽ……",
  "あはは……完全に……燃え尽きたわ……私の深淵……本日をもって……完全閉店よ……",
  "もう無理……追えない……全部出し切ったのに……真っ白になっちゃった……",
  "精魂尽き果てたって……こういうことなのね……二度寝するから……起こさないで……",
  "……あ……身体が……透けてく……今度こそ……本当に……おしまいなんだ……",
]);
export const SION_IDLE_LINES = Object.freeze([
  "フフフ……光と闇の境界を見て来たのだ！",
  "我は黒き魔弾の射手……我が射線に入ったことを後悔するがいい！",
  "ひれ伏せ、下等生物ども！ 我が闇の帝王シオン・ザ・ダークブレットである！",
  "我の小説のプロットでは、貴様はここで倒れる運命なのだ。",
  "フッ……我が弾丸は運命すら撃ち抜く。逃げられると思うなよ？",
  "漆黒の魔弾よ、ターゲットをロックオンなのだ！ ……あ、スコープが曇ってる。",
  "我は孤独な影……夜の帳を纏いしスナイパーなのだ。",
  "貴様、我の放つ暗黒波動（ダークオーラ）に耐えられるかな？",
  "フッ……これも世界の選択、パラレルワールドの片鱗にすぎんのだ。",
  "早く決着をつけるのだ……この後、夜勤のシフトが入っているからな。",
  "我を怒らせるなよ？ 封印されし我の真の力が覚醒してしまうのだ！",
  "光と闇の狭間で、我は悟りを開いたのだ！……あ、痛っ！ ほっぺを引っ張るな！",
  "我が魔弾（ダークブレット）の前に跪け！ 弾薬代は後で経費で落ちる……はずなのだ！",
  "我が漆黒の領域へようこそ……いらっしゃいませー、温めますか？ ……違う！",
]);
export const SION_FIRE_LINES = Object.freeze([
  "光と闇の境界線を見せてやるのだ！",
  "我が漆黒の魔弾（ダークブレット）、受けてみるがいい！",
  "ターゲット、完全捕捉……撃ち抜くのだ！",
  "この一撃は運命の収束点……消え去るがいい！",
  "黒き弾丸よ、貫け！ ……よし、命中コースなのだ！",
  "逃走は不可能なのだ！ 我の弾道計算は完璧である！",
]);
export const SION_GOAL_THEFT_LINES = Object.freeze([
  "おい貴様！ 我というボスを無視して宝だけ持っていく気か！？",
  "待て！ 万引きか！？ その宝玉はまだレジを通していないのだぞ！",
  "ちょっと待つのだ！ 我との宿命の一騎打ちをスルーして逃げるなど許さん！",
  "おい！ 人の話を最後まで聞かずに宝をパクるな！ 礼儀がなってないのだ！",
  "ダンジョン小説の作法を知らんのか！？ ボスを倒してから宝箱を開けるのが常識なのだ！",
  "光と闇の境界を見る前に宝玉だけ持ち去るな！ こっちを見ろ、こっちを！",
  "万引き犯め！ 防犯カメラ……じゃなくて、我が魔眼がすべて見ているのだぞ！",
  "スナイパーの射線に入りながら堂々と宝を拾うな！ 我を舐めているのか！？",
  "待つのだ！ 我を倒さずにクリアなど、我のプロットに存在しないのだ！",
  "おい泥棒！ その宝玉を床に戻せ！ さもないと我がダークブレットで蜂の巣なのだ！",
  "無視するなと言っているのだ！ 我はただの背景モブではないのだぞ！",
  "貴様……戦いから逃げて宝だけ掻っ攫うなど、光と闇の境界にすら立てん卑怯者なのだ！",
]);
export const SION_GOAL_THEFT_FIRE_LINES = Object.freeze([
  "万引き犯に逃走用の出口などない！ 喰らうがいい！",
  "宝玉を置いていけ！ 我のダークブレットは泥棒を決して逃さん！",
  "背中を向けて宝を持ち逃げするとはいい度胸なのだ！ 撃ち抜く！",
  "万引き対策センサー発動！ ……ではなく、必殺の魔弾射撃なのだ！",
  "ボスを無視した罰なのだ！ そのお宝を置いて立ち去れ！",
  "逃がさん！ 盗んだ宝玉を抱えたまま光と闇の境界を見るがいい！",
]);
export const SION_HURT_LINES = Object.freeze([
  "ぐっ……！ か、かすり傷なのだ！ 我の漆黒の結界が受け止めた！",
  "痛っ！ 貴様、大魔弾の射手たる我に攻撃を当てるとは……！",
  "あ、痛っ！ 我のほっぺが崩壊する───！！",
  "チッ……制服が汚れたらクリーニング代がかかるのだぞ！",
  "ぬぅ……！ 我のダークオーラを貫通しただと！？",
]);
export const SION_CRITICAL_LINES = Object.freeze([
  "ば、馬鹿な……我のHPバーが……！？ こんなのプロットにないのだ！",
  "ぐぬぬ……この我が追い詰められるとは……光と闇の境界が近すぎる！",
  "ま、待つのだ！ 我が倒れたら、誰が明日の早朝シフトに入るのだ……！？",
  "痛い痛い！ 乱暴なのはダメなのだ！ 話せばわかるのだ！",
  "ひぃっ……！ スナイパーに近接連打はマナー違反なのだぁ……！",
]);
export const SION_DEATH_LINES = Object.freeze([
  "光と闇の境界が……我を呼んでいるのだ……あ、シフトの連絡しなきゃ……",
  "我の小説の第一部、ここで完……！？ 打ち切りなんて聞いてないのだぁ……！",
  "我が漆黒の魔弾が……敗れるだと……！？ うぅ、痛いのだぁ……！",
  "ぐふっ……我は闇へ還るのだ……次は……定時退社できる世界で……",
  "ば、バカな……この我が……。貴様、レビューで星1をつけるなよ……っ！",
]);


export function isStatusWandUser(m) {
  return m?.subtype === "wanduser" && (m.randomStatusWands || STATUS_WAND_EFFECTS.includes(m.wandEffect));
}

export function resolveMonsterWandEffect(m) {
  if (m?.randomElementalWands) return pick(ELEMENTAL_WAND_EFFECTS);
  if (m?.randomStatusWands) return pick(STATUS_WAND_EFFECTS);
  return m?.wandEffect || "lightning";
}

/* 通常の聖域は、プレイヤーへ直接届く隣接1マス特技を防ぐ。
 * 遠距離・部屋範囲・フロア範囲の特技は通常聖域を貫通し、祝福聖域だけが防ぐ。 */
const ADJACENT_PLAYER_SPECIAL_SUBTYPES = new Set([
  "grabber", "giantEel", "thief", "goldthief", "itemblast", "stealthrower",
  "disarmer", "berserker", "trapthrower", "knocker", "ruster", "dreamEater", "potRaider", "manaEater",
]);

function isAdjacentPlayerSpecial(m) {
  if (!m) return false;
  const level = m.monLevel || 1;
  return ADJACENT_PLAYER_SPECIAL_SUBTYPES.has(m.subtype) ||
    m.subtype === "itempusher" ||
    (m.subtype === "hypnotist" && level < 3) ||
    (m.subtype === "dangerousPetal" && level < 2);
}

function dangerousPetalSpecialRate(m, pl) {
  if (!pl) return DANGEROUS_PETAL_SPECIAL_RATE.ranged;
  const distance = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
  return distance <= 1 ? DANGEROUS_PETAL_SPECIAL_RATE.adjacent : DANGEROUS_PETAL_SPECIAL_RATE.ranged;
}

function rangedSpecialRate(m, pl = null) {
  if (m?.subtype === "hypnotist") {
    return MONSTER_SPECIAL_RATE.status;
  }
  if (m?.subtype === "waterFlower") {
    return MONSTER_SPECIAL_RATE.room;
  }
  if (m?.subtype === "dangerousPetal") {
    return dangerousPetalSpecialRate(m, pl);
  }
  if (m?.type === "guard") {
    return MONSTER_SPECIAL_RATE.status;
  }
  if (m?.subtype === "armorbreath" || m?.subtype === "diamondweapon") {
    return MONSTER_SPECIAL_RATE.buff;
  }
  if (isStatusWandUser(m)) {
    return MONSTER_SPECIAL_RATE.status;
  }
  return MONSTER_SPECIAL_RATE.ranged;
}

function dragonBreathSpecialRate(m) {
  const level = m?.monLevel || 1;
  if (level >= 3) return MONSTER_SPECIAL_RATE.floor;
  if (level >= 2) return MONSTER_SPECIAL_RATE.room;
  return MONSTER_SPECIAL_RATE.ranged;
}

export { wakeIfDormant } from "./monsterRuntime.js";
export {
  isMonsterBerserk,
  monIsSealed, monEffectiveFloat, monEffectiveWaterWalker, monEffectiveMagicImmune, monEffectiveWallWalker, monHasFlameMantle,
  monEffectiveFixedDamageOnly, monReflectsProjectiles, monReflectsMagic, monSubmergesProjectiles, monScaleOutgoingDamage,
  monEffectiveMaxAttacks, monEffectiveSpeed, monEffectiveAttack, monCanUseExplosiveAbility, monHasElementWeakness,
  monElementDamageMultiplier,
} from "./monTraits.js";
import {
  isMonsterBerserk,
  monEffectiveFloat, monEffectiveWaterWalker, monEffectiveMagicImmune, monEffectiveWallWalker, monHasFlameMantle,
  monReflectsProjectiles, monReflectsMagic, monSubmergesProjectiles, monScaleOutgoingDamage, monEffectiveMaxAttacks, monEffectiveAttack,
  monCanUseExplosiveAbility, monHasElementWeakness, monElementDamageMultiplier,
} from "./monTraits.js";

/* ===== 火ダルマ：移動後に可燃アイテムを燃やす ===== */
function _fireDemonBurnItems(m, dg, ml, p = null) {
  const _items = dg.items.filter(it => it.x === m.x && it.y === m.y);
  const _toRemove = new Set();
  for (const it of _items) {
    if (!dg.items.includes(it) || it.wallEmbedded || it.itemMimicId) continue;
    if (isItemProtected(it)) {
      if (it.type === "scroll" || it.type === "spellbook" || it.type === "potion" || it.type === "food") {
        ml.push(`${m.name}が通ったが「${resolveItemName(it)}」は加護の力で守られた！`);
      }
      continue;
    }
    if (it._hitokuibako && ["scroll", "spellbook", "potion", "food"].includes(it.type)
      && revealHitokuibakoOnItemChange(dg, it, p, ml, { x: it.x, y: it.y })) continue;
    if (crumbleFloorYabaiFood(it, "炎", dg, p, ml)) continue;
    if (it.type === "food" && it.iceCream) {
      _toRemove.add(it);
      ml.push(`${m.name}が通った！「${resolveItemName(it)}」が炎で溶けて消滅した！`);
      continue;
    }
    if (it.type === "scroll" || it.type === "spellbook") {
      _toRemove.add(it);
      ml.push(`${m.name}が通った！「${resolveItemName(it)}」が燃えてなくなった！`);
    } else if (it.type === "potion") {
      removeFloorItem(dg, it);
      ml.push(`${m.name}が通った！薬「${resolveItemName(it)}」が炎で割れた！`);
      splashPotion(dg, m.x, m.y, it.effect, it.value || 0, p, ml, null,
        !!it.blessed, !!it.cursed, null, m);
    } else if (it.type === "food") {
      if (it.rotten) {
        const _prevFoodName = it.name;
        burnFoodItem(it, []);
        ml.push(`${m.name}が通った！「${_prevFoodName}」を焼いて腐敗を取り除いた！`);
      } else if (!it.cooked) {
        it.value = Math.floor((it.value || 10) * 2); cookFoodMeta(it);
        it.name = "焼いた" + it.name;
        ml.push(`${m.name}が通った！食料が焼けて「${it.name}」になった！`);
      } else {
        const _prevFoodName = it.name;
        const _dummy = [];
        const _burned = burnFoodItem(it, _dummy);
        if (_burned === "yabai") ml.push(`${m.name}が通った！「${_prevFoodName}」がヤバイ食料になった！`);
        else if (_burned === "restored") ml.push(`${m.name}が通った！「${_prevFoodName}」の焦げが取れて元に戻った！`);
        else if (_burned) ml.push(`${m.name}が通った！「${_prevFoodName}」が焦げた！`);
      }
    }
  }
  if (_toRemove.size > 0) dg.items = dg.items.filter(it => !_toRemove.has(it));
}

function _canGelCubeAbsorbItem(it) {
  return !!it && it.type !== "goal" && it.type !== "sign" && !it.wallEmbedded && !it.shopPrice && !it.itemMimicId;
}

/* ===== ゼラチンキューブ：移動後に床のアイテムを全て取り込む ===== */
function _gelCubeAbsorbItems(m, dg, ml) {
  if (m.sealed) return;
  const _onTile = dg.items.filter(it => it.x === m.x && it.y === m.y && _canGelCubeAbsorbItem(it));
  if (_onTile.length === 0) return;
  m.heldItems = m.heldItems || [];
  for (const it of _onTile) {
    const { boost, attack } = absorbGelCubeProjectile(m, it);
    ml.push(`${m.name}が「${resolveItemName(it)}」を取り込んだ！（攻撃力×${boost.toFixed(2)}→${attack}）`);
  }
  const _absorbed = new Set(_onTile);
  dg.items = dg.items.filter(it => !_absorbed.has(it));
}

/* ===== 境界・通行判定ヘルパー ===== */
function inBounds(x, y) { return x >= 0 && x < MW && y >= 0 && y < MH; }
function isWalkable(map, x, y, dg = null) {
  if (!inBounds(x, y) || map[y][x] === T.WALL || map[y][x] === T.BWALL) return false;
  if (dg?.statues?.some(s => s.x === x && s.y === y)) return false;
  return true;
}
/* 水タイルを考慮：浮遊(float)または水中歩行(waterWalker)なら通行可 */
function canEnter(map, x, y, float = false, dg = null, waterWalker = false) {
  return isWalkable(map, x, y, dg) && (float || waterWalker || map[y]?.[x] !== T.WATER);
}

/* ===== プレイヤー防御力計算ヘルパー ===== */
/** モンスターの炎耐性倍率（elemResist:"fire" → 半減）。火ダルマの吸収は別処理 */
export function monFireDmgMult(m) {
  if (m?.fireImmune) return 0;
  if (monHasFlameMantle(m) || monElementDamageMultiplier(m, "fire") < 1 || (m?.iceCreamFireResTurns || 0) > 0) return 0.5;
  return 1;
}
export function monFireDmgLabel(m) {
  if (m?.fireImmune) return "(炎無効)";
  return monFireDmgMult(m) < 1 ? "(炎半減)" : "";
}
/** 炎ダメージを耐性適用して返す（最低1） */
export function scaleMonFireDmg(m, dmg) {
  if (m?.fireImmune) return 0;
  const mult = monFireDmgMult(m);
  if (mult >= 1) return Math.max(1, dmg | 0);
  return Math.max(1, Math.floor((dmg | 0) * mult));
}

function calcPlayerDef(pl) {
  return calcPlayerDefense(pl);
}

/* ===== ドラゴン炎ブレス（風で曲がる物理ブレス） ===== */
function dragonBreathOrigin(monster, target) {
  return monsterBodyCells(monster)
    .filter(cell => {
      const dx = target.x - cell.x, dy = target.y - cell.y;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      return distance >= 1 && (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy));
    })
    .sort((a, b) => Math.max(Math.abs(target.x - a.x), Math.abs(target.y - a.y)) -
      Math.max(Math.abs(target.x - b.x), Math.abs(target.y - b.y)))[0] || null;
}

/* ブレス威力（防御無視）: 使用者の種別・Lv帯ごとの基準値に ±5 の乱数 */
function fireBreathBase(m) {
  if (m.baseKind === "im_boss_salamander") return 17;
  if (m.baseKind === "boss_korgon") return 23;
  return { 1: 33, 2: 46, 3: 58 }[m.monLevel || 1] ?? 33;
}
function iceBreathBase(m) {
  return { 1: 30, 2: 40, 3: 48 }[m.monLevel || 1] ?? 30;
}

export function monsterDragonFire(m, dg, pl, ml, onPlayerHit) {
  /* 呪われた爆発の魔方陣がある場合は炎を打ち消す */
  if (isFireExplosionNullified(dg, pl)) {
    ml.push((pl.fireExplosionNullTurns || 0) > 0
      ? `炎と爆発が不発にされた！（残り${pl.fireExplosionNullTurns}ターン）`
      : `呪われた爆発の魔方陣が${m.name}の炎ブレスを打ち消した！`);
    return;
  }
  const _fBase = fireBreathBase(m) + rng(-5, 5);
  const _fLvl = m.monLevel || 1;
  const _origin = m.baseKind === "boss_korgon" ? (dragonBreathOrigin(m, pl) || { x: m.x, y: m.y }) : { x: m.x, y: m.y };
  let _fdx = Math.sign(pl.x - _origin.x), _fdy = Math.sign(pl.y - _origin.y);
  if (_fdx === 0 && _fdy === 0) _fdy = 1;
  const _breathPath = [{ x: _origin.x, y: _origin.y }];
  const _emitBreathAnim = () => {
    if (_breathPath.length <= 1) return;
    const end = _breathPath[_breathPath.length - 1];
    pushAnim({ type: "monProjectile", fromX: _origin.x, fromY: _origin.y, toX: end.x, toY: end.y, color: "#ff6622", path: _breathPath });
  };
  let _cx = _origin.x, _cy = _origin.y, _windMsg = false;
  const _applyFireToMon = (_fBlock) => {
    wakeIfDormant(_fBlock, ml);
    const _fDmgBase = _fBase;
    if (monHasFlameMantle(_fBlock)) {
      const _fheal = Math.min(_fDmgBase, _fBlock.maxHp - _fBlock.hp);
      if (_fheal > 0) { _fBlock.hp += _fheal; ml.push(`${m.name}の炎ブレスが${_fBlock.name}に当たった！炎を吸収して回復した！(+${_fheal}HP)`); }
      else ml.push(`${m.name}の炎ブレスが${_fBlock.name}に当たった！しかし炎を吸収した！`);
      return;
    }
    const _fOilyMult = (_fBlock.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === _fBlock.x && t.y === _fBlock.y) ? 2 : 1;
    const _fWeakMult = monHasElementWeakness(_fBlock, "fire") ? 2 : 1;
    const _fRawDmg = scaleMonFireDmg(_fBlock, _fDmgBase * _fOilyMult * _fWeakMult);
    const res = applyDamageToMonster(_fBlock, _fRawDmg, {
      isPhysical: false,
      attacker: m,
      dungeon: dg,
      player: pl,
      messages: ml,
      killIfDead: true,
    });
    if (!res.blocked) {
      ml.push(`${m.name}の炎ブレスが${_fBlock.name}に命中！${res.damage}ダメージ！${_fOilyMult > 1 ? "(油まみれ×2)" : ""}${monFireDmgLabel(_fBlock)}`);
    }
  };
  const _applyFireToPlayer = () => {
    if (consumeBarrier(pl, ml)) return;
    let dmg = _fBase;
    const _vulnPc = findVulnPentacle(dg, pl.x, pl.y);
    if (_vulnPc) dmg = _vulnPc.cursed ? Math.max(1, Math.floor(dmg / 2)) : dmg * (_vulnPc.blessed ? 4 : 2);
    const _hasFireProt = hasFireResist(pl);
    dmg = reduceFireDamage(dmg, pl);
    const _oilyMult = (pl.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === pl.x && t.y === pl.y) ? 2 : 1;
    if (_oilyMult > 1) dmg *= 2;
    pl.deathCause = `${m.name}の炎ブレスで`;
    pl.hp -= dmg;
    onPlayerHit?.(dmg, m);
    ml.push(`${m.name}が炎ブレスを吐いた！${playerHpEffectLabel(pl, dmg)}！${fireResistDamageLabel(pl)}${_oilyMult > 1 ? "(油まみれ×2)" : ""}`);
    interruptPlayerSleep(pl, ml, "熱さで目が覚めた！");
    weakenOrClearParalysis(pl, ml);
    applyLightningToInventory(pl, dg, ml, null, null, true, { killerMon: m, sourceIsPlayer: false });
  };
  for (let _fi = 1; _fi < MW + MH; _fi++) {
    /* Lv2以上は1マスごとにプレイヤーへ向きを更新する（同部屋／同フロア追尾）。 */
    if (_fLvl >= 2) {
      _fdx = Math.sign(pl.x - _cx);
      _fdy = Math.sign(pl.y - _cy);
      if (_fdx === 0 && _fdy === 0) _fdy = 1;
    }
    const _st = stepProjectile(dg, _cx, _cy, _fdx, _fdy, { wind: true });
    if (_st.bent && !_windMsg) { ml.push("風穴の風が炎ブレスを曲げた！"); _windMsg = true; }
    _fdx = _st.dx; _fdy = _st.dy;
    const _fx = _st.x, _fy = _st.y;
    _cx = _fx; _cy = _fy;
    if (_fx < 0 || _fx >= MW || _fy < 0 || _fy >= MH) { _emitBreathAnim(); return; }
    if (_fLvl < 3 && (dg.map[_fy]?.[_fx] === T.WALL || dg.map[_fy]?.[_fx] === T.BWALL)) { _emitBreathAnim(); return; }
    _breathPath.push({ x: _fx, y: _fy });
    for (const item of [...(dg.items || [])]) {
      if (item.wallEmbedded || item.x !== _fx || item.y !== _fy) continue;
      if (item._hitokuibako && item.type === "food" && item.yabai && !isItemProtected(item)) {
        revealHitokuibakoOnItemChange(dg, item, pl, ml, { x: item.x, y: item.y });
        continue;
      }
      crumbleFloorYabaiFood(item, "炎", dg, pl, ml);
    }
    /* 風で自分に戻った */
    if (monsterOccupiesCell(m, _fx, _fy)) {
      _applyFireToMon(m);
      _emitBreathAnim();
      return;
    }
    if (statueAt(dg, _fx, _fy)) {
      ml.push(`${m.name}の炎ブレスが石像に命中！`);
      hitStatueWithAction(dg, _fx, _fy, pl, ml, null, pl?.depth, {
        breaks: true,
        itemDeps: getFixtureItemDeps(),
      });
      _emitBreathAnim();
      return;
    }
    if (_fx === pl.x && _fy === pl.y) { _applyFireToPlayer(); _emitBreathAnim(); return; }
    const _fBlock = dg.monsters.find(o => o !== m && monsterOccupiesCell(o, _fx, _fy));
    if (_fBlock) {
      if (monSubmergesProjectiles(_fBlock) && _fLvl <= 1) {
        ml.push(`${_fBlock.name}が潜って炎ブレスをかわした！`);
        continue;
      }
      _applyFireToMon(_fBlock);
      _emitBreathAnim();
      return;
    }
  }
  _emitBreathAnim();
}

/* ===== 氷竜ブレス（風で曲がる物理ブレス） ===== */
export function monsterIceBreath(m, dg, pl, ml, onPlayerHit) {
  const newIceTargets = new Set();
  const _iBase = iceBreathBase(m) + rng(-5, 5);
  const _iLvl = m.monLevel || 1;
  let _idx = Math.sign(pl.x - m.x), _idy = Math.sign(pl.y - m.y);
  if (_idx === 0 && _idy === 0) _idy = 1;
  const _breathPath = [{ x: m.x, y: m.y }];
  const _emitBreathAnim = () => {
    if (_breathPath.length <= 1) return;
    const end = _breathPath[_breathPath.length - 1];
    pushAnim({ type: "monProjectile", fromX: m.x, fromY: m.y, toX: end.x, toY: end.y, color: "#80ddff", path: _breathPath });
  };
  let _cx = m.x, _cy = m.y, _windMsg = false;
  const _hitIceMon = (_iBlock) => {
    let _iDmg = _iBase;
    const _iIsWeak = monHasElementWeakness(_iBlock, "ice");
    if (_iIsWeak) _iDmg = Math.floor(_iDmg * 2);
    const _iResist = monElementDamageMultiplier(_iBlock, "ice");
    _iDmg = Math.max(1, Math.floor(_iDmg * _iResist));
    const res = applyDamageToMonster(_iBlock, _iDmg, {
      isPhysical: false,
      attacker: m,
      dungeon: dg,
      player: pl,
      messages: ml,
      killIfDead: true,
    });
    if (res.blocked) return;
    if (_iBlock.hp <= 0 || !dg.monsters?.includes(_iBlock)) {
      ml.push(`${m.name}の氷ブレスが${_iBlock.name}に命中！${res.damage}ダメージ！${_iIsWeak ? "氷弱点特効！" : ""}${_iResist < 1 ? "氷半減！" : ""}`);
      return;
    }
    const _iSlowImmune = isStatusImmune(_iBlock, ml, _iBlock.name) || blockLargeMonsterStatus(_iBlock, "slow", ml);
    if (_iSlowImmune) {
      ml.push(`${m.name}の氷ブレスが${_iBlock.name}に命中！${res.damage}ダメージ！${_iIsWeak ? "氷弱点特効！" : ""}${_iResist < 1 ? "氷半減！" : ""}`);
      return;
    }
    startLargeMonsterStatusCooldown(_iBlock, "slow");
    const _iSlow = statusTurns(_iBlock.isBoss ? "bossSlow" : "slow", { kind: "monster", target: _iBlock });
    if (_iBlock._preSlowSpeed === undefined) _iBlock._preSlowSpeed = _iBlock.speed;
    _iBlock.speed = Math.max(0.25, (_iBlock.speed || 1) * 0.5);
    if (_iBlock.isBoss) _iBlock.bossSlowTurns = (_iBlock.bossSlowTurns || 0) + _iSlow;
    else _iBlock.slowTurns = (_iBlock.slowTurns || 0) + _iSlow;
    ml.push(`${m.name}の氷ブレスが${_iBlock.name}に命中！${res.damage}ダメージ！${_iIsWeak ? "氷弱点特効！" : ""}${_iResist < 1 ? "氷半減！" : ""}鈍足${_iSlow}ターン！`);
  };
  const _hitIcePl = () => {
    if (consumeBarrier(pl, ml)) return;
    let _iDmg = _iBase;
    const _iVulnPc = findVulnPentacle(dg, pl.x, pl.y);
    if (_iVulnPc) _iDmg = _iVulnPc.cursed ? Math.max(1, Math.floor(_iDmg / 2)) : _iDmg * (_iVulnPc.blessed ? 4 : 2);
    const _hasIceR = rollIceStatusProtection(pl);
    _iDmg = reduceIceDamage(_iDmg, pl);
    pl.deathCause = `${m.name}の氷ブレスで`;
    pl.hp -= _iDmg;
    onPlayerHit?.(_iDmg, m);
    interruptPlayerSleep(pl, ml, "寒さで目が覚めた！");
    weakenOrClearParalysis(pl, ml);
    if (_hasIceR) {
      ml.push(`${m.name}が氷ブレスを吐いた！${playerHpEffectLabel(pl, _iDmg)}！${iceResistDamageLabel(pl)}・鈍足無効`);
    } else if (isStatusImmune(pl, ml)) {
      ml.push(`${m.name}が氷ブレスを吐いた！${playerHpEffectLabel(pl, _iDmg)}！`);
    } else if (isPlayerOnWater(pl, dg)) {
      ml.push(`${m.name}が氷ブレスを吐いた！${playerHpEffectLabel(pl, _iDmg)}！`);
      applyWaterIceFreeze(pl, dg, ml, statusTurns("frozen", { kind: "player" }));
    } else {
      const _iSlow = statusTurns("slow", { kind: "player" });
      pl.slowTurns = (pl.slowTurns || 0) + _iSlow;
      ml.push(`${m.name}が氷ブレスを吐いた！${playerHpEffectLabel(pl, _iDmg)}！鈍足${_iSlow}ターン！`);
    }
  };
  for (let _ii = 1; _ii < MW + MH; _ii++) {
    /* Lv2以上は1マスごとにプレイヤーへ向きを更新する（同部屋／同フロア追尾）。 */
    if (_iLvl >= 2) {
      _idx = Math.sign(pl.x - _cx);
      _idy = Math.sign(pl.y - _cy);
      if (_idx === 0 && _idy === 0) _idy = 1;
    }
    const _st = stepProjectile(dg, _cx, _cy, _idx, _idy, { wind: true });
    if (_st.bent && !_windMsg) { ml.push("風穴の風が氷ブレスを曲げた！"); _windMsg = true; }
    _idx = _st.dx; _idy = _st.dy;
    const _ix = _st.x, _iy = _st.y;
    _cx = _ix; _cy = _iy;
    if (_ix < 0 || _ix >= MW || _iy < 0 || _iy >= MH) { _emitBreathAnim(); return; }
    /* 氷の杖と同様：射線上の水を凍らせる（止まらない） */
    freezeWaterTile(dg, _ix, _iy, ml, null, { avoidDirection: { dx: _idx, dy: _idy }, player: pl, newTargets: newIceTargets });
    if (_iLvl < 3 && (dg.map[_iy]?.[_ix] === T.WALL || dg.map[_iy]?.[_ix] === T.BWALL)) { _emitBreathAnim(); return; }
    _breathPath.push({ x: _ix, y: _iy });
    if (_ix === m.x && _iy === m.y) { _hitIceMon(m); _emitBreathAnim(); return; }
    if (statueAt(dg, _ix, _iy)) {
      ml.push(`${m.name}の氷ブレスが石像に命中！`);
      hitStatueWithAction(dg, _ix, _iy, pl, ml, null, pl?.depth, {
        breaks: true,
        itemDeps: getFixtureItemDeps(),
      });
      _emitBreathAnim();
      return;
    }
    if (_ix === pl.x && _iy === pl.y) { _hitIcePl(); _emitBreathAnim(); return; }
    const _iBlock = dg.monsters.find(o => o !== m && monsterOccupiesCell(o, _ix, _iy) && !newIceTargets.has(o));
    if (_iBlock) {
      if (monSubmergesProjectiles(_iBlock) && _iLvl <= 1) {
        ml.push(`${_iBlock.name}が潜って氷ブレスをかわした！`);
        continue;
      }
      _hitIceMon(_iBlock);
      _emitBreathAnim();
      return;
    }
  }
  _emitBreathAnim();
}

/* ===== 薬投げ ===== */
const _POTION_THROW_POOL = [
  { name: "毒薬",       effect: "poison",   value: 15, tile: 16 },
  { name: "炎の薬",     effect: "fire",     value: 20, tile: 17 },
  { name: "睡眠薬",     effect: "sleep",    value: 4,  tile: 16 },
  { name: "混乱の薬",   effect: "confuse",  value: 5,  tile: 16 },
  { name: "封印の薬",   effect: "seal",     value: 0,  tile: 16 },
  { name: "暗闇の薬",   effect: "darkness", value: 0,  tile: 16 },
  { name: "惑わしの薬", effect: "bewitch",  value: 0,  tile: 16 },
  { name: "回復薬",     effect: "heal",     value: 30, tile: 16 },
  { name: "大回復薬",   effect: "heal_big", value: 60, tile: 17 },
];
function findPotionHealerTarget(m, dg, pl, preferredTarget = null) {
  const range = potionThrowRange(m, dg, pl);
  const farcast = getFarcastMode(pl.x, pl.y, dg) === "farcast";
  const injured = (dg.monsters || []).filter(target =>
    target !== m && (!preferredTarget || target === preferredTarget) &&
    target.state !== "friendly" &&
    target.hp > 0 && target.maxHp > target.hp
  );
  const candidates = [];
  for (const target of injured) {
    const aimCells = monsterBodyCells(target)
      .map(aim => ({ ...aim, distance: Math.max(Math.abs(aim.x - m.x), Math.abs(aim.y - m.y)) }))
      .filter(aim => aim.distance > 0 && aim.distance <= range &&
        (aim.x === m.x || aim.y === m.y || Math.abs(aim.x - m.x) === Math.abs(aim.y - m.y)))
      .sort((a, b) => a.distance - b.distance);
    for (const aim of aimCells) {
      const dx = Math.sign(aim.x - m.x), dy = Math.sign(aim.y - m.y);
      let x = m.x, y = m.y, clear = false;
      for (let step = 0; step < aim.distance; step++) {
        const next = stepProjectile(dg, x, y, dx, dy, { wind: false });
        x = next.x; y = next.y;
        if (x < 0 || x >= MW || y < 0 || y >= MH) break;
        if (!farcast && (dg.map[y]?.[x] === T.WALL || dg.map[y]?.[x] === T.BWALL ||
            statueAt(dg, x, y) || dg.springs?.some(spring => spring.x === x && spring.y === y) ||
            dg.bigboxes?.some(box => box.x === x && box.y === y) ||
            dg.gachaMachines?.some(machine => machine.x === x && machine.y === y))) break;
        if (!farcast && pl && x === pl.x && y === pl.y) break;
        const blocker = dg.monsters.find(other => other !== m && monsterOccupiesCell(other, x, y));
        if (blocker) {
          if (blocker === target) {
            clear = true;
            break;
          }
          if (!farcast && !monSubmergesProjectiles(blocker)) break;
        }
      }
      if (clear) {
        candidates.push({
          target,
          aim: { x: aim.x, y: aim.y },
          distance: aim.distance,
        });
        break;
      }
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  return candidates[0] || null;
}

function potionThrowRange(m, dg, pl) {
  const farcastMode = pl && dg ? getFarcastMode(pl.x, pl.y, dg) : false;
  if (farcastMode === "farcast") return FARCAST_RANGE;
  if (farcastMode === "cursed") return 1;
  const level = m?.monLevel || 1;
  return level >= 3 ? 10 : level >= 2 ? 7 : 5;
}

function monsterThrowPotion(m, dg, pl, ml, bbFn, fireTrapFn = null, throwOptions = null) {
  if (!consumeMonsterProjectileAmmo(m)) return false;
  const _pot = throwOptions?.potion || pick(_POTION_THROW_POOL);
  const _target = throwOptions?.target || pl;
  const _aim = throwOptions?.aim || _target;
  const _wind = throwOptions?.wind !== false;
  const dx = Math.sign(_aim.x - m.x), dy = Math.sign(_aim.y - m.y);
  ml.push(throwOptions?.message || (throwOptions?.target
    ? `${m.name}は${_target.name}に${_pot.name}を投げた！`
    : `${m.name}が謎の薬を投げた！`));
  const item = {
    name: _pot.name,
    type: "potion",
    effect: _pot.effect,
    value: _pot.value || 0,
    tile: _pot.tile,
    blessed: false,
    cursed: false,
    id: uid(),
  };
  throwItemAlongLine(m, dg, item, dx, dy, MW + MH, ml, pl, null, {
    killerMon: m,
    sourceIsPlayer: false,
    bbFn,
    fireTrapFn,
    animColor: throwOptions?.color || "#ff88ff",
    wind: _wind,
  });
  return true;
}

/* ===== モンスター近接攻撃ヘルパー ===== */
let _activeMonsterFireTrapFn = null;
export function monsterAttackPlayer(m, dg, pl, ml, msgFn, { skipVuln = false, skipThorn = false, ranged = false, damageMultiplier = 1, ignoreDefense = false, criticalLabel = false, onPlayerHit, onPlayerMiss, luFn = null, fireTrapFn = _activeMonsterFireTrapFn, attackName = "攻撃" } = {}) {
  if (isAttackSealed(m)) {
    ml.push(`${m.name}は攻撃が封印されていて殴れない！`);
    return;
  }
  const _fireMantleAttack = monHasFlameMantle(m);
  pl._dashInterrupt = true; /* 攻撃試行（ミス含む）でダッシュ中断 */
  if (checkPlayerPhysicalAttackEvasion(m, pl, ml, { attackName, onMiss: onPlayerMiss })) {
    return;
  }
  if (ranged && consumeBarrier(pl, ml)) return;
  const pdef = ignoreDefense ? 0 : calcPlayerDef(pl);
  const _effAtk = monEffectiveAttack(m);
  let dmg = calcAtkDefDmg(_effAtk, pdef, { defWeight: 1.5 });
  if (!skipVuln) {
    const vulnPc = findVulnPentacle(dg, pl.x, pl.y);
    if (vulnPc) dmg = vulnPc.cursed ? Math.max(1, Math.floor(dmg / 2)) : dmg * (vulnPc.blessed ? 4 : 2);
  }
  /* 脆弱：近接ダメージ+3 */
  if (hasAbility(pl.armor, "frail")) dmg += 3;
  /* 祝福防具：近接ダメージ-2 */
  if (pl.armor?.blessed) dmg = Math.max(1, dmg - 2);
  /* タトゥーバード: 25%で痛恨の一撃（ダメージ2倍） */
  const _tbCrit = m.subtype === "tattoobird" && !m.sealed && Math.random() < 0.25;
  if (_tbCrit) dmg *= 2;
  /* トロル系: 通常攻撃の25%で痛恨の一撃（ダメージ1.5倍） */
  const _trollCrit = m.baseKind === "troll" && !m.sealed && Math.random() < 0.25;
  if (_trollCrit) dmg = Math.max(1, Math.floor(dmg * 1.5));
  if (damageMultiplier !== 1) dmg = Math.max(1, Math.floor(dmg * damageMultiplier));
  /* 平和の指輪：受ける近接ダメージ半減 */
  if (hasRingEffect(pl, "peace_ring")) dmg = Math.max(1, Math.floor(dmg / 2));
  /* 凍結：物理ダメージ2倍 */
  const _fzLbl = frozenPhysicalLabel(pl);
  dmg = applyFrozenPhysicalMult(dmg, pl);
  /* 火ダルマの通常攻撃は炎属性。アイスやカレーの一時耐火も先に適用する。 */
  if (_fireMantleAttack) dmg = reduceFireDamage(dmg, pl);
  dmg = monScaleOutgoingDamage(m, dmg);
  pl.deathCause = attackName === "攻撃" ? `${m.name}の攻撃で` : `${m.name}の${attackName}で`;
  pl.hp -= dmg;
  onPlayerHit?.(dmg, m);
  /* 痛恨はダメージ数値の前：〜の攻撃！痛恨の一撃！Nダメージ！ */
  let _hitMsg = msgFn(dmg);
  _hitMsg = _hitMsg.replace(`${dmg}ダメージ！`, `${playerHpEffectLabel(pl, dmg)}！`);
  if (criticalLabel || _tbCrit || _trollCrit) _hitMsg = _hitMsg.replace(/(\d+)(ダメージ|回復)！/, "痛恨の一撃！$1$2！");
  if (_fzLbl && !_hitMsg.includes("凍結")) _hitMsg = _hitMsg.replace(/(\d+(?:ダメージ|回復)！)/, `$1${_fzLbl}`);
  ml.push(_hitMsg);
  const _thornRatio = skipThorn ? 0 : playerThornRatio(pl.armor);
  if (_thornRatio > 0 && dmg > 0 && !consumeBarrier(m, ml)) {
    const td = Math.max(1, Math.floor(dmg * _thornRatio));
    m.hp -= td;
    ml.push(`反射で${m.name}に${td}ダメージ！`);
    if (m.hp <= 0) killMonster(m, dg, pl, ml, luFn);
  }
  interruptPlayerSleep(pl, ml);
  weakenOrClearParalysis(pl, ml);
  /* 火ダルマ：炎属性攻撃 — 所持品への火ダメ＋油まみれボーナス */
  if (_fireMantleAttack && dmg > 0) {
    applyLightningToInventory(pl, dg, ml, null, null, true, { killerMon: m, sourceIsPlayer: false });
    const _oilyMult = (pl.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === pl.x && t.y === pl.y) ? 2 : 1;
    if (_oilyMult > 1) {
      const _bonusDmg = Math.max(1, Math.floor(dmg * 0.5));
      pl.hp -= _bonusDmg;
      ml.push(`油まみれに炎が燃え移った！${playerHpEffectLabel(pl, _bonusDmg)}！`);
    }
  }
  /* ノッカー：攻撃後にプレイヤーを2〜4マス吹き飛ばす */
  if (m.subtype === "knocker" && !m.sealed && dmg > 0 && pl.hp > 0) {
    if (hasRingEffect(pl, "core_ring")) {
      ml.push("体幹の指輪のおかげで踏ん張った！吹き飛ばされなかった！");
    } else {
      const _knLvl = m.monLevel || 1;
      const _knDist = _knLvl >= 3 ? 4 : _knLvl >= 2 ? 3 : 2;
      const _kndx = Math.sign(pl.x - m.x), _kndy = Math.sign(pl.y - m.y);
      if (_kndx !== 0 || _kndy !== 0) {
        const _knFromX = pl.x, _knFromY = pl.y;
        pushEntity(dg, pl.x, pl.y, _kndx, _kndy, _knDist, ml, "player", pl, pl, luFn, 5, m, {
          onMoved: moved => ml.push(`${m.name}の一撃で${moved}マス吹き飛ばされた！`),
        });
        if (pl.x !== _knFromX || pl.y !== _knFromY) {
          const _knTrap = (dg.traps || []).find(t => t.x === pl.x && t.y === pl.y);
          if (_knTrap) fireTrapFn?.(_knTrap, pl, dg, ml);
        }
      }
    }
  }
  /* ボス固有攻撃エフェクト */
  if (dmg > 0) {
    if (m.baseKind === "boss_blaze" && !m.sealed && Math.random() < MONSTER_SPECIAL_RATE.status) {
      if ((pl.statusImmune || 0) > 0) {
        ml.push(`${m.name}の鋭い爪が頭を掻いた！しかし状態防止中のため混乱しなかった！`);
      } else if ((pl.yogurtImmuneTurns || 0) > 0) {
        ml.push(`${m.name}の鋭い爪が頭を掻いた！しかし乳酸菌が混乱を防いだ！`);
      } else {
        const _ct = statusTurns("confuse", { kind: "player" });
        if (applyPlayerConfusion(pl, _ct, ml)) ml.push(`${m.name}の鋭い爪で頭を掻かれた！混乱した！(${_ct}ターン)`);
      }
    }
    if (m.baseKind === "boss_demonking" && !m.sealed && Math.random() < MONSTER_SPECIAL_RATE.status) {
      if ((pl.statusImmune || 0) > 0) {
        ml.push(`魔神王の一撃が魂を縛った！しかし状態防止中のため効かなかった！`);
      } else {
        const _pt = statusTurns("paralyze", { kind: "player" });
        applyPlayerParalyze(pl, _pt, { mode: "add" });
        ml.push(`魔神王の一撃が魂を縛った！金縛りになった！(${_pt}ターン)`);
      }
    }
    if (m.baseKind === "boss_warlord" && !m.sealed && Math.random() < MONSTER_SPECIAL_RATE.status) {
      if ((pl.statusImmune || 0) > 0) {
        ml.push(`魔将軍の刃が鎧を砕いた！しかし状態防止中のため効かなかった！`);
      } else if (!isStatusImmune(pl, ml)) {
        const _ds = statusTurns("defSoftened", { kind: "player" });
        pl.defSoftenedTurns = (pl.defSoftenedTurns || 0) + _ds;
        ml.push(`魔将軍の刃が鎧を砕いた！防御力が半減した！(${_ds}ターン)`);
      }
    }
    if (m.baseKind === "boss_skullking" && !m.sealed && Math.random() < 0.35) {
      const _drain = Math.min(20, pl.hp - 1);
    if (_drain > 0) { const _actualDrain = _drain; pl.hp -= _actualDrain; m.hp = Math.min(m.maxHp, m.hp + _actualDrain); ml.push(`骸骨王が命を吸い取った！${playerHpEffectLabel(pl, _actualDrain)}！`); }
    }
    if (m.baseKind === "boss_flamedragon" && !m.sealed) {
      const _oily = (pl.oilyTurns || 0) > 0 || dg.oilyTiles?.some(t => t.x === pl.x && t.y === pl.y);
      if (_oily) {
        const _xdmg = Math.max(1, Math.floor(dmg * 0.5));
        pl.deathCause = `${m.name}の炎攻撃により`;
        pl.hp -= _xdmg;
        ml.push(`油が引火して追加炎ダメージ！${playerHpEffectLabel(pl, _xdmg)}！`);
      }
    }
    if (m.baseKind === "boss_voidmonk" && !m.sealed && Math.random() < MONSTER_SPECIAL_RATE.status) {
      if ((pl.statusImmune || 0) > 0) {
        ml.push(`虚無の僧侶の呪いが魔力を封じた！しかし状態防止中のため効かなかった！`);
      } else {
        const _st = statusTurns("seal", { kind: "player" });
        pl.sealedTurns = (pl.sealedTurns || 0) + _st;
        ml.push(`虚無の僧侶の呪いが魔力を封じた！魔法が封印された！(${_st}ターン)`);
      }
    }
    if (m.baseKind === "boss_infernoking" && !m.sealed && Math.random() < MONSTER_SPECIAL_RATE.status) {
      if ((pl.statusImmune || 0) > 0) {
        ml.push(`煉獄公の爪に毒が！しかし状態防止中のため効かなかった！`);
      } else if (hasRingEffect(pl, "antidote_ring")) {
        ml.push(`煉獄公の爪に毒が！しかし指輪が毒を消した！`);
      } else if ((pl.yogurtImmuneTurns || 0) > 0) {
        ml.push(`煉獄公の爪に毒が！しかし乳酸菌が毒を防いだ！`);
      } else {
        const _poison = applyPlayerPoison(pl);
        ml.push(statusResultMessage(_poison, `煉獄公の爪に毒が！毒を受けた！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
      }
    }
    if (m.baseKind === "boss_abyssgod" && !m.sealed) {
      if (Math.random() < MONSTER_SPECIAL_RATE.status) {
        if ((pl.statusImmune || 0) > 0) {
          ml.push(`深淵神の一撃が意識を蝕んだ！しかし状態防止中のため効かなかった！`);
        } else {
          const _pt = statusTurns("paralyze", { kind: "player" });
          applyPlayerParalyze(pl, _pt, { mode: "add" });
          ml.push(`深淵神の一撃が意識を蝕んだ！金縛りになった！(${_pt}ターン)`);
        }
      }
      if (Math.random() < MONSTER_SPECIAL_RATE.status) {
        if ((pl.statusImmune || 0) > 0) {
          ml.push(`深淵神の呪いで防御が崩れた！しかし状態防止中のため効かなかった！`);
        } else if (!isStatusImmune(pl, ml)) {
          const _ds = statusTurns("defSoftened", { kind: "player" });
          pl.defSoftenedTurns = (pl.defSoftenedTurns || 0) + _ds;
          ml.push(`深淵神の呪いで防御が崩れた！防御力が半減した！(${_ds}ターン)`);
        }
      }
    }
    /* 中級ボス固有 on-hit */
    if (m.baseKind === "im_boss_titan" && !m.sealed && Math.random() < MONSTER_SPECIAL_RATE.status) {
      if ((pl.statusImmune || 0) > 0) {
        ml.push(`${m.name}の強烈な一撃！しかし状態防止中のため移動封じは効かなかった！`);
      } else {
        const _it = statusTurns("immobile", { kind: "player" });
        pl.immobileTurns = (pl.immobileTurns || 0) + _it;
        ml.push(`${m.name}の強烈な一撃！移動封じ！(${_it}ターン)`);
      }
    }
  }
  /* 吹き飛ばしの魔方陣：近接攻撃を受けたプレイヤーを吹き飛ばす */
  if (!ranged && dg.pentacles?.length > 0 && dmg > 0 && pl.hp > 0 && !inMagicSealRoom(pl.x, pl.y, dg)) {
    const _plRoom = findRoom(dg.rooms, pl.x, pl.y);
    const _kbPc = _plRoom && dg.pentacles.find(pc =>
      pc.kind === "knockback_aura" && findRoom(dg.rooms, pc.x, pc.y) === _plRoom);
    if (_kbPc) {
      if (hasRingEffect(pl, "core_ring")) {
        ml.push("体幹の指輪のおかげで踏ん張った！吹き飛ばされなかった！");
      } else {
        const _kdx = Math.sign(pl.x - m.x), _kdy = Math.sign(pl.y - m.y);
        if (_kdx !== 0 || _kdy !== 0) {
          const _dist = _kbPc.cursed ? 1 : _kbPc.blessed ? 99 : 5;
          const _kbFromX = pl.x, _kbFromY = pl.y;
          pushEntity(dg, pl.x, pl.y, _kdx, _kdy, _dist, ml, "player", pl, pl, luFn, 5, m, {
            onMoved: moved => ml.push(`${_kbPc.name}の力で${moved}マス吹き飛ばされた！`),
          });
          if (pl.x !== _kbFromX || pl.y !== _kbFromY) {
            const _kbLandTrap = (dg.traps || []).find(t => t.x === pl.x && t.y === pl.y);
            if (_kbLandTrap) fireTrapFn?.(_kbLandTrap, pl, dg, ml);
          }
        }
      }
    }
  }
}


function ramCharge(m, dg, pl, ml, opts = {}, onHit = null, onMiss = null, luFn = null) {
  const bounds = monsterBounds(m);
  const nearX = Math.max(bounds.x, Math.min(pl.x, bounds.x + bounds.width - 1));
  const nearY = Math.max(bounds.y, Math.min(pl.y, bounds.y + bounds.height - 1));
  let shoveX = Math.sign(pl.x - nearX);
  let shoveY = Math.sign(pl.y - nearY);
  if (shoveX === 0 && shoveY === 0) {
    shoveX = Math.sign(pl.x - (m.x + 0.5));
    shoveY = Math.sign(pl.y - (m.y + 0.5));
  }
  if (shoveX === 0 && shoveY === 0) shoveX = 1;

  monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}のラムチャージ！${d}ダメージ！`, {
    onPlayerHit: damage => {
      onHit?.(damage, m);
      if (pl.hp <= 0) return;
      const fromX = pl.x, fromY = pl.y;
      pushEntity(dg, pl.x, pl.y, shoveX, shoveY, 3, ml, "player", pl, pl, luFn, 5, m);
      if (pl.x === fromX && pl.y === fromY) return;
      ml.push(`${m.name}の強烈な体当たりで吹き飛ばされた！`);
      const landingTrap = (dg.traps || []).find(trap => trap.x === pl.x && trap.y === pl.y);
      if (landingTrap) opts.fireTrapFn?.(landingTrap, pl, dg, ml);
    },
    onPlayerMiss: onMiss,
    luFn: luFn,
  });
}

export function kingDustStorm(m, dg, pl, ml, onPlayerHit, onPlayerMiss, luFn) {
  ml.push(`${m.name}がダストストームを放った！`);
  pushSplashAnim(m.x, m.y, "#b8a777");
  const inStorm = (x, y) => monsterPointDistance(m, x, y) === 1;
  const plOnSanc = !inMagicSealRoom(pl.x, pl.y, dg) &&
    !!dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === pl.x && pc.y === pl.y);
  if (inStorm(pl.x, pl.y) && !plOnSanc) {
    monsterAttackPlayer(m, dg, pl, ml, damage => `ダストストームが${plName(pl)}を襲う！${damage}ダメージ！`, {
      damageMultiplier: 0.5,
      ranged: true,
      onPlayerHit: damage => {
        onPlayerHit?.(damage, m);
        if (!blockPlayerStatus(pl, ml, { proofAbility: "darkness_proof", proofMsg: "しかし防具が暗闇を防いだ！(耐暗闇)" })) {
          const turns = statusTurns("darkness", { kind: "player" });
          pl.darknessTurns = (pl.darknessTurns || 0) + turns;
          ml.push(`ダストストームで暗闇になった！(${turns}ターン)`);
        }
      },
      onPlayerMiss,
      luFn,
    });
  }

  for (const victim of [...dg.monsters]) {
    if (victim === m) continue;
    if (victim.hp <= 0 || !dg.monsters.includes(victim) || victim.disguisedAsItem) continue;
    if (!monsterBodyCells(victim).some(cell => inStorm(cell.x, cell.y))) continue;
    const normalDamage = monScaleOutgoingDamage(m, calcAtkDefDmg(m.atk, victim.def || 0, { defWeight: 1, variance: false }) + rng(-1, 1));
    const damage = Math.max(1, Math.floor(normalDamage * 0.5));
    const res = applyDamageToMonster(victim, damage, {
      isPhysical: true,
      attacker: m,
      dungeon: dg,
      player: pl,
      messages: ml,
      killIfDead: true,
      luFn: luFn || null,
    });
    if (res.blocked) continue;
    ml.push(`ダストストームが${victim.name}に命中！${res.damage}ダメージ！`);
    if (victim.hp > 0) {
      if (victim.type === "guard") {
        ml.push(`${victim.name}には暗闇が効かなかった！`);
      } else if ((victim.statusImmune || 0) > 0) {
        ml.push(`${victim.name}には暗闇が効かなかった！(状態防止中)`);
      } else {
        const turns = statusTurns("darkness", { kind: "monster", target: victim });
        if (applyMonsterDarkness(victim, turns, ml) > 0) {
          ml.push(`${victim.name}はダストストームで暗闇になった！(${turns}ターン)`);
        }
      }
    }
  }
}

/* ===== MONSTER DEFINITIONS ===== */
/*
 * ────────────────────────────────────────────────────────────────
 * 新しい敵を追加する手順:
 *   1. MONS配列に新しいエントリを追加（出現階層順で挿入）
 *      必須: name, hp, atk, def, exp, speed, tile, kind, baseKind, monLevel:1
 *      特殊: float, wallWalker, maxAttacks, subtype, wandEffect, randomStatusWands, randomElementalWands, penaltyOnly, floodedOnly
 *        subtype の選択肢: "archer" | "stonethrow" | "wanduser" | "supporter"
 *                         | "thief" | "goldthief" | "runner" | "itemblast" | "stealthrower"
 *                         | "dangerousPetal"（静止・睡眠の花粉）
 *                         | "waterFlower"（静止・敵誘導弾）
 *                         | "giantEel"（隣接・拘束）
 *                         | "seaDevil"（隣接・3回攻撃）
 *                         (特殊AIが必要なら monsterAI に追記)
 *        wandEffect: subtype:"wanduser" の固定杖。randomStatusWands なら状態異常杖、randomElementalWands なら炎・雷・氷から毎回抽選
 *   2. 同じエントリの levels: [...] にLv2・Lv3のテンプレートを記述
 *      (省略するとレベルアップ不可)
 *   3. 特殊AIが必要なら monsterAI() の subtype 判定ブロックに追加
 * ────────────────────────────────────────────────────────────────
 */
/* ── 各モンスターに minFloor / maxFloor を設定。
 *    pickMonsterDef(depth) が範囲フィルタ＋lv2/lv3スポーン確率を計算する。
 *    コメントの「N〜M階」は minFloor〜maxFloor に対応。
 * ── */
export const MONS = [
  { name: "ネズミ",       hp: 10, atk: 5, def: 0,  exp: 3,   speed: 1,   tile: 6,  kind: "beast",    baseKind: "rat",          monLevel: 1, minFloor: 1,  maxFloor: 10, dungeonFloors: { beginner: { min: 1, max: 3 }, intermediate: { min: 1, max: 3 }, advanced: { min: 1, max: 3 } },
    levels: [
      { name: "殺人ネズミ",         hp: 28, atk: 30, def: 1,  exp: 28, dungeonFloors: { advanced: { min: 8, max: 9 } } },
      { name: "ものすごいネズミ",   hp: 48, atk: 76, def: 3,  exp: 220, dungeonFloors: { advanced: { min: 14, max: 15 } } },
    ],
  },
  { name: "バット",       hp: 14, atk: 5, def: 0,  exp: 4,   speed: 1,   tile: 103, kind: "beast",   baseKind: "bat",           monLevel: 1, minFloor: 1,  maxFloor: 9,  float: true, flightOnly: true, dungeonFloors: { beginner: { min: 1, max: 4 }, intermediate: { min: 1, max: 4 }, advanced: { min: 1, max: 4 } },
    levels: [
      { name: "青バット",               hp: 34, atk: 18, def: 8,  exp: 25, dungeonFloors: { advanced: { min: 7, max: 9 } } },
      { name: "ゴルァバット",           hp: 54, atk: 44, def: 18,  exp: 200, dungeonFloors: { advanced: { min: 13, max: 15 } } },
    ],
  },
  { name: "ムカデ",       hp: 15, atk: 6, def: 8,  exp: 6,   speed: 1,   tile: 12,  kind: "beast",   baseKind: "centipede",     monLevel: 1, minFloor: 1,  maxFloor: 9,  dungeonFloors: { beginner: { min: 2, max: 5 }, intermediate: { min: 1, max: 4 }, advanced: { min: 1, max: 5 } },
    levels: [
      { name: "巨大ムカデ",             hp: 32, atk: 18, def: 24,  exp: 35, dungeonFloors: { advanced: { min: 9, max: 11 } } },
      { name: "重装甲ムカデ",           hp: 52, atk: 40, def: 42, exp: 320, dungeonFloors: { advanced: { min: 15, max: 17 } } },
    ],
  },
  { name: "マイナーダイミョウ", hp: 34, atk: 18, def: 6,  exp: 40,  speed: 1,   tile: 158, kind: "humanoid", baseKind: "itemblaster",  monLevel: 1, minFloor: 6,  maxFloor: 22, subtype: "itemblast", dungeonFloors: { beginner: null, intermediate: { min: 12, max: 14 }, advanced: { min: 7, max: 15 } },
    levels: [
      { name: "メジャーダイミョウ",     hp: 58, atk: 34, def: 16,  exp: 140,  dungeonFloors: { advanced: { min: 27, max: 29 } } },
      { name: "ミフネ",                 hp: 82, atk: 58, def: 26,  exp: 550  },
    ],
  },
  { name: "はぐれ乱波",   hp: 30, atk: 18, def: 6,  exp: 42,  speed: 1,   tile: 153, kind: "humanoid", baseKind: "stealthrower", monLevel: 1, minFloor: 8,  maxFloor: 24, subtype: "stealthrower", dungeonFloors: { beginner: null, intermediate: { min: 12, max: 14 }, advanced: { min: 9, max: 17 } },
    levels: [
      { name: "闇透破",                 hp: 52, atk: 34, def: 16,  exp: 180,  dungeonFloors: { advanced: { min: 24, max: 26 } } },
      { name: "草",                     hp: 74, atk: 58, def: 26,  exp: 580 },
    ],
  },
  { name: "つらら小僧",   hp: 20, atk: 9, def: 6,  exp: 10,  speed: 1,   tile: 7,  kind: "beast",    baseKind: "kobold",        monLevel: 1, minFloor: 2,  maxFloor: 13, elemWeak: "fire", dungeonFloors: { beginner: { min: 3, max: 6 }, intermediate: { min: 2, max: 5 }, advanced: { min: 4, max: 5 } },
    levels: [
      { name: "氷柱鬼",             hp: 38, atk: 22, def: 12,  exp: 35, dungeonFloors: { advanced: { min: 10, max: 11 } } },
      { name: "永久凍土鬼",         hp: 68, atk: 50, def: 24, exp: 260, dungeonFloors: { advanced: { min: 16, max: 17 } } },
    ],
  },
  { name: "ゴブリン",     hp: 24, atk: 10, def: 3,  exp: 14,  speed: 1,   tile: 8,  kind: "humanoid", baseKind: "goblin",        monLevel: 1, minFloor: 3,  maxFloor: 16, dungeonFloors: { beginner: { min: 5, max: 7 }, intermediate: { min: 3, max: 6 }, advanced: { min: 5, max: 7 } },
    levels: [
      { name: "ゴブリン頭",         hp: 48, atk: 26, def: 9,  exp: 45, dungeonFloors: { advanced: { min: 12, max: 13 } } },
      { name: "ゴブリン王",         hp: 84, atk: 58, def: 18, exp: 320, dungeonFloors: { advanced: { min: 18, max: 20 } } },
    ],
  },
  { name: "インプ",       hp: 25, atk: 10, def: 6,  exp: 18,  speed: 2,   tile: 164, kind: "beast",    baseKind: "imp",           monLevel: 1, minFloor: 3,  maxFloor: 17, float: true, dungeonFloors: { beginner: { min: 9, max: 10 }, intermediate: { min: 6, max: 8 }, advanced: { min: 5, max: 12 } },
    levels: [
      { name: "レッサーインプ",     hp: 42, atk: 22, def: 13,  exp: 55, dungeonFloors: { advanced: { min: 15, max: 18 } } },
      { name: "アークインプ",       hp: 58, atk: 40, def: 24, exp: 360, dungeonFloors: { advanced: { min: 20, max: 22 } } },
    ],
  },
  { name: "スケルトン",   hp: 27, atk: 16, def: 2,  exp: 20,  speed: 1,   tile: 9,  kind: "undead",   baseKind: "skeleton",      monLevel: 1, minFloor: 4,  maxFloor: 18, dungeonFloors: { beginner: { min: 7, max: 9 }, intermediate: { min: 4, max: 6 }, advanced: { min: 5, max: 12 } },
    levels: [
      { name: "骸骨戦士",             hp: 46, atk: 38, def: 5,  exp: 60, dungeonFloors: { advanced: { min: 15, max: 18 } } },
      { name: "アンデッドナイ",       hp: 74, atk: 74, def: 10, exp: 420, dungeonFloors: { advanced: { min: 20, max: 22 } } },
    ],
  },
  { name: "フクマル",     hp: 12, atk: 0, def: 4,  exp: 80,  speed: 2,   tile: 171, kind: "beast",    baseKind: "runner",        monLevel: 1, minFloor: 5,  maxFloor: 30, subtype: "runner", dungeonFloors: { beginner: { min: 5, max: 8 }, intermediate: { min: 4, max: 6 }, advanced: { min: 4, max: 22 } },
    levels: [
      { name: "フクフクマル",       hp: 20, atk: 0, def: 16,  exp: 220,  dungeonFloors: { advanced: { min: 17, max: 19 } } },
      { name: "コイトフクマル",     hp: 30, atk: 0, def: 32,  exp: 600, dungeonFloors: { advanced: { min: 20, max: 22 } } },
    ],
  },
  { name: "ゾンビ",       hp: 52, atk: 24, def: 0,  exp: 36,  speed: 0.5, tile: 10, kind: "undead",   baseKind: "zombie",        monLevel: 1, minFloor: 6,  maxFloor: 19, elemWeak: "fire", desc: "歩みは遅いが、一撃が重い。", dungeonFloors: { beginner: { min: 7, max: 10 }, intermediate: { min: 7, max: 10 }, advanced: { min: 5, max: 14 } },
    levels: [
      { name: "中ゾンビ",           hp: 98, atk: 44, def: 1, exp: 100,  dungeonFloors: { advanced: { min: 17, max: 21 } } },
      { name: "強ゾンビ",           hp: 150, atk: 74, def: 3, exp: 520, dungeonFloors: { advanced: { min: 22, max: 24 } } },
    ],
  },
  { name: "ワッカ",       hp: 25, atk: 11, def: 4,  exp: 18,  speed: 1,   tile: 172, kind: "beast",    baseKind: "wokka",         monLevel: 1, minFloor: 6,  maxFloor: 18, waterWalker: true, subtype: "stonethrow", dungeonFloors: { beginner: { min: 8, max: 10 }, intermediate: { min: 8, max: 10 }, advanced: { min: 6, max: 14 } },
    levels: [
      { name: "ぷにぷにワッカ",     hp: 44, atk: 24, def: 10,  exp: 55 },
      { name: "シン・ワッカ",       hp: 72, atk: 64, def: 26,  exp: 420 },
    ],
  },
  { name: "分裂スライム", hp: 27, atk: 13, def: 3,  exp: 25,  speed: 1,   tile: 113, kind: "beast",    baseKind: "slime",         monLevel: 1, minFloor: 7,  maxFloor: 20, elemWeak: "fire", subtype: "splitter", dungeonFloors: { beginner: { min: 6, max: 8 }, intermediate: { min: 5, max: 9 }, advanced: { min: 6, max: 14 } },
    levels: [
      { name: "緑分裂スライム",     hp: 52, atk: 26, def: 9,  exp: 75 },
      { name: "赤分裂スライム",     hp: 95, atk: 66, def: 24,  exp: 520 },
    ],
  },
  { name: "アーチャー",   hp: 22, atk: 12, def: 3,  exp: 16,  speed: 1,   tile: 148, kind: "humanoid", baseKind: "archer",        monLevel: 1, minFloor: 8,  maxFloor: 21, subtype: "archer", dungeonFloors: { beginner: { min: 4, max: 6 }, intermediate: { min: 4, max: 6 }, advanced: { min: 5, max: 12 } },
    levels: [
      { name: "古参アーチャー",     hp: 42, atk: 28, def: 8,  exp: 50, dungeonFloors: { advanced: { min: 15, max: 20 } } },
      { name: "弓の達人",           hp: 64, atk: 74, def: 22, exp: 420, dungeonFloors: { advanced: { min: 24, max: 26 } } },
    ],
  },
  { name: "ウルフ",       hp: 29, atk: 14, def: 3,  exp: 25,  speed: 2,   tile: 56, kind: "beast",    baseKind: "wolf",          monLevel: 1, minFloor: 9,  maxFloor: 22, dungeonFloors: { beginner: null, intermediate: { min: 9, max: 11 }, advanced: { min: 7, max: 16 } },
    levels: [
      { name: "強ウルフ",           hp: 54, atk: 36, def: 9,  exp: 75,  dungeonFloors: { advanced: { min: 19, max: 22 } } },
      { name: "フェンリル",         hp: 85, atk: 72, def: 18, exp: 600, dungeonFloors: { advanced: { min: 24, max: 26 } } },
    ],
  },
  { name: "コソドロ",     hp: 20, atk: 10, def: 3,  exp: 22,  speed: 2,   tile: 170, kind: "humanoid", baseKind: "thief",         monLevel: 1, minFloor: 9,  maxFloor: 20, subtype: "thief", dungeonFloors: { beginner: null, intermediate: { min: 9, max: 12 }, advanced: { min: 7, max: 16 } },
    levels: [
      { name: "大盗賊",             hp: 48, atk: 22, def: 14,  exp: 110  },
      { name: "怪盗",               hp: 62, atk: 44, def: 24,  exp: 420  },
    ],
  },
  { name: "レプラコーン", hp: 22, atk: 10, def: 4,  exp: 45,  speed: 2,   tile: 109, kind: "humanoid", baseKind: "leprechaun",    monLevel: 1, minFloor: 11, maxFloor: 24, subtype: "goldthief", dungeonFloors: { beginner: null, intermediate: { min: 13, max: 15 }, advanced: { min: 7, max: 16 } },
    levels: [
      { name: "クルラコーン",         hp: 44, atk: 18, def: 12,  exp: 160  },
      { name: "エルドラド",           hp: 62, atk: 38, def: 23,  exp: 520  },
    ],
  },
  { name: "錆虫",         hp: 20, atk: 8, def: 12,  exp: 30,  speed: 1,   tile: 75, kind: "beast",    baseKind: "rustbug",       monLevel: 1, minFloor: 10, maxFloor: 23, elemWeak: "thunder", subtype: "ruster", dungeonFloors: { beginner: null, intermediate: { min: 10, max: 12 }, advanced: { min: 8, max: 17 } },
    levels: [
      { name: "赤錆虫",             hp: 38, atk: 18, def: 24,  exp: 110,  dungeonFloors: { advanced: { min: 21, max: 23 } } },
      { name: "錆喰い蟲",           hp: 52, atk: 30, def: 36,  exp: 480 },
    ],
  },
  { name: "足払い鬼",     hp: 28, atk: 13, def: 4,  exp: 24,  speed: 1,   tile: 151, kind: "humanoid", baseKind: "tripper",      monLevel: 1, minFloor: 5,  maxFloor: 24, subtype: "tripper", dungeonFloors: { beginner: { min: 5, max: 8 }, intermediate: { min: 5, max: 7 }, advanced: { min: 7, max: 16 } },
    levels: [
      { name: "転倒鬼",             hp: 42, atk: 22, def: 10,  exp: 120,  dungeonFloors: { advanced: { min: 18, max: 22 } } },
      { name: "崩し羅刹",           hp: 56, atk: 40, def: 18, exp: 450 },
    ],
  },
  { name: "ウィザード",   hp: 24, atk: 12, def: 4,  exp: 35,  speed: 1,   tile: 175, kind: "humanoid", baseKind: "wizard",        monLevel: 1, minFloor: 11, maxFloor: 24, subtype: "wanduser", randomElementalWands: true, dungeonFloors: { intermediate: { min: 11, max: 13 }, advanced: { min: 9, max: 17 } },
    levels: [
      { name: "強ウィザード",       hp: 44, atk: 20, def: 11,  exp: 150,  dungeonFloors: { advanced: { min: 22, max: 25 } } },
      { name: "大魔導士",           hp: 64, atk: 42, def: 24, exp: 550 },
    ],
  },
  { name: "カラペン",     hp: 32, atk: 16, def: 8,  exp: 35,  speed: 1,   tile: 183, kind: "beast",    baseKind: "itempusher",  monLevel: 1, minFloor: 11, maxFloor: 30, float: true, subtype: "itempusher", dungeonFloors: { beginner: null, intermediate: { min: 13, max: 15 }, advanced: { min: 9, max: 22 } },
    levels: [
      { name: "パタペン",             hp: 54, atk: 30, def: 18,  exp: 140,  dungeonFloors: { advanced: { min: 18, max: 23 } } },
      { name: "ゴゴペン",             hp: 78, atk: 50, def: 30, exp: 520, dungeonFloors: { advanced: { min: 24, max: 30 } } },
    ],
  },
  { name: "危険な花びら", hp: 62, atk: 16, def: 12,  exp: 140,  speed: 1, tile: 206, kind: "beast", baseKind: "dangerousPetal", monLevel: 1, minFloor: 15, maxFloor: 35, stationary: true, elemWeak: "fire", subtype: "dangerousPetal", sleepOnDeath: true, dungeonFloors: { beginner: null, intermediate: { min: 18, max: 20 }, advanced: { min: 13, max: 24 } },
    desc: "自分からは移動しない。睡眠の花粉は隣接時25%、遠距離時12.5%で使う。倒されると25%で周囲にも眠りを広げる。レベル2は遠距離一直線、レベル3は同じ部屋まで届く。",
    levels: [
      { name: "破滅の花びら", hp: 92, atk: 40, def: 24, exp: 540, dungeonFloors: { advanced: { min: 25, max: 29 } } },
      { name: "超危険な花びら", hp: 112, atk: 58, def: 32, exp: 1380, dungeonFloors: { advanced: { min: 30, max: 35 } } },
    ],
  },
  { name: "夢喰い",       hp: 54, atk: 32, def: 18,  exp: 160,  speed: 1,   tile: 178, kind: "beast",    baseKind: "dreamEater",  monLevel: 1, minFloor: 15, maxFloor: 35, subtype: "dreamEater", dungeonFloors: { intermediate: { min: 18, max: 20 }, advanced: { min: 13, max: 24 } },
    desc: "眠っている敵を起こして夢を喰らい、自分のHPを回復する。プレイヤーが眠っているときは2倍打撃とHP吸収を行う。",
    levels: [
      { name: "強夢喰い",       hp: 72, atk: 64, def: 26, exp: 540, dungeonFloors: { advanced: { min: 25, max: 28 } } },
      { name: "夢喰い王",       hp: 89, atk: 97, def: 31, exp: 1350, dungeonFloors: { advanced: { min: 29, max: 35 } } },
    ],
  },
  { name: "アイテムモドキ", hp: 35, atk: 22, def: 7,  exp: 45,  speed: 1,   tile: 167, kind: "beast",    baseKind: "itemMimic",  monLevel: 1, minFloor: 9, maxFloor: 30, subtype: "itemMimic", dungeonFloors: { beginner: null, intermediate: { min: 8, max: 10 }, advanced: { min: 8, max: 21 } },
    desc: "床のアイテムに化ける。拾おうとすると正体を現し、その場で攻撃する。",
    levels: [
      { name: "強アイテムモドキ", hp: 58, atk: 56, def: 18,  exp: 190,  dungeonFloors: { advanced: { min: 22, max: 25 } } },
      { name: "アイテムモドキ王", hp: 76, atk: 96, def: 24, exp: 650, dungeonFloors: { advanced: { min: 26, max: 30 } } },
    ],
  },
  { name: "ひとくいばこ", hp: 20, atk: 40, def: 10, exp: 150, speed: 1,   tile: 267, kind: "material", baseKind: "hitokuibako", monLevel: 1, minFloor: 6, maxFloor: 50, subtype: "hitokuibako", disguiseOnly: true, dungeonFloors: { beginner: null, intermediate: null, advanced: { min: 11, max: 22 }, legend: { min: 6, max: 25 } },
    desc: "アイテムに化けており、拾って持ち歩くことができる。使おうとしたり投げ当てたりすると正体を現して襲いかかる。",
    levels: [
      { name: "ミミック",         hp: 45, atk: 65, def: 22, exp: 420,  dungeonFloors: { advanced: { min: 23, max: 30 }, legend: { min: 26, max: 40 } } },
      { name: "パンドラボックス", hp: 75, atk: 95, def: 32, exp: 1100, dungeonFloors: { legend: { min: 41, max: 50 } } },
    ],
  },
  { name: "ひょい河童",   hp: 48, atk: 24, def: 23,  exp: 130,  speed: 1,   tile: 247, kind: "humanoid", baseKind: "itemThrower",  monLevel: 1, minFloor: 13, maxFloor: 35, subtype: "itemThrower", dungeonFloors: { beginner: null, intermediate: { min: 15, max: 17 }, advanced: { min: 11, max: 25 } },
    desc: "床のアイテムを拾い、一直線上から投げつける（命中率82%）。投げる前に倒せばアイテムを落とす。",
    levels: [
      { name: "剛腕水虎",     hp: 76, atk: 56, def: 38,  exp: 480, dungeonFloors: { advanced: { min: 26, max: 30 } } },
      { name: "豪傑九千坊",   hp: 94, atk: 82, def: 50, exp: 1260, dungeonFloors: { advanced: { min: 31, max: 35 } } },
    ],
  },
  { name: "ヤドカリ壺荒らし", hp: 58, atk: 34, def: 34, exp: 180, speed: 1, tile: 234, kind: "beast", baseKind: "potRaider", monLevel: 1, minFloor: 14, maxFloor: 50, elemWeak: "thunder", subtype: "potRaider", desc: "同レベルの新たなヤドカリ壺荒らしを容量の残った壺へ押し込む（1体につき在庫4体まで。残りの在庫がドロップすることはない）。Lv2は一直線上3マス以内から、Lv3は4マス以内から放物線で投げ込む（外れると隣に出現）。壺を割るか吸い出すとヤドカリ壺荒らしが現れる。", dungeonFloors: { beginner: null, intermediate: { min: 14, max: 16 }, advanced: { min: 14, max: 16 }, legend: { min: 23, max: 26 } },
    levels: [
      { name: "大ヤドカリ壺荒らし", hp: 86, atk: 68, def: 46, exp: 520, dungeonFloors: { intermediate: { min: 17, max: 20 }, advanced: { min: 25, max: 27 }, legend: { min: 36, max: 39 } } },
      { name: "ヤドカリ壺大将", hp: 115, atk: 108, def: 56, exp: 1400, dungeonFloors: { legend: { min: 48, max: 50 } } },
    ],
  },
  { name: "炎の料理人", hp: 46, atk: 24, def: 14, exp: 140, speed: 1, tile: 237, kind: "humanoid", baseKind: "fireCook", monLevel: 1, minFloor: 14, maxFloor: 50, elemWeak: "ice", subtype: "fireCook", desc: "隣接すると装備中でない所持品を焦げた料理へ変える。ヤバイ料理は焦げた料理に再調理し、腐った食料は元に戻す。焦げた料理をさらに焦がすとヤバイ料理になる。中身入りの壺は割って中身を散らす。", dungeonFloors: { beginner: null, intermediate: { min: 14, max: 16 }, advanced: { min: 14, max: 16 }, legend: { min: 23, max: 26 } },
    levels: [
      { name: "炎の中華料理人", hp: 76, atk: 46, def: 24, exp: 400, dungeonFloors: { intermediate: { min: 17, max: 20 }, advanced: { min: 25, max: 27 }, legend: { min: 36, max: 39 } } },
      { name: "炎の中華体育料理人", hp: 104, atk: 74, def: 34, exp: 1100, dungeonFloors: { intermediate: null, advanced: { min: 44, max: 47 }, legend: { min: 48, max: 50 } } },
    ],
  },
  { name: "シルフ", hp: 54, atk: 30, def: 18, exp: 120, speed: 1, tile: 236, kind: "beast", baseKind: "sylph", monLevel: 1, minFloor: 11, maxFloor: 35, float: true, subtype: "windAura", desc: "常にランダムな方向への風をまとい、範囲内の矢・石・投擲・ブレスを風向きへ曲げる。Lv1は周囲3×3、Lv2は5×5、Lv3は7×7に広がる。", dungeonFloors: { beginner: null, intermediate: { min: 11, max: 13 }, advanced: { min: 11, max: 13 }, legend: { min: 16, max: 18 } },
    levels: [
      { name: "ハイシルフ", hp: 74, atk: 54, def: 28, exp: 380, dungeonFloors: { intermediate: null, advanced: { min: 22, max: 24 }, legend: { min: 29, max: 32 } } },
      { name: "シルフィード", hp: 92, atk: 86, def: 36, exp: 1050, dungeonFloors: { intermediate: null, advanced: null, legend: { min: 44, max: 47 } } },
    ],
  },
  { name: "ボムスライム", hp: 50, atk: 26, def: 8,  exp: 80,  speed: 1,   tile: 114, kind: "beast",    baseKind: "bombslime",     monLevel: 1, minFloor: 11, maxFloor: 24, elemWeak: "fire", subtype: "deathbomb", dungeonFloors: { intermediate: { min: 11, max: 15 }, advanced: { min: 10, max: 19 } },
    levels: [
      { name: "ニトロスライム",     hp: 84, atk: 56, def: 18,  exp: 260  },
      { name: "メテオスライム",     hp: 128, atk: 102, def: 26,  exp: 820 },
    ],
  },
  { name: "ボルガ",       hp: 24, atk: 22, def: 0,  exp: 90,  speed: 1,   tile: 159, kind: "humanoid", baseKind: "bombgoblin",    monLevel: 1, minFloor: 12, maxFloor: 26, subtype: "kamikaze", dungeonFloors: { intermediate: null, advanced: { min: 10, max: 19 } },
    levels: [
      { name: "ボルガ博士",         hp: 48, atk: 58, def: 2,  exp: 260,  speed: 1 },
      { name: "頭の中にダイナマイト", hp: 72, atk: 105, def: 5,  exp: 780 },
    ],
  },
  { name: "水晶スライム", hp: 12, atk: 18, def: 10,  exp: 70,  speed: 1,   tile: 115, kind: "beast",    baseKind: "crystalslime",  monLevel: 1, minFloor: 13, maxFloor: 26, elemWeak: "fire", fixedDamageOnly: true, dungeonFloors: { intermediate: { min: 16, max: 18 }, advanced: { min: 10, max: 19 } },
    levels: [
      { name: "プラチナスライム",   hp: 20, atk: 42, def: 18,  exp: 220  },
      { name: "ダマスカスライム",   hp: 30, atk: 75, def: 30,  exp: 720 },
    ],
  },
  { name: "ゴースト",     hp: 32, atk: 18, def: 8,  exp: 60,  speed: 1,   tile: 145, kind: "undead",   baseKind: "rockspirit",    monLevel: 1, minFloor: 14, maxFloor: 28, wallWalker: true, dungeonFloors: { intermediate: { min: 14, max: 16 }, advanced: { min: 10, max: 20 } },
    levels: [
      { name: "ファントム",         hp: 54, atk: 36, def: 18,  exp: 200  },
      /* 長居罰の最上位壁抜け：高耐久・高火力・3倍速。壁・他敵を迂回して接近 */
      { name: "ミラージュ",         hp: 78, atk: 64, def: 28, exp: 680, speed: 3 },
    ],
  },
  /* 長居ペナルティ専用：壁抜け・浮遊。等速・特技なしだが、ミラージュを上回る正面戦闘力と低経験値 */
  { name: "刻限の巨像", hp: 260, atk: 68, def: 30, exp: 20, speed: 1, tile: 249, kind: "beast", baseKind: "timeoutPunisher", monLevel: 1, minFloor: 1, maxFloor: 50, wallWalker: true, float: true, penaltyOnly: true,
    desc: "同一フロアに長居したときだけ現れる。等速で特殊能力はないが、非常に頑丈で攻撃力も高い。" },
  { name: "やかん小僧",   hp: 42, atk: 20, def: 16,  exp: 95,  speed: 1,   tile: 11, kind: "humanoid", baseKind: "orc",           monLevel: 1, minFloor: 14, maxFloor: 26, elemWeak: "ice", subtype: "powercharge", desc: "隣接時に力を溜める（沸騰する）ことがある。力を溜めた次のターンだけ、防御力を無視する痛恨の一撃を放つ。", dungeonFloors: { intermediate: { min: 15, max: 17 }, advanced: { min: 10, max: 19 } },
    levels: [
      { name: "沸騰やかん",         hp: 68, atk: 44, def: 30, exp: 260,  dungeonFloors: { advanced: { min: 22, max: 24 } } },
      { name: "大爆発やかん",       hp: 98, atk: 76, def: 46, exp: 750, dungeonFloors: { advanced: { min: 25, max: 26 } } },
    ],
  },
  { name: "ゼラチンキューブ", hp: 68, atk: 20, def: 0, exp: 110,  speed: 0.5, tile: 174, kind: "beast", baseKind: "gelcube",       monLevel: 1, minFloor: 15, maxFloor: 50, elemWeak: "fire", dungeonFloors: { intermediate: { min: 16, max: 18 }, advanced: { min: 12, max: 22 } },
    levels: [
      { name: "大ゼラチンキューブ",   hp: 125, atk: 44, def: 1,  exp: 320, dungeonFloors: { advanced: { min: 25, max: 27 } } },
      { name: "暴食ゼラチンキューブ", hp: 185, atk: 82, def: 3, exp: 900, dungeonFloors: { advanced: { min: 28, max: 29 } } },
    ],
  },
  { name: "岩砕き",       hp: 86, atk: 62, def: 36,  exp: 190,  speed: 0.5, tile: 154, kind: "beast",    baseKind: "walldigger",    monLevel: 1, minFloor: 16, maxFloor: 50, wallDigger: true, dungeonFloors: { intermediate: null, advanced: { min: 12, max: 23 } },
    levels: [
      { name: "山崩し",             hp: 116, atk: 96, def: 44, exp: 520 },
      { name: "大地穿ち",           hp: 148, atk: 140, def: 50, exp: 1350 },
    ],
  },
  { name: "仕掛け花火師", hp: 32, atk: 16, def: 7,  exp: 120,  speed: 1,   tile: 150, kind: "humanoid", baseKind: "trapmaster",    monLevel: 1, minFloor: 16, maxFloor: 50, subtype: "trapmaster", elemWeak: "ice", dungeonFloors: { intermediate: { min: 17, max: 19 }, advanced: { min: 12, max: 22 } },
    levels: [
      { name: "爆導師",             hp: 54, atk: 34, def: 20,  exp: 300  },
      { name: "煙火覇王",           hp: 78, atk: 58, def: 32, exp: 850 },
    ],
  },
  { name: "にじりヘビ",   hp: 46, atk: 26, def: 15,  exp: 95,  speed: 1,   tile: 161, kind: "beast",    baseKind: "serpent",       monLevel: 1, minFloor: 17, maxFloor: 50, elemWeak: "ice", maxAttacks: 2, desc: "隣接時25%で毒撃（1回攻撃、毒薬と同じ毒）。不発時は通常の二回攻撃。", dungeonFloors: { intermediate: null, advanced: { min: 12, max: 22 } },
    levels: [
      { name: "スパークヘビ",       hp: 80, atk: 62, def: 34,  exp: 320  },
      { name: "暗黒ヘビ",           hp: 104, atk: 97, def: 46, exp: 900 },
    ],
  },
  { name: "ゴールドタイガー", hp: 42, atk: 22, def: 10,  exp: 110,  speed: 1,   tile: 149, kind: "humanoid", baseKind: "trapthrower",   monLevel: 1, minFloor: 18, maxFloor: 50, subtype: "trapthrower", dungeonFloors: { intermediate: { min: 18, max: 20 }, advanced: { min: 14, max: 24 } },
    levels: [
      { name: "ずっと見てタイガー", hp: 68, atk: 42, def: 20,  exp: 300  },
      { name: "よく頑張っタイガー", hp: 92, atk: 68, def: 30, exp: 820 },
    ],
  },
  { name: "杖術師",       hp: 30, atk: 14, def: 12,  exp: 110,  speed: 1,   tile: 44, kind: "humanoid", baseKind: "witchdoc",      monLevel: 1, minFloor: 18, maxFloor: 50, subtype: "wanduser", randomStatusWands: true, desc: "呪い・混乱・眠り・テレポート・鈍足の杖をランダムに振る。距離3を保って近づかない。", dungeonFloors: { intermediate: null, advanced: { min: 14, max: 29 } },
    levels: [
      { name: "杖魔人",             hp: 68, atk: 48, def: 40,  exp: 450  },
      { name: "杖ゴミ",             hp: 80, atk: 65, def: 47, exp: 1240 },
    ],
  },
  { name: "強引タヌキ",   hp: 42, atk: 20, def: 8,  exp: 130,  speed: 1,   tile: 214, kind: "humanoid", baseKind: "disarmer",      monLevel: 1, minFloor: 19, maxFloor: 50, subtype: "disarmer", dungeonFloors: { intermediate: null, advanced: { min: 15, max: 25 } },
    levels: [
      { name: "無理矢理タヌキ",     hp: 84, atk: 54, def: 24,  exp: 360  },
      { name: "すっぽんタヌキ",     hp: 100, atk: 68, def: 28, exp: 950 },
    ],
  },
  { name: "かいりきベア", hp: 68, atk: 32, def: 12,  exp: 140,  speed: 1,   tile: 146, kind: "humanoid", baseKind: "monsterthrow",  monLevel: 1, minFloor: 20, maxFloor: 50, subtype: "monsterthrow", dungeonFloors: { intermediate: null, advanced: { min: 15, max: 25 } },
    levels: [
      { name: "かいりきベア・セブン", hp: 115, atk: 62, def: 22, exp: 400  },
      { name: "かいりきベア・イレブン", hp: 165, atk: 102, def: 30, exp: 1050 },
    ],
  },
  { name: "シャーマン",   hp: 60, atk: 26, def: 26,  exp: 200,  speed: 1,   tile: 55, kind: "humanoid", baseKind: "shaman",        monLevel: 1, minFloor: 21, maxFloor: 50, subtype: "supporter", dungeonFloors: { intermediate: { min: 18, max: 20 }, advanced: { min: 14, max: 24 } },
    levels: [
      { name: "強シャーマン",       hp: 88, atk: 54, def: 38,  exp: 780  },
      { name: "大シャーマン",       hp: 105, atk: 70, def: 46, exp: 1980 },
    ],
  },
  { name: "合成獣",       hp: 48, atk: 24, def: 8,  exp: 90,  speed: 0.5, tile: 176, kind: "beast",    baseKind: "synthmonster",  monLevel: 1, minFloor: 8, maxFloor: 50, dungeonFloors: { intermediate: { min: 8, max: 10 }, advanced: { min: 8, max: 29 } },
    levels: [
      { name: "強合成獣",           hp: 92, atk: 64, def: 24,  exp: 340, dungeonFloors: { advanced: { min: 18, max: 20 } } },
      { name: "覇合成獣",           hp: 140, atk: 118, def: 36, exp: 1100, dungeonFloors: { advanced: { min: 27, max: 29 } } },
    ],
  },
  { name: "バリア蟹",     hp: 36, atk: 24, def: 24,  exp: 140,  speed: 1,   tile: 147, kind: "beast", baseKind: "barriermage",   monLevel: 1, minFloor: 22, maxFloor: 50, elemWeak: "thunder", barrier: 1, waterWalker: true, dungeonFloors: { intermediate: null, advanced: { min: 16, max: 27 } },
    levels: [
      { name: "どこにも居場所がカニ", hp: 58, atk: 46, def: 36,  exp: 380, barrier: 2 },
      { name: "なんでも無効蟹",     hp: 82, atk: 76, def: 48,  exp: 1000, barrier: 3 },
    ],
  },
  { name: "ウィンドメイジ", hp: 40, atk: 18, def: 12, exp: 130,  speed: 1,   tile: 157, kind: "undead",   baseKind: "windmage",     monLevel: 1, minFloor: 23, maxFloor: 50, float: true, subtype: "wanduser", wandEffect: "blowback_wand", dungeonFloors: { intermediate: null, advanced: { min: 17, max: 27 } },
    levels: [
      { name: "強ウィンドメイジ",   hp: 62, atk: 34, def: 24,  exp: 360 },
      { name: "風の覇者",           hp: 82, atk: 52, def: 34, exp: 950 },
    ],
  },
  { name: "引きダコ",     hp: 46, atk: 22, def: 8,  exp: 130,  speed: 1,   tile: 177, kind: "beast",    baseKind: "puller",        monLevel: 1, minFloor: 24, maxFloor: 50, elemWeak: "thunder", waterWalker: true, subtype: "puller", dungeonFloors: { intermediate: null, advanced: { min: 15, max: 25 } },
    levels: [
      { name: "ひっぱりダコ",       hp: 106, atk: 64, def: 26, exp: 440 },
      { name: "吸い込みダコ",       hp: 130, atk: 88, def: 30, exp: 1160 },
    ],
  },
  { name: "土下座鈴木右衛門", hp: 48, atk: 18, def: 26,  exp: 160,  speed: 1,   tile: 215, kind: "humanoid", baseKind: "hypnotist",    monLevel: 1, minFloor: 25, maxFloor: 50, float: true, flightOnly: true, subtype: "hypnotist", desc: "Lv1/2は隣接時、Lv3は視界内の一直線上から25%で催眠術をかけ、次のターンに実行可能な行動をランダムに1つ強制する。",
    dungeonFloors: { intermediate: { min: 18, max: 20 }, advanced: { min: 17, max: 27 } },
    levels: [
      { name: "飛翔土下座鈴木右衛門", hp: 76, atk: 48, def: 44, exp: 700, dungeonFloors: { advanced: { min: 28, max: 31 } } },
      { name: "焼き土下座鈴木右衛門", hp: 90, atk: 60, def: 52, exp: 1900, dungeonFloors: { advanced: { min: 32, max: 36 } } },
    ],
  },
  { name: "おお木霊",     hp: 105, atk: 60, def: 20,  exp: 240,  speed: 1,   tile: 13, kind: "beast",    baseKind: "troll",         monLevel: 1, minFloor: 25, maxFloor: 50, elemWeak: "fire", subtype: "trollcrit", desc: "通常攻撃時に25%で1.5倍ダメージの痛恨の一撃を放つ。", dungeonFloors: { intermediate: null, advanced: { min: 17, max: 27 } },
    levels: [
      { name: "怒れる巨木",         hp: 148, atk: 96, def: 26, exp: 650 },
      { name: "神木",               hp: 195, atk: 136, def: 30, exp: 1700 },
    ],
  },
  { name: "火ダルマ",     hp: 42, atk: 34, def: 3,  exp: 200, speed: 1,   tile: 61, kind: "beast",    baseKind: "firedemon",     monLevel: 1, minFloor: 25, maxFloor: 50, float: true, elemWeak: "ice", dungeonFloors: { intermediate: null, advanced: { min: 17, max: 27 } },
    levels: [
      { name: "獄炎ダルマ",         hp: 72, atk: 72, def: 9, exp: 550 },
      { name: "煉獄ダルマ",         hp: 105, atk: 120, def: 15, exp: 1450 },
    ],
  },
  { name: "ガーゴイル",   hp: 65, atk: 48, def: 28, exp: 280,  speed: 0.5, tile: 179, kind: "undead",   baseKind: "gargoyle",      monLevel: 1, minFloor: 26, maxFloor: 50, float: true, dungeonFloors: { intermediate: null, advanced: { min: 19, max: 29 } },
    levels: [
      { name: "黒曜ガーゴイル",     hp: 100, atk: 82, def: 40, exp: 800 },
      { name: "アダマントガーゴイル", hp: 135, atk: 122, def: 52, exp: 2100 },
    ],
  },
  { name: "ヴァンパイア", hp: 68, atk: 52, def: 34, exp: 260,  speed: 2,   tile: 15, kind: "undead",   baseKind: "vampire",       monLevel: 1, minFloor: 26, maxFloor: 50, maxAttacks: 2, float: true, dungeonFloors: { intermediate: null, advanced: { min: 19, max: 29 } },
    levels: [
      { name: "強ヴァンパイア",     hp: 103, atk: 84, def: 46, exp: 900 },
      { name: "ヴァンパイア卿",     hp: 125, atk: 113, def: 55, exp: 2280 },
    ],
  },
  { name: "ドラゴン",     hp: 105, atk: 62, def: 32, exp: 360, speed: 1,   tile: 14, kind: "dragon",   baseKind: "dragon",        monLevel: 1, minFloor: 27, maxFloor: 50, elemWeak: "ice", dungeonFloors: { intermediate: null, advanced: { min: 22, max: 30 } },
    levels: [
      { name: "レッドドラゴン",       hp: 145, atk: 102, def: 40, exp: 1000 },
      { name: "エンシェントドラゴン", hp: 190, atk: 155, def: 46, exp: 2600 },
    ],
  },
  { name: "ゴーレム",     hp: 95, atk: 66, def: 42, exp: 300, speed: 0.5, tile: 57, kind: "beast",    baseKind: "golem",         monLevel: 1, minFloor: 27, maxFloor: 50, elemWeak: "thunder", dungeonFloors: { intermediate: null, advanced: { min: 25, max: 30 } },
    levels: [
      { name: "ゴーレムLv2",        hp: 130, atk: 102, def: 50, exp: 850 },
      { name: "ゴーレムーガ",       hp: 165, atk: 150, def: 60, exp: 2300 },
    ],
  },
  { name: "デーモン",     hp: 78, atk: 42, def: 20, exp: 320, speed: 2,   tile: 58, kind: "undead",   baseKind: "daemon",        monLevel: 1, minFloor: 27, maxFloor: 50, maxAttacks: 3, float: true, dungeonFloors: { intermediate: null, advanced: { min: 25, max: 30 } },
    levels: [
      { name: "アークデーモン",       hp: 140, atk: 80, def: 38, exp: 1090 },
      { name: "グレーターデーモン",   hp: 188, atk: 109, def: 46, exp: 2910 },
    ],
  },
  /* ===== 新型モンスター4種 ===== */
  { name: "からめ鬼",    hp: 28, atk: 14, def: 5,  exp: 26,  speed: 1,   tile: 108, kind: "beast",    baseKind: "grabber",       monLevel: 1, minFloor: 5,  maxFloor: 15, subtype: "grabber", dungeonFloors: { beginner: { min: 7, max: 10 }, intermediate: { min: 6, max: 8 }, advanced: { min: 6, max: 13 } },
    levels: [
      { name: "がんじがらめ鬼",     hp: 48, atk: 24, def: 12, exp: 110,  dungeonFloors: { advanced: { min: 16, max: 19 } } },
      { name: "こんがらマッチョ",   hp: 66, atk: 44, def: 22, exp: 420, dungeonFloors: { advanced: { min: 20, max: 22 } } },
    ],
  },
  { name: "突進角獣",    hp: 38, atk: 22, def: 2,  exp: 55,  speed: 1,   tile: 168, kind: "beast",    baseKind: "charger",       monLevel: 1, minFloor: 10, maxFloor: 35, subtype: "charger", dungeonFloors: { beginner: null, intermediate: { min: 9, max: 11 }, advanced: { min: 8, max: 18 } },
    levels: [
      { name: "激突角獣",           hp: 78, atk: 64, def: 8, exp: 190,  dungeonFloors: { advanced: { min: 23, max: 25 } } },
      { name: "猪突角獣",           hp: 98, atk: 108, def: 14, exp: 620 },
    ],
  },
  { name: "ほっちもぺ",   hp: 38, atk: 18, def: 14, exp: 75, speed: 1,   tile: 169, kind: "beast",   baseKind: "reflector",     monLevel: 1, minFloor: 12, maxFloor: 45, subtype: "reflector", dungeonFloors: { intermediate: { min: 13, max: 15 }, advanced: { min: 9, max: 18 } },
    levels: [
      { name: "ほっちんもっぺ",     hp: 62, atk: 36, def: 26, exp: 240, dungeonFloors: { advanced: { min: 22, max: 26 } } },
      { name: "モチチモチ？",       hp: 86, atk: 58, def: 38, exp: 720 },
    ],
  },
  { name: "かわしモグラ", hp: 30, atk: 20, def: 6, exp: 90, speed: 1, tile: 181, kind: "beast", baseKind: "dodgemole", monLevel: 1, minFloor: 16, maxFloor: 27, subtype: "dodgemole", dungeonFloors: { intermediate: null, advanced: { min: 16, max: 27 } },
    desc: "通常の投擲物・矢・杖の光弾・魔法・巻物の効果・矢罠・水鉄砲を潜ってかわす。直線型のLv1ブレスもかわすが、Lv2以降の追尾型ブレスは当たる。爆風は当たる。",
    levels: [
      { name: "ひょいひょいモグラ", hp: 58, atk: 46, def: 20, exp: 260, minFloor: 30, maxFloor: 38, dungeonFloors: { advanced: { min: 30, max: 30 } } },
      { name: "ディグダグダグダ", hp: 74, atk: 74, def: 27, exp: 780, minFloor: 41, maxFloor: 50, dungeonFloors: { advanced: null } },
    ],
  },
  { name: "ハンマーオーガ", hp: 60, atk: 32, def: 10,  exp: 130,  speed: 1,   tile: 116, kind: "humanoid", baseKind: "knocker",      monLevel: 1, minFloor: 15, maxFloor: 50, subtype: "knocker", dungeonFloors: { intermediate: { min: 17, max: 19 }, advanced: { min: 12, max: 23 } },
    levels: [
      { name: "ボンバーオーガ",     hp: 105, atk: 68, def: 20, exp: 380, dungeonFloors: { advanced: { min: 26, max: 28 } } },
      { name: "オーガキング",       hp: 160, atk: 118, def: 26, exp: 1050 },
    ],
  },
  { name: "ミラーマン",   hp: 62, atk: 44, def: 38,  exp: 200,  speed: 1,   tile: 166, kind: "humanoid", baseKind: "magicreflector", monLevel: 1, minFloor: 13, maxFloor: 50, subtype: "magicreflect", dungeonFloors: { intermediate: { min: 18, max: 20 }, advanced: { min: 12, max: 22 } },
    levels: [
      { name: "全反射マン",         hp: 76, atk: 68, def: 45, exp: 520 },
      { name: "ペルセウスマン",     hp: 88, atk: 92, def: 52, exp: 1350 },
    ],
  },
  { name: "薬師",         hp: 24, atk: 12, def: 4,  exp: 30,  speed: 1,   tile: 163, kind: "humanoid", baseKind: "potionthrower", monLevel: 1, minFloor: 6,  maxFloor: 50, subtype: "potionthrow", desc: "薬瓶を8〜12本持ち、投げるたびに1本消費する。残薬があると撃破時5%でランダムな薬を1個落とす。", dungeonFloors: { beginner: { min: 6, max: 9 }, intermediate: { min: 6, max: 8 }, advanced: { min: 8, max: 18 } },
    levels: [
      { name: "ポーションメーカー", hp: 45, atk: 18, def: 10,  exp: 130  },
      { name: "ポーションマスター", hp: 54, atk: 32, def: 18, exp: 480 },
    ],
  },
  { name: "ロキソ忍",       hp: 44, atk: 16, def: 12,  exp: 55,  speed: 1,   tile: 230, kind: "humanoid", baseKind: "potionhealer", monLevel: 1, minFloor: 8, maxFloor: 50, subtype: "potionhealer", desc: "HPの減った味方へ回復薬を投げる。8〜12本を持ち、投げるたびに1本消費する。残薬があると撃破時5%でランダムな薬を1個落とす。Lv2は大回復薬、Lv3は超回復薬。", dungeonFloors: { beginner: { min: 8, max: 10 }, intermediate: { min: 8, max: 10 } },
    levels: [
      { name: "セロト忍", hp: 66, atk: 36, def: 28,  exp: 220, dungeonFloors: { intermediate: { min: 17, max: 20 }, advanced: { min: 22, max: 24 } } },
      { name: "アルギ忍", hp: 78, atk: 48, def: 35,  exp: 800, dungeonFloors: { intermediate: { min: 28, max: 30 } } },
    ],
  },
  { name: "バーサーカー", hp: 55, atk: 38, def: 1,  exp: 130,  speed: 1,   tile: 180, kind: "humanoid", baseKind: "berserker",     monLevel: 1, minFloor: 12, maxFloor: 45, subtype: "berserker", dungeonFloors: { intermediate: null, advanced: { min: 11, max: 21 } },
    levels: [
      { name: "バーサーカー2",      hp: 120, atk: 98, def: 6, exp: 420, dungeonFloors: { advanced: { min: 26, max: 27 } } },
      { name: "バーサーカー99",     hp: 145, atk: 155, def: 10, exp: 1100, dungeonFloors: { advanced: { min: 28, max: 29 } } },
    ],
  },
  { name: "ルカチュウ", hp: 40, atk: 32, def: 6,  exp: 140,  speed: 1,   tile: 160, kind: "humanoid", baseKind: "killplaster",   monLevel: 1, minFloor: 12, maxFloor: 45, subtype: "defhalf", magicImmune: true, dungeonFloors: { intermediate: null, advanced: { min: 11, max: 21 } },
    levels: [
      { name: "ナンチュウ",       hp: 72, atk: 68, def: 16,  exp: 420,  dungeonFloors: { advanced: { min: 25, max: 27 } } },
      { name: "ラプラス",         hp: 100, atk: 124, def: 22, exp: 1150 },
    ],
  },
  { name: "ガーディアン",  hp: 60,  atk: 18, def: 14, exp: 120,  speed: 1,   tile: 155, kind: "humanoid", baseKind: "guardian",      monLevel: 1, minFloor: 10, maxFloor: 10, subtype: "guardian", dungeons: ["beginner"] },
  { name: "氷竜",         hp: 92, atk: 56, def: 36, exp: 350, speed: 1,   tile: 162, kind: "dragon",   baseKind: "icedragon",     monLevel: 1, minFloor: 18, maxFloor: 50, elemWeak: "thunder", dungeonFloors: { intermediate: null, advanced: { min: 21, max: 30 } },
    levels: [
      { name: "ブルードラゴン",             hp: 128, atk: 88, def: 44, exp: 950 },
      { name: "ブルードラゴン 天界の七竜", hp: 162, atk: 130, def: 52, exp: 2500 },
    ],
  },
  { name: "わてり",       hp: 30, atk: 15, def: 6,  exp: 35,  speed: 1,   tile: 93, kind: "beast",    baseKind: "wateri",        monLevel: 1, minFloor: 6,  maxFloor: 20, elemWeak: "thunder", waterOnly: true, subtype: "watergunner", dungeonFloors: { beginner: null, intermediate: { min: 15, max: 17 }, advanced: { min: 12, max: 22 } },
    levels: [
      { name: "わてに",             hp: 52, atk: 28, def: 14, exp: 130  },
      { name: "わてさん",           hp: 76, atk: 46, def: 22, exp: 500 },
    ],
  },
  { name: "まずい魚",     hp: 24, atk: 14, def: 3,  exp: 28, speed: 1,   tile: 223, kind: "beast",    baseKind: "badFish",       monLevel: 1, minFloor: 2, maxFloor: 15, waterOnly: true, floodedFallback: true, dungeonFloors: { beginner: null, intermediate: { min: 2, max: 5 }, advanced: { min: 2, max: 5 }, legend: { min: 2, max: 5 } },
    levels: [
      { name: "古い魚",       hp: 44, atk: 26, def: 8, exp: 100, dungeonFloors: { intermediate: { min: 6, max: 10 }, advanced: { min: 6, max: 10 }, legend: { min: 6, max: 10 } } },
      { name: "かせきうお",       hp: 68, atk: 42, def: 14, exp: 420, dungeonFloors: { intermediate: { min: 11, max: 15 }, advanced: { min: 11, max: 15 }, legend: { min: 11, max: 15 } } },
    ],
  },
  { name: "水中花",       hp: 30, atk: 14, def: 5,  exp: 90, speed: 1,   tile: 217, kind: "beast",    baseKind: "waterFlower",   monLevel: 1, minFloor: 15, maxFloor: 35, elemWeak: "thunder", waterOnly: true, stationary: true, subtype: "waterFlower", desc: "水中にのみ出現し、移動しない。同じ部屋にいると誘導弾を射ってくる。", dungeonFloors: { beginner: null, intermediate: null, advanced: { min: 13, max: 24 } },
    levels: [
      { name: "水中サボテン", hp: 48, atk: 24, def: 12,  exp: 260  },
      { name: "水中巾着",   hp: 68, atk: 38, def: 20, exp: 750 },
    ],
  },
  { name: "お化け柳", hp: 140, atk: 54, def: 26, exp: 450, speed: 1, tile: 225, kind: "beast", baseKind: "hauntedWillow", monLevel: 1, minFloor: 20, maxFloor: 50, stationary: true, forcedMoveImmune: true, bodySize: 2, elemWeak: "fire", subtype: "hauntedWillow", desc: "2×2マスを占め、その場から動かない。強制移動を受けず、同じ部屋に烈風を吹かせ、隣接者へ枝払いを行う。", dungeonFloors: { beginner: null, intermediate: { min: 18, max: 20 }, advanced: { min: 18, max: 29 } },
    levels: [
      { name: "大お化け柳", hp: 190, atk: 88, def: 34, exp: 1200, dungeonFloors: { intermediate: null, advanced: { min: 25, max: 29 } } },
      { name: "怨霊の古柳", hp: 245, atk: 130, def: 38, exp: 3000, dungeonFloors: { intermediate: null, advanced: null, legend: { min: 44, max: 50 } } },
    ],
  },
  { name: "眠れる獅子", hp: 135, atk: 76, def: 30, exp: 650, speed: 1, tile: 231, kind: "beast", baseKind: "sleepingLion", monLevel: 1, minFloor: 18, maxFloor: 50, bodySize: 2, subtype: "sleepingLion", meteorDamage: 80, meteorImmune: true, meteorInterval: 4, desc: "2×2マスの獅子。出現時は必ず眠っており、視界に入ったり隣接しただけでは起きない。攻撃や魔法など何かを受けると目覚める。目覚めると25%でキングベヒんもスと同じメテオを詠唱する。", dungeonFloors: { beginner: null, intermediate: null, advanced: { min: 21, max: 24 }, legend: { min: 26, max: 50 } },
    levels: [
      { name: "眠れる大獅子", hp: 180, atk: 120, def: 38, exp: 1800, dungeonFloors: { intermediate: null, advanced: { min: 25, max: 30 } } },
      { name: "眠れる赤獅子", hp: 230, atk: 180, def: 44, exp: 4200, dungeonFloors: { intermediate: null, advanced: null, legend: { min: 44, max: 50 } } },
    ],
  },
  { name: "巨大ウナギ",   hp: 54, atk: 28, def: 10,  exp: 160,  speed: 1,   tile: 221, kind: "beast",    baseKind: "giantEel",     monLevel: 1, minFloor: 24, maxFloor: 50, elemWeak: "thunder", waterOnly: true, subtype: "giantEel", desc: "水中にのみ出現する。隣接するとプレイヤーを拘束し、拘束中は水中呼吸の指輪がなければ毎ターン溺水ダメージを受ける。", dungeonFloors: { beginner: null, intermediate: { min: 18, max: 20 }, advanced: { min: 17, max: 28 } },
    levels: [
      { name: "大王ウナギ",       hp: 92, atk: 68, def: 22, exp: 440, dungeonFloors: { advanced: { min: 29, max: 36 } } },
      { name: "深海大王ウナギ",   hp: 136, atk: 115, def: 28, exp: 1200, dungeonFloors: { advanced: { min: 37, max: 50 } } },
    ],
  },
  { name: "うみのあくま", hp: 54, atk: 28, def: 12,  exp: 200, speed: 1,   tile: 222, kind: "beast",    baseKind: "seaDevil",   monLevel: 1, minFloor: 29, maxFloor: 50, elemWeak: "thunder", maxAttacks: 3, waterOnly: true, subtype: "seaDevil", desc: "水中にのみ出現・移動し、隣接時は1回の行動で3回攻撃する。", dungeonFloors: { beginner: null, intermediate: { min: 18, max: 20 }, advanced: { min: 25, max: 34 } },
    levels: [
      { name: "ゲルショッカー", hp: 98, atk: 60, def: 28, exp: 540, dungeonFloors: { advanced: { min: 35, max: 42 } } },
      { name: "アンキケン",     hp: 132, atk: 88, def: 34, exp: 1400, dungeonFloors: { advanced: { min: 43, max: 50 } } },
    ],
  },
  /* ===== 視界操作モンスター ===== */
  { name: "スターライト", hp: 42, atk: 18, def: 12,  exp: 130,  speed: 1,   tile: 165, kind: "beast",   baseKind: "starlight",     monLevel: 1, minFloor: 15, maxFloor: 50, float: true, flightOnly: true, dungeonFloors: { intermediate: null, advanced: { min: 16, max: 27 } },
    desc: "同じ部屋にいるだけで周囲を明るく照らし続ける光の精霊。",
    levels: [
      { name: "スターライトⅡ",     hp: 68, atk: 32, def: 22, exp: 360 },
      { name: "スターライトⅢ",     hp: 92, atk: 48, def: 32, exp: 950 },
    ],
  },
  { name: "ダークネス",   hp: 72, atk: 58, def: 32, exp: 220,  speed: 1,   tile: 152, kind: "beast",   baseKind: "darkness",      monLevel: 1, minFloor: 20, maxFloor: 50, float: true, flightOnly: true, dungeonFloors: { intermediate: null, advanced: { min: 21, max: 30 } },
    desc: "同じ部屋にいると周囲の光を喰らい、プレイヤーの視界を1マスに狭める闇の精霊。",
    levels: [
      { name: "ダークネスⅡ",       hp: 90, atk: 90, def: 38, exp: 560 },
      { name: "ダークネスⅢ",       hp: 105, atk: 128, def: 42, exp: 1450 },
    ],
  },
  /* ===== タトゥーバード：回避+フェザーガード+痛恨の一撃 ===== */
  { name: "タトゥーバード", hp: 26, atk: 16, def: 4,  exp: 55,  speed: 1,   tile: 112, kind: "beast",   baseKind: "tattoobird",    monLevel: 1, minFloor: 10, maxFloor: 30, float: true, subtype: "tattoobird", dungeonFloors: { beginner: null, intermediate: { min: 9, max: 11 }, advanced: { min: 8, max: 16 } },
    desc: "浮遊する鳥。近接攻撃を50%の確率でひらりとかわし、当たっても50%でフェザーガードが発動しダメージを半減。自身の攻撃は25%で痛恨の一撃。",
    levels: [
      { name: "スカーバード",   hp: 48, atk: 34, def: 12,  exp: 180,  dungeonFloors: { intermediate: { min: 13, max: 14 }, advanced: { min: 14, max: 22 } } },
      { name: "クレストバード", hp: 60, atk: 62, def: 20, exp: 580, speed: 2,  dungeonFloors: { advanced: { min: 22, max: 28 } } },
    ],
  },
  /* ===== ラクガキ魔：同部屋で自分の足元に魔方陣を描く ===== */
  { name: "ラクガキ魔",   hp: 24, atk: 12, def: 4,  exp: 40,  speed: 1,   tile: 111, kind: "humanoid", baseKind: "rakugakima",    monLevel: 1, minFloor: 6,  maxFloor: 30, subtype: "pentaclePainter", dungeonFloors: { beginner: { min: 6, max: 9 }, intermediate: { min: 7, max: 10 }, advanced: { min: 8, max: 15 } },
    desc: "同じ部屋にいると自分の足元に魔方陣を描いてくる。レベルが上がるほど凶悪な魔方陣に。",
    levels: [
      { name: "ラクガキ妖精",       hp: 44, atk: 20, def: 12,  exp: 160,  dungeonFloors: { intermediate: { min: 11, max: 12 }, advanced: { min: 15, max: 22 } } },
      { name: "ラクガキバンシー",   hp: 76, atk: 44, def: 35, exp: 680, dungeonFloors: { advanced: { min: 22, max: 28 } } },
    ],
  },
  /* ===== ものまね師：隣接キャラの特技を模倣 ===== */
  { name: "ものまね師",   hp: 58, atk: 44, def: 26,  exp: 180,  speed: 1,   tile: 248, kind: "humanoid", baseKind: "mimic",         monLevel: 1, minFloor: 12, maxFloor: 50, subtype: "mimic", dungeonFloors: { beginner: null, intermediate: { min: 16, max: 18 }, advanced: { min: 12, max: 24 } },
    desc: "隣の敵の特技をまねてくる。隣接しているとき高確率で特技を使う。",
    levels: [
      { name: "ものまね名優",     hp: 70, atk: 62, def: 31,  exp: 480, dungeonFloors: { intermediate: { min: 19, max: 20 }, advanced: { min: 16, max: 26 } } },
      { name: "ものまね帝王",     hp: 84, atk: 84, def: 36, exp: 1250, dungeonFloors: { advanced: { min: 22, max: 30 } } },
    ],
  },
  { name: "スネークマン", hp: 62, atk: 36, def: 24, exp: 130, speed: 1, tile: 204, kind: "dragon", baseKind: "lizardman", monLevel: 1, minFloor: 13, maxFloor: 17, waterWalker: true, subtype: "armorbreath", dungeonFloors: { beginner: null, intermediate: { min: 16, max: 18 }, advanced: { min: 13, max: 17 } },
    desc: "水上・水中を移動する。プレイヤーを視界に捉えると25%でロックアーマーを使い、自分か隣接する敵の防御力をレベルに応じて5／7／10上げる。放置すると重ね掛けでどんどん硬くなる。強化解除の巻物や封印で解除される。",
    levels: [
      { name: "リザードマン", hp: 88, atk: 66, def: 34, exp: 360, minFloor: 20, maxFloor: 24, dungeonFloors: { intermediate: null, advanced: { min: 20, max: 24 } } },
      { name: "とかげせんし", hp: 115, atk: 106, def: 45, exp: 1000, minFloor: 27, maxFloor: 30, dungeonFloors: { advanced: { min: 27, max: 30 } } },
    ],
  },
  { name: "竜騎士", hp: 60, atk: 42, def: 18, exp: 150, speed: 1, tile: 205, kind: "dragon", baseKind: "dragonknight", monLevel: 1, minFloor: 13, maxFloor: 17, float: true, subtype: "diamondweapon", dungeonFloors: { beginner: null, intermediate: { min: 17, max: 19 }, advanced: { min: 13, max: 17 } },
    desc: "浮遊する竜騎士。プレイヤーを視界に捉えると25%でダイヤモンドウエポンを使い、自分か隣接する敵の攻撃力をレベルに応じて5／7／10上げる。放置すると重ね掛けでどんどん強くなる。強化解除の巻物や封印で解除される。",
    levels: [
      { name: "竜騎士04", hp: 86, atk: 76, def: 26, exp: 420, minFloor: 20, maxFloor: 24, dungeonFloors: { intermediate: null, advanced: { min: 20, max: 24 } } },
      { name: "Mikan", hp: 108, atk: 132, def: 34, exp: 1150, minFloor: 27, maxFloor: 30, dungeonFloors: { advanced: { min: 27, max: 30 } } },
    ],
  },
  { name: "ドクキノコ",   hp: 29, atk: 9, def: 2,  exp: 18,  speed: 1,   tile: 238, kind: "beast", baseKind: "mushroom",       monLevel: 1, minFloor: 6, maxFloor: 50, elemWeak: "fire", subtype: "sporeCounter",
    desc: "植物・菌類の魔物。直接攻撃や矢・石などの物理攻撃を受けると、周囲1マスに無差別に毒胞子を撒き散らす。炎が弱点。",
    dungeonFloors: { beginner: { min: 6, max: 8 }, intermediate: { min: 4, max: 7 }, advanced: { min: 6, max: 8 } },
    levels: [
      { name: "ネムリキノコ", hp: 56, atk: 18, def: 8,  exp: 80,  tile: 239, dungeonFloors: { intermediate: { min: 14, max: 17 }, advanced: { min: 14, max: 16 } } },
      { name: "マダラキノコ", hp: 98, atk: 42, def: 24, exp: 420, tile: 240, dungeonFloors: { advanced: { min: 24, max: 27 } } },
    ],
  },
  { name: "マッチョドラゴン", hp: 120, atk: 68, def: 18,  exp: 320,  speed: 1,   tile: 241, kind: "dragon",   baseKind: "machodragon",   monLevel: 1, minFloor: 15, maxFloor: 50, elemWeak: "ice", desc: "鍛え抜かれた肉体で戦う筋肉派ドラゴン。特技なし。氷弱点。", dungeonFloors: { beginner: null, intermediate: { min: 15, max: 17 }, advanced: { min: 17, max: 19 } },
    levels: [
      { name: "筋肉竜",       hp: 168, atk: 110, def: 24, exp: 900, tile: 242, dungeonFloors: { advanced: { min: 26, max: 28 } } },
      { name: "筋骨隆々竜",   hp: 225, atk: 172, def: 30, exp: 2400, tile: 243 },
    ],
  },
  { name: "マナイーター", hp: 34, atk: 15, def: 8,  exp: 55,  speed: 1,   tile: 244, kind: "undead",   baseKind: "manaEater",   subtype: "manaEater", monLevel: 1, minFloor: 7, maxFloor: 50, elemWeak: "fire", desc: "プレイヤーのMPを吸い取って回復する不死者。炎弱点。", dungeonFloors: { beginner: null, intermediate: { min: 7, max: 9 }, advanced: { min: 8, max: 10 } },
    levels: [
      { name: "マナドレイナー", hp: 70, atk: 52, def: 26, exp: 320,  tile: 245, dungeonFloors: { advanced: { min: 18, max: 20 } } },
      { name: "マナヴォイド",   hp: 107, atk: 90, def: 46, exp: 1090, tile: 246 },
    ],
  },
];

/* ===== モンスターレベルアップテーブル (MONS の levels から自動生成) ===== */
/* MON_LEVELS[baseKind][0] = Lv2テンプレ, [1] = Lv3テンプレ (名前・HP・ATK・DEF・EXPのみ変更) */
/* ※ 直接編集せず、MONS 側の levels を修正すること */
export const MON_LEVELS = Object.fromEntries(
  MONS.filter(m => m.levels?.length).map(m => [m.baseKind, m.levels]));

function levelTemplateSpeed(mon, template, level) {
  /* 一部の形態変化は、レベル表に書かれていない固有の速度変化を持つ。 */
  if (mon.baseKind === "gelcube" && level === 3) return 1;
  const baseTemplate = MONS.find(m => m.baseKind === mon.baseKind && m.monLevel === 1);
  return template?.speed ?? baseTemplate?.speed ?? mon.speed ?? 1;
}

function syncMonsterProjectileAmmoForLevel(mon) {
  if (!MONSTER_PROJECTILE_SUBTYPES.has(mon?.subtype) || !mon.projectileAmmo) return;
  const remaining = Math.max(0, Number(mon.projectileAmmo.count) || 0);
  const refreshed = createMonsterProjectileAmmo(mon);
  if (refreshed) {
    refreshed.count = remaining;
    mon.projectileAmmo = refreshed;
  }
}

/** モンスターのレベルを1上げ、次形態に変化させる。変化した場合 true を返す */
export function monLevelUp(mon, dg, ml) {
  if (!mon.baseKind) return false;
  const levels = MON_LEVELS[mon.baseKind];
  const nextLevel = (mon.monLevel || 1) + 1;
  const template = levels ? levels[nextLevel - 2] : null; // Lv2→index0, Lv3→index1
  if (!template) {
    /* 最強形態（ボス or Lv3）: 攻撃力・経験値を1.2倍ずつ強化（上限10倍） */
    const _curBoost = mon.overBoost || 1;
    const _newBoost = Math.min(10, _curBoost * 1.2);
    if (_curBoost >= 10) {
      ml.push(`${mon.name}はもう限界まで強化されている！`);
      return false;
    }
    const _baseAtk = mon._baseAtk ?? mon.atk;
    const _baseExp = mon._baseExp ?? mon.exp;
    if (!mon._baseAtk) { mon._baseAtk = mon.atk; mon._baseExp = mon.exp; }
    mon.atk = Math.round(_baseAtk * _newBoost);
    mon.exp = Math.round(_baseExp * _newBoost);
    mon.overBoost = _newBoost;
    ml.push(`${mon.name}がさらに強化された！（強化×${_newBoost.toFixed(2)}）`);
    return true;
  }
  const hpRatio = mon.maxHp > 0 ? mon.hp / mon.maxHp : 1;
  const oldName = mon.name;
  const armorBreathBonus = mon.armorBreathBuffAmount ?? (mon.armorBreathBuffs || 0) * ARMOR_BREATH_DEF_BONUS;
  const diamondWeaponBonus = mon.diamondWeaponBuffAmount ?? (mon.diamondWeaponBuffs || 0) * DIAMOND_WEAPON_ATK_BONUS;
  delete mon.overBoost;
  delete mon._baseAtk;
  delete mon._baseExp;
  mon.name   = template.name;
  mon.atk    = template.atk + diamondWeaponBonus;
  mon.def    = template.def + armorBreathBonus;
  mon.exp    = template.exp;
  mon.maxHp  = template.hp;
  mon._suppressHpDamageHook = true;
  try {
    mon.hp   = Math.max(1, Math.round(template.hp * hpRatio));
  } finally {
    delete mon._suppressHpDamageHook;
  }
  mon.monLevel = nextLevel;
  mon.speed = levelTemplateSpeed(mon, template, nextLevel);
  mon.baseSpeed = mon.speed;
  if (template.tile !== undefined) mon.tile = template.tile;
  if (template.barrier !== undefined) mon.barrier = template.barrier;
  syncMonsterProjectileAmmoForLevel(mon);
  if (mon.baseKind === "gelcube" && nextLevel === 3) {
    ml.push(`${oldName}がレベルアップして${mon.name}になった！動きが等速になった！`);
  } else if (mon.baseKind === "tattoobird" && nextLevel === 3) {
    ml.push(`${oldName}がレベルアップして${mon.name}になった！速度が2倍になった！`);
  } else {
    ml.push(`${oldName}がレベルアップして${mon.name}になった！`);
  }
  return true;
}

/** モンスターのレベルを1下げ、前形態に変化させる。変化した場合 true を返す */
export function monLevelDown(mon, dg, ml) {
  const currentLevel = mon.monLevel || 1;
  if (!mon.baseKind || currentLevel <= 1) {
    ml.push(`${mon.name}はすでに最弱形態だ！`);
    return false;
  }
  const prevLevel = currentLevel - 1;
  let template;
  if (prevLevel === 1) {
    template = MONS.find(m => m.baseKind === mon.baseKind && m.monLevel === 1);
  } else {
    template = MON_LEVELS[mon.baseKind]?.[prevLevel - 2]; // level2=index0, level3=index1
  }
  if (!template) return false;
  const hpRatio = mon.maxHp > 0 ? mon.hp / mon.maxHp : 1;
  const oldName = mon.name;
  const armorBreathBonus = mon.armorBreathBuffAmount ?? (mon.armorBreathBuffs || 0) * ARMOR_BREATH_DEF_BONUS;
  const diamondWeaponBonus = mon.diamondWeaponBuffAmount ?? (mon.diamondWeaponBuffs || 0) * DIAMOND_WEAPON_ATK_BONUS;
  delete mon.overBoost;
  delete mon._baseAtk;
  delete mon._baseExp;
  mon.name   = template.name;
  mon.atk    = template.atk + diamondWeaponBonus;
  mon.def    = template.def + armorBreathBonus;
  mon.exp    = template.exp;
  mon.maxHp  = template.hp;
  mon._suppressHpDamageHook = true;
  try {
    mon.hp   = Math.max(1, Math.round(template.hp * hpRatio));
  } finally {
    delete mon._suppressHpDamageHook;
  }
  mon.monLevel = prevLevel;
  mon.speed = levelTemplateSpeed(mon, template, prevLevel);
  mon.baseSpeed = mon.speed;
  if (template.tile !== undefined) mon.tile = template.tile;
  if (template.barrier !== undefined) mon.barrier = template.barrier;
  else delete mon.barrier;
  syncMonsterProjectileAmmoForLevel(mon);
  ml.push(`${oldName}がレベルダウンして${mon.name}になった！`);
  return true;
}

/* ===== ボステンプレート（5階ごとに1体登場） ===== */
export const BOSSES = [
  /* 第1ボス B5F (depth=4) */
  { name: "好まざる猫「フリージア」", hp: 150,   atk: 24,  def: 16,  exp: 500,
    speed: 1,   tile: 137, kind: "beast",    baseKind: "boss_blaze",
    isBoss: true, bossTier: 1,  monLevel: 1, maxAttacks: 2 },
  /* 第2ボス B10F (depth=9) */
  { name: "シオン・ザ・ダークブレット", hp: 300,   atk: 35,  def: 23,  exp: 1200,
    speed: 1,   tile: 138, kind: "humanoid", baseKind: "boss_darkbullet",
    isBoss: true, bossTier: 2,  monLevel: 1, maxAttacks: 1, deathLines: SION_DEATH_LINES },
  /* 第3ボス B15F (depth=14) */
  { name: "深淵の番人", hp: 600,   atk: 56,  def: 24,  exp: 2500,
    speed: 1,   tile: 139, kind: "beast",    baseKind: "boss_guardian",
    isBoss: true, bossTier: 3,  monLevel: 1, maxAttacks: 3 },
  /* 第4ボス B20F (depth=19) */
  { name: "魔神王",     hp: 900,   atk: 73,  def: 25,  exp: 5000,
    speed: 2,   tile: 140, kind: "beast",    baseKind: "boss_demonking",
    isBoss: true, bossTier: 4,  monLevel: 1, maxAttacks: 3, float: true },
  /* 第5ボス B25F (depth=24)
   * 【鎧砕き蓄積型】遅いが攻撃を受けるたびに防御が半減し続ける。後半は1発が致命的になる。
   * 攻略：なるべく攻撃を受けず、防御アイテムを使いながら早期撃破 */
  { name: "魔将軍",     hp: 800,   atk: 96,  def: 26,  exp: 9000,
    speed: 1,   tile: 95, kind: "humanoid", baseKind: "boss_warlord",
    isBoss: true, bossTier: 5,  monLevel: 1, maxAttacks: 2 },
  /* 第6ボス B30F (depth=29)
   * 【物量召喚型】3ターンに2体召喚し続けて数で圧倒。HP吸収で長期戦も不利。
   * 攻略：通路など狭い場所で召喚を制限し本体に集中攻撃 */
  { name: "骸骨王",     hp: 1000,  atk: 108, def: 27,  exp: 15000,
    speed: 2,   tile: 96, kind: "undead",   baseKind: "boss_skullking",
    isBoss: true, bossTier: 6,  monLevel: 1, maxAttacks: 1, float: true },
  /* 第7ボス B35F (depth=34)
   * 【油炎コンボ型】倍速で動きながら油まみれブレスを吐く。油状態で攻撃を受けると炎ダメージ2倍。
   * 攻略：油を素早く解消するか炎耐性で対抗。ブレスターンか攻撃ターンかを読む */
  { name: "炎帝竜",     hp: 1200,  atk: 122, def: 27,  exp: 25000,
    speed: 2,   tile: 97, kind: "dragon",   baseKind: "boss_flamedragon",
    isBoss: true, bossTier: 7,  monLevel: 1, maxAttacks: 3 },
  /* 第8ボス B40F (depth=39)
   * 【消耗戦型】速度は遅いが毎ターン回復し、5ターンに1度ランダム状態異常を付与し続ける。
   * 攻略：封印されてもごり押せる火力を確保。回復量を超える火力を出し切る */
  { name: "虚無の僧侶", hp: 1500,  atk: 138, def: 29,  exp: 40000,
    speed: 1,   tile: 98, kind: "undead",   baseKind: "boss_voidmonk",
    isBoss: true, bossTier: 8,  monLevel: 1, maxAttacks: 2, float: true },
  /* 第9ボス B45F (depth=44)
   * 【激昂型】通常は倍速・攻撃2回だがHP50%以下で激昂してspeed3になり手がつけられない。
   * 攻略：激昂前に一気に仕留める。激昂後は即死火力か即逃げしか選択肢がない */
  { name: "煉獄公",     hp: 1900,  atk: 163, def: 29,  exp: 65000,
    speed: 2,   tile: 99, kind: "beast",    baseKind: "boss_infernoking",
    isBoss: true, bossTier: 9,  monLevel: 1, maxAttacks: 2, float: true },
  /* 第10ボス B50F (depth=49) ― 最終ボス
   * 【全部乗せ型】倍速+毎ターン回復+4T召喚+金縛り+防御半減が全部来る。全ての脅威の集大成。
   * 攻略：ダンジョン全体で収集したリソースを惜しまず使い切る */
  { name: "深淵神",     hp: 2400,  atk: 183, def: 30,  exp: 100000,
    speed: 2,   tile: 100, kind: "beast",   baseKind: "boss_abyssgod",
    isBoss: true, bossTier: 10, monLevel: 1, maxAttacks: 3, float: true },
];

/* 超上級B30F専用の群体ボス。個体ごとの報酬は抑止し、6体と骨の処理後に一括報酬を出す。 */
export const PYROBOLOS_BOSS = {
  name: "ピュロボロス", hp: 400, atk: 60, def: 24, exp: 1200,
  speed: 1, tile: 261, kind: "beast", baseKind: "boss_pyrobolos",
  isBoss: true, bossTier: 6, monLevel: 1, maxAttacks: 1, float: true, elemWeak: "ice",
  explosionImmune: true,
  desc: "超上級B30Fに6体で現れる浮遊・氷弱点の爆発無効ボス。隣接時20%で自爆し、遠距離の直線上では25%で入場後ターン数の半分を切り捨てた固定ダメージを与える。倒されると必ず骨を残し、同じ群れのピュロボロスが隣接すると魔法扱いで蘇生する。魔封じの魔方陣では蘇生できず、呪われた復活の魔方陣では骨が消えて蘇生に失敗する。全6体を倒し、残った骨もすべて壊すとボス報酬が出る。",
};

/* 上級20階専用ボス。通常ボス一覧を置換しないため、ほかのダンジョンの魔神王は維持する。 */
export const KING_BEHINMOS = {
  name: "キングベヒんもス", hp: 950, atk: 74, def: 25, exp: 5500,
  speed: 1, tile: 224, kind: "beast", baseKind: "boss_kingbehinmos",
  isBoss: true, bossTier: 4, monLevel: 1, maxAttacks: 1, bodySize: 3,
  meteorDamage: 148, meteorImmune: true, meteorInterval: 4,
  desc: "3×3マスの巨体。状態異常を受けると、同じ状態異常に10ターン耐性を得る。視認できるプレイヤーが体から8マス以内にいて詠唱制限がなければ、50%でメテオを詠唱する。HPが半分以上なら赤い予兆の3×3マスへ2ターン後、半分未満なら1ターン後に防御力で軽減される隕石（使用者の攻撃力の2倍）を落とす。隣接時は25%で本体の外側1マスの輪に半威力のダストストームを放ち、暗闇にする。",
};

/* 上級5階専用ボス。通常ボス一覧を置換しないため、他のダンジョンのフリージアは維持する。 */
export const BATTERING_RAM = {
  name: "バタリングラム", hp: 360, atk: 36, def: 20, exp: 1000,
  speed: 1, tile: 250, kind: "beast", baseKind: "boss_batteringram",
  isBoss: true, bossTier: 1, monLevel: 1, maxAttacks: 1, bodySize: 2,
  elemWeak: "fire",
  desc: "2×2マスの巨大な羊のボス。炎弱点。隣接時に25%でラムチャージ（通常ダメージ+吹き飛ばし）、25%でペトロブレス（前方2マスに攻撃予約し、次ターンに敵味方無差別に4ターン石化させるブレス）を放つ。",
};

export const CHIRANIKUTSUNNOKU = {
  name: "ちらにくつんのく", hp: 720, atk: 58, def: 24, exp: 3000,
  speed: 1, tile: 251, kind: "insect", baseKind: "boss_chiranikuttsunnoku",
  isBoss: true, bossTier: 3, monLevel: 1, maxAttacks: 1, bodySize: 2,
  elemWeak: "thunder",
  desc: "2×2マスの巨大なサソリのボス。雷弱点。隣接時に10%でデスシザース（2倍打撃）、10%でアースブレイカー（周囲1マス無差別攻撃+転倒、浮遊無効）、直線遠距離で50%でベノムスティング（猛毒針投擲、命中82%）、視界内にプレイヤーがいる時10%でシャープストライク（10ターン攻撃力1.5倍）を繰り出す。",
};

export const TAISAIJIN = {
  name: "タイサイジン", hp: 520, atk: 30, def: 26, exp: 2000,
  speed: 1, tile: 252, kind: "beast", baseKind: "boss_taisaijin",
  isBoss: true, bossTier: 2, monLevel: 1, maxAttacks: 2,
  elemWeak: "fire",
  desc: "縦長の体躯にたくさんの目がついたスライム系のボス。通常攻撃が2回攻撃。炎弱点。遠距離直線上に25%で催眠術、視界内にプレイヤーがいる時10%でブレイズスパイク（炎まとい状態）、10%でリフレシュ（20ターンの間毎ターン5HP回復）を唱える。",
};

/* 上級25階専用ボス。通常ボス一覧を置換しないため、ほかのダンジョンの魔将軍は維持する。 */
export const OHPLENTY = {
  name: "オープレンティ", hp: 1100, atk: 86, def: 26, exp: 9000,
  speed: 2, tile: 253, kind: "material", baseKind: "boss_ohplenty",
  isBoss: true, bossTier: 5, monLevel: 1, maxAttacks: 1,
  desc: "宝箱の姿をしたモンスター。2倍速・1回行動。遠距離直線上の最初の生物を50%で隣接マスへ引き寄せる。壁が進路を塞ぐと壁の手前まで飛びつく。隣接時は25%でカスワック（周囲1マス予告・1ターン後発動、通常対象50ターン・ボス10ターンの状態付与、重複で即死）、25%でデストラップ（周囲1マス無差別攻撃+金縛り）を繰り出す。状態防止中はカスワックを防げる。",
};

/* 上級30階専用ボス。通常ボス一覧を置換しないため、ほかのダンジョンの魔王は維持する。 */
export const MIREU = {
  name: "ミレウ", hp: 1400, atk: 105, def: 27, exp: 14000,
  speed: 1, tile: 254, kind: "dragon", baseKind: "boss_mireu",
  isBoss: true, bossTier: 6, monLevel: 1, maxAttacks: 1, bodySize: 3,
  meteorDamage: 210, meteorImmune: true, meteorInterval: 4,
  desc: "3×3マスの巨大な青い龍のボス。必中でない攻撃を50%で回避する。遠距離直線上のプレイヤー（体の端マスと直線なら撃ち返し可能）に50%でハイパーサーミックブレス（防御力無視の固定70ダメージ炎ブレス、耐性でのみ軽減）、隣接時は25%でスパイクフレイル（周囲1マス無差別に3倍ダメージ+テレポート効果）、視界内にプレイヤーがいる時は10%でメテオ（3×3マスに使用者の攻撃力の2倍の威力を持つ隕石）、10%でアブソルートテラー（鈍足+移動封じ）を放つ。",
};

/* 超上級15階専用ボス。鋼鉄の巨体で物理攻撃と爆発に耐え、属性攻撃で崩す。 */
export const KORGON_BOSS = {
  name: "鋼鉄竜「コルゴン」", hp: 820, atk: 62, def: 25, exp: 4200,
  speed: 1, tile: 259, kind: "dragon", baseKind: "boss_korgon",
  isBoss: true, bossTier: 3, monLevel: 1, maxAttacks: 1, bodySize: 2,
  fixedDamageOnly: true, fireImmune: true, explosionImmune: true,
  elemWeak: "ice", elemWeak2: "thunder",
  desc: "超上級B15Fの2×2マスの鋼鉄竜。水晶スライムと同じく物理攻撃のダメージは最大1。炎と爆発を無効化し、氷と雷に弱い。視界内でプレイヤーと直線上に並ぶと50%で炎ブレスを吐く。",
};

const GWEN_DIALOGUE_CHANCE = 0.25;
export const GWEN_IDLE_DIALOGUE_LINES = Object.freeze([
  "この花の冠はお母さんに編んでもらったの",
  "赤って好きな色なの～",
  "ざっつあぷりちーふらわー",
  "るるる♪",
  "あー…かわいいお花！",
  "サンドラさんの赤いケープほしい…",
]);
export const GWEN_DEATH_LINES = Object.freeze(["どうして、そんなことするの？"]);
export const GWEN_VETERAN_IDLE_DIALOGUE_LINES = Object.freeze([
  "今日の鍛錬、まだ日課の半分だよ！",
  "盾はみんなを守るためにあるんだよ！",
  "怖くても、一歩ずつ前へ！",
  "剣の手入れは毎晩欠かさないよ！",
  "お母さんの教え、ちゃんと覚えてるよ！",
  "あと素振り千回……え、今は戦闘中？",
]);
export const GWEN_VETERAN_DEATH_LINES = Object.freeze([
  "守るって決めたのに……ごめんなさい……",
  "まだ……鍛錬が足りなかったんだ……",
]);

export const GWEN_BOSS = {
  name: "無邪気な少女「グウェン」", hp: 150, atk: 0, def: 16, exp: 500,
  speed: 1, tile: 255, kind: "humanoid", baseKind: "boss_gwen",
  isBoss: true, bossTier: 1, monLevel: 1, maxAttacks: 0,
  dialogueLines: GWEN_IDLE_DIALOGUE_LINES, deathLines: GWEN_DEATH_LINES,
  desc: "超上級B5Fのボス。プレイヤーへ近づくが攻撃はしない。ゾンビ・分裂スライム・ワッカを初期取り巻きに持つ。生存中にプレイヤーの視界内で4ターン行動するごとに、B10F相当のゾンビ・分裂スライム・ワッカから1体、25%で2体を隣接する空き床へ呼び出す。呼び出された敵は出現したターンには行動しない。毒胞子で味方を巻き込むキノコは召喚対象外。視界外では召喚間隔が進まない。",
};

export const GWEN_VETERAN_BOSS = {
  name: "勤勉で勇敢な少女「グウェン」", hp: 900, atk: 73, def: 25, exp: 5000,
  speed: 1, tile: 256, kind: "humanoid", baseKind: "boss_gwen_veteran", subtype: "gwen_veteran",
  isBoss: true, bossTier: 4, monLevel: 1, maxAttacks: 1, gwenWandCharges: 6,
  dialogueLines: GWEN_VETERAN_IDLE_DIALOGUE_LINES, deathLines: GWEN_VETERAN_DEATH_LINES,
  desc: "超上級B20Fのボス。通常攻撃に加え、B5Fと同じ4ターンごとの召喚を行う。呼び出された敵は出現したターンには行動しない。視界内の直線上へ50%で貫きの矢（12本）、50%で鈍足・混乱・眠り・暗闇の杖を振る（4種の杖を合計6回まで）。隣接時も20%で杖を使う。",
};

export const FLOCK_BOSS = {
  name: "自称・深淵の大魔導士「フロック」", hp: 380, atk: 42, def: 24, exp: 1400,
  speed: 1, tile: 257, kind: "humanoid", baseKind: "boss_flock", subtype: "flockBoss",
  isBoss: true, bossTier: 2, monLevel: 1, maxAttacks: 1, float: true, mp: 400, maxMp: 400, deathLines: FLOCK_DEATH_LINES,
  desc: "超上級B10Fの浮遊ボス。最大MP400（通常交戦で魔法約40回分）。眼帯をしたゴスロリの女性。3マス以上の距離を保ち、距離3〜10の直線上では近づかず炎（着弾点で爆発）・氷・毒・呪いを唱える。これらの直線魔法の射程外にプレイヤーが見えている場合は20%で召喚魔法（MP20）を唱え、B10F通常敵候補から重み付きで1体を隣接する空き床へ召喚する。召喚された敵は出現ターンには行動せず、次のプレイヤー行動から動く。召喚場所がない場合はMPを消費しない。射線がない時は壁を避けて3〜10マスの射線を作れる位置へ積極的に動く。隣接するとテレポートし、退避先が塞がれていると距離3以内でも直線魔法で反撃する。視界内では魔法を唱えない時も30%で厨二病的な独り言を言う。",
};

export const FLOCK_REVENGE_BOSS = {
  name: "逆襲のフロック", hp: 1280, atk: 88, def: 26, exp: 11000,
  speed: 1, tile: 258, kind: "humanoid", baseKind: "boss_flock_revenge", subtype: "flockRevengeBoss",
  isBoss: true, bossTier: 5, monLevel: 1, maxAttacks: 1, float: true,
  mp: 1300, maxMp: 1300, flockEmpowered: true, flockMagicPowerMultiplier: 2,
  deathLines: FLOCK_REVENGE_DEATH_LINES,
  desc: "超上級B25Fの浮遊ボス。最大MP1300。B10F版の約2倍の威力の魔法をMP消費付きで使う。プレイヤーとの距離3・一直線上を保つように移動し、見失えば歩いて探す。隣接するとテレポート（10%で誤って自爆しHP1）。射程内（直線距離2〜10マスまたは同室）にいる時は一定確率で魔法を使い、直線上の6種（炎・氷・毒・呪い・HP吸収・眠り）と、同室の雷の部屋攻撃・召喚魔法（空き床がある場合）・未発動バフ（魔法反射・守護・炎まとい）を混ぜて唱える。封印や行動不能以外の状態異常は浄化する。HPが半分未満になると1度だけHP半分の分身を作る。MPが0になると行動できず震える。",
};

export const FLOCK_STALKER_BOSS = {
  name: "執念のフロック", hp: 2000, atk: 145, def: 29, exp: 52000,
  speed: 2, tile: 258, kind: "humanoid", baseKind: "boss_flock_stalker", subtype: "flockStalkerBoss",
  isBoss: true, bossTier: 8, monLevel: 1, maxAttacks: 1, float: true,
  mp: 1800, maxMp: 1800, flockEmpowered: true, flockMagicPowerMultiplier: 3,
  deathLines: FLOCK_STALKER_DEATH_LINES,
  desc: "深淵の禁書を持ち帰ろうとする冒険者を執拗に追うフロック。超上級B10F以降の帰り道に出現する。40階ボス相当の能力値と2倍速1回行動を持ち、禁書を取り返すためプレイヤーへ接近して隣接時に盗みを試みる。盗みは護盗で防げる。禁書を奪うか床の禁書を拾うとテレポートで逃走し、本来の3マス維持・隣接時テレポートの遠距離魔法AIに戻る。倒さない限り上の階層へ移動しても追跡してくる。",
};

/* 超上級B35F専用。中級クラーケンの水域戦術を進化させた2×2マスの水棲ボス。 */
export const KRAKEN_BIO_BOSS = {
  name: "クラーケンバイオ", hp: 1800, atk: 110, def: 28, exp: 30000,
  speed: 1, tile: 262, kind: "beast", baseKind: "boss_krakenbio",
  isBoss: true, bossTier: 7, monLevel: 1, maxAttacks: 2, bodySize: 2,
  waterWalker: true, elemWeak: "thunder",
  desc: "超上級B35Fに現れる2×2マスの水棲ボス。雷弱点。水中では毎ターン30HP回復し、HP50%以下で水場へ逃走、80%以上まで回復すると再び攻めてくる。直線上に墨を吐いて暗闇にし、水鉄砲はわてりと同じ弾道で攻撃する。水中にいて通常攻撃の射程外なら、50%で水中花と同じ追尾弾（竜巻）を放つ。",
};

export const SPECIAL_BOSSES = [KING_BEHINMOS, BATTERING_RAM, CHIRANIKUTSUNNOKU, TAISAIJIN, OHPLENTY, MIREU, KORGON_BOSS, GWEN_BOSS, GWEN_VETERAN_BOSS, FLOCK_BOSS, FLOCK_REVENGE_BOSS, FLOCK_STALKER_BOSS, PYROBOLOS_BOSS, KRAKEN_BIO_BOSS];

/* 超上級B40F専用。多色の属性ブレスと隣接6連撃を使う3×3竜。 */
export const HEXACHROMATIC_BOSS = {
  name: "ヘキサクロマティック", hp: 2000, atk: 145, def: 29, exp: 52000,
  speed: 1, tile: 263, kind: "dragon", baseKind: "boss_hexachromatic",
  isBoss: true, bossTier: 8, monLevel: 1, maxAttacks: 2, bodySize: 3, float: true,
  elemResistAll: true,
  desc: "超上級B40Fに現れる3×3マスの浮遊ドラゴン。炎・氷・雷の属性攻撃を半減する。体の端から直線上へ15%ずつで80ダメージ炎ブレス、水鉄砲、通常攻撃の半威力で吹き飛ばす風ブレス、通常攻撃の半威力と暗闇を与える闇ブレスを放つ。直線範囲外では同室の全員へ地震（浮遊中は無効）またはプレイヤーへの電撃を各20%で使う。プレイヤー隣接時25%でヴィコロール・リベラティオを予告し、次のターンに隣接マスへ6回連撃する。",
};

SPECIAL_BOSSES.push(HEXACHROMATIC_BOSS);

/* 超上級B45F専用の双頭級ボス。3×3の両者が隣接セルを個別に殴る。 */
export const OMEGA_BOSS = {
  name: "オメガ", hp: 2400, atk: 172, def: 50, exp: 42000,
  speed: 1, tile: 264, kind: "material", baseKind: "boss_omega",
  isBoss: true, bossTier: 9, monLevel: 1, maxAttacks: 1, bodySize: 3,
  magicReflect: true, elemWeak: "thunder",
  desc: "超上級B45Fに神竜と同時に現れる中心基準の3×3機械ボス。魔法を反射し、雷弱点。遠距離直線上で波動砲（射線に沿う幅3・長さ10マスの帯に2ターン後固定100ダメージ。範囲内の壁と魔方陣を破壊）20%、アトミックレイ（80ダメージ火炎ブレス）20%、ブラスター（金縛り）10%、虹色の風（暗闇・封印・毒）10%。波動砲の構え中は移動せず、移動・死亡・行動不能・魔法封じで予兆が中断される。ブラスターと虹色の風は隣接時も各10%。視界内なら足元に時限爆弾を設置するマスタードボムも10%で使い、2ターン後に爆発する。予兆数字は爆発範囲5×5全マスに表示し、設置後のボムはオメガの状態に関係なく残る。通常攻撃は3×3本体の全隣接マスを攻撃する。",
};

export const SHINRYU_BOSS = {
  name: "神竜", hp: 2400, atk: 172, def: 30, exp: 42000,
  speed: 1, tile: 265, kind: "dragon", baseKind: "boss_shinryu",
  isBoss: true, bossTier: 9, monLevel: 1, maxAttacks: 1, bodySize: 3, float: true,
  desc: "超上級B45Fにオメガと同時に現れる中心基準の3×3浮遊ドラゴン。遠距離直線上でタイダルウエイブ（射線に沿う幅3・長さ10マスの帯へ2ターン後に通常攻撃の2倍の水属性ダメージと、発射方向の逆への吹き飛ばし。範囲内の魔方陣を破壊し、落ちている巻物・魔法書を白紙化）20%、アトミックレイ（80ダメージ火炎ブレス）20%。構え中は移動せず、移動・死亡・行動不能・魔法封じで予兆が中断される。視界内では稲妻（同室の生物へ約50ダメージ。オメガにも命中）20%、マイティガード（10ターン全被ダメージ半減）10%。この2つは隣接時も同じ確率で使う。隣接時10%で悪魔の瞳を予告し、次ターンに本体の全隣接マスへ石化を与える。通常攻撃は3×3本体の全隣接マスを攻撃する。",
};

/* 超上級B50F専用の最終ボス。現行B50Fボスの能力値を維持し、特技・行動回数のみ置換する。 */
export const ABSOLUTE_VIRTUE_BOSS = {
  name: "Absolute Virtue", hp: 2400, atk: 183, def: 30, exp: 100000,
  speed: 2, tile: 266, kind: "humanoid", baseKind: "boss_absolute_virtue",
  isBoss: true, bossTier: 10, monLevel: 1, maxAttacks: 1, bodySize: 3,
  desc: "超上級B50Fに現れる3×3マスの最終ボス。2倍速・1回行動で、毎行動終了時にHP20回復する。視界内では絶対回避（必中以外を10ターン回避）、マイティストライク（10ターン攻撃力2倍）、女神の祝福（同室の全員を250回復）、連続魔（10ターン、メテオ着弾1ターン・エアロガ2ヒット）を各5%、メテオを20%で使う。距離2〜10の直線上ではエアロガ（80ダメージ・吹き飛ばし）と引き寄せの魔法を各20%で使う。HP25%未満になると2回行動に変化する。",
};

SPECIAL_BOSSES.push(OMEGA_BOSS, SHINRYU_BOSS, ABSOLUTE_VIRTUE_BOSS);

/* ===== 中級ダンジョン専用ボス (全4体 B5F〜B20F) ===== */
export const INTERMEDIATE_BOSSES = [
  /* B5F (depth=4) 直線炎ブレス */
  { name: "サラマンダー", hp: 280, atk: 38, def: 20, exp: 700,
    speed: 1, tile: 141, kind: "dragon",   baseKind: "im_boss_salamander",
    isBoss: true, bossTier: 1, monLevel: 1, maxAttacks: 2,
    elemWeak: "ice", elemResist: "fire" },
  /* B10F (depth=9) 攻撃時25%移動封じ＋毎ターン5HP回復 */
  { name: "ティターン", hp: 460, atk: 52, def: 27, exp: 1500,
    speed: 1, tile: 142, kind: "humanoid", baseKind: "im_boss_titan",
    isBoss: true, bossTier: 2, monLevel: 1, maxAttacks: 1 },
  /* B15F (depth=14) 水中20HP/ターン回復＋HP半減で逃走＋一直線墨（暗闇+ダメージ） */
  { name: "クラーケン", hp: 720, atk: 65, def: 25, exp: 3000,
    speed: 1, tile: 143, kind: "beast",    baseKind: "im_boss_kraken",
    isBoss: true, bossTier: 3, monLevel: 1, maxAttacks: 2, waterWalker: true, elemWeak: "thunder" },
  /* B20F (depth=19) 攻撃力255・特技なし */
  { name: "2ヘッドドラゴン", hp: 1080, atk: 255, def: 26, exp: 6000,
    speed: 1, tile: 144, kind: "dragon",   baseKind: "im_boss_twohead",
    isBoss: true, bossTier: 4, monLevel: 1, maxAttacks: 1 },
];

/* ===== 警備員テンプレート ===== */
export const GUARD_TEMPLATE = { name: "警備員", hp: 200, atk: 100, def: 50, exp: 25, speed: 1, tile: 59, kind: "humanoid" };
export function makeGuard(x, y, plx, ply) {
  return { ...GUARD_TEMPLATE, id: uid(), x, y, maxHp: GUARD_TEMPLATE.hp, baseSpeed: GUARD_TEMPLATE.speed || 1, type: "guard",
    turnAccum: 0, aware: true, dir: { x: 0, y: 0 }, lastPx: plx, lastPy: ply, patrolTarget: null };
}

/* ===== モンスター生成ヘルパー ===== */

/**
 * depth に対応するフロア (depth+1) で出現可能なモンスター定義と
 * スポーンレベル (1〜3) を返す共通ロジック。
 * progress = (floor - minFloor) / range で lv2/lv3 の確率が上がる。
 */
function pickWeightedMonster(candidates, weightFor) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const weighted = candidates.map((candidate) => ({
    candidate,
    weight: Math.max(0, Number(weightFor(candidate)) || 0),
  }));
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  if (total <= 0) return pick(candidates);
  let roll = Math.random() * total;
  for (const entry of weighted) {
    roll -= entry.weight;
    if (roll < 0) return entry.candidate;
  }
  return weighted.at(-1)?.candidate ?? pick(candidates);
}

export function pickMonsterDef(depth, dungeonType = null, excludeWaterOnly = false, { excludeItemMimic = false, excludeLarge = false, poolFloor = null, existingMonsters = [], includeDisguiseOnly = false } = {}) {
  const floor = poolFloor != null ? poolFloor : depth + 1;
  const eligible = MONS.filter(m => {
    if (m.penaltyOnly) return false;
    if (!includeDisguiseOnly && m.disguiseOnly) return false;
    if (excludeWaterOnly && m.waterOnly) return false;
    if (excludeItemMimic && m.baseKind === "itemMimic") return false;
    if (excludeLarge && (m.bodySize || 1) > 1) return false;
    return isMonsterDefAllowedAtFloor(m, floor, dungeonType);
  });
  const fallback = MONS.filter(m => !m.penaltyOnly && (includeDisguiseOnly || !m.disguiseOnly) && !m.floodedOnly && (!excludeItemMimic || m.baseKind !== "itemMimic") && (!excludeLarge || (m.bodySize || 1) <= 1));
  const base = eligible.length > 0
    ? dungeonType === "legend"
      ? pickWeightedMonster(eligible, (monster) => (
        legendMonsterSpawnWeight(monster.baseKind, floor) *
        legendMonsterAffinityMultiplier(monster.baseKind, floor, existingMonsters)
      ))
      : dungeonType === "advanced"
        ? pickWeightedMonster(eligible, (monster) => (
          advancedMonsterAffinityMultiplier(monster.baseKind, floor, existingMonsters)
        ))
        : dungeonType === "intermediate"
          ? pickWeightedMonster(eligible, (monster) => (
            intermediateMonsterPackMultiplier(monster.baseKind, existingMonsters)
          ))
          : pick(eligible)
    : (fallback[0] ?? MONS[0]);

  /* レベル決定：levelsエントリに minFloor/dungeonFloors が明示されている場合のみ昇格
     高レベルから順にチェックし、最初に条件を満たしたレベルを採用する */
  const spawnLevel = monsterSpawnLevelAtFloor(base, floor, dungeonType);

  return { base, spawnLevel };
}

/* ダンジョン種別と階層を含めた、モンスター定義の共通出現判定。 */
function isMonsterDefAllowedAtFloor(base, floor, dungeonType = null, { allowFloodedOnly = false } = {}) {
  if (!base || base.penaltyOnly || (base.floodedOnly && !allowFloodedOnly)) return false;
  if (base.dungeons && dungeonType && !base.dungeons.includes(dungeonType)) return false;
  /* 水浸し専用敵（および中級等の水浸しフォールバック）は特殊フロア側の階別範囲だけで判定する。 */
  if ((base.floodedOnly || (base.floodedFallback && dungeonType !== "advanced" && dungeonType !== "legend")) && allowFloodedOnly) {
    const df = dungeonType ? base.dungeonFloors?.[dungeonType] : undefined;
    if (df === null) return false;
    const minF = df?.min !== undefined ? df.min : base.minFloor;
    const maxF = df?.max !== undefined ? df.max : base.maxFloor;
    if (minF !== undefined && maxF !== undefined && minF <= floor && floor <= maxF) return true;
    return base.levels?.some(lv => {
      const lvDf = dungeonType ? lv.dungeonFloors?.[dungeonType] : undefined;
      if (lvDf === null) return false;
      const lvMin = lvDf?.min ?? lv.minFloor;
      const lvMax = lvDf?.max ?? lv.maxFloor;
      return lvMin !== undefined && floor >= lvMin && (lvMax === undefined || floor <= lvMax);
    }) ?? false;
  }
  if (dungeonType === "advanced") return advancedMonsterAllowed(base.baseKind, floor);
  if (dungeonType === "legend") return legendMonsterAllowed(base.baseKind, floor);
  if (dungeonType === "intermediate") return intermediateMonsterAllowed(base.baseKind, floor);
  const df = dungeonType ? base.dungeonFloors?.[dungeonType] : undefined;
  if (df === null) return false; // このダンジョンには出現しない
  const minF = df?.min !== undefined ? df.min : base.minFloor;
  const maxF = df?.max !== undefined ? df.max : base.maxFloor;
  if (minF !== undefined && maxF !== undefined && minF <= floor && floor <= maxF) return true;
  // baseの範囲外でも、レベルバリアントの出現範囲に該当すれば選択対象にする
  return base.levels?.some(lv => {
    const lvDf = dungeonType ? lv.dungeonFloors?.[dungeonType] : undefined;
    if (lvDf === null) return false;
    const lvMin = lvDf?.min ?? lv.minFloor;
    const lvMax = lvDf?.max ?? lv.maxFloor;
    return lvMin !== undefined && floor >= lvMin && (lvMax === undefined || floor <= lvMax);
  }) ?? false;
}

function monsterSpawnLevelAtFloor(base, floor, dungeonType = null, { allowFloodedOnly = false } = {}) {
  if ((base.floodedOnly || (base.floodedFallback && dungeonType !== "advanced" && dungeonType !== "legend")) && allowFloodedOnly) {
    if (base.levels?.length > 0) {
      for (let i = base.levels.length; i >= 1; i--) {
        const lv = base.levels[i - 1];
        const lvDf = dungeonType ? lv.dungeonFloors?.[dungeonType] : undefined;
        if (lvDf === null) continue;
        const lvMin = lvDf?.min ?? lv.minFloor;
        const lvMax = lvDf?.max ?? lv.maxFloor;
        if (lvMin !== undefined && floor >= lvMin && (lvMax === undefined || floor <= lvMax)) return i + 1;
      }
    }
    return 1;
  }
  if (dungeonType === "advanced") return advancedMonsterSpawnLevel(base, floor);
  if (dungeonType === "legend") return legendMonsterSpawnLevel(base, floor);
  if (dungeonType === "intermediate") return intermediateMonsterSpawnLevel(base, floor);
  if (base.levels?.length > 0) {
    for (let i = base.levels.length; i >= 1; i--) {
      const lv = base.levels[i - 1];
      const lvDf = dungeonType ? lv.dungeonFloors?.[dungeonType] : undefined;
      if (lvDf === null) continue;
      const lvMin = lvDf?.min ?? lv.minFloor;
      const lvMax = lvDf?.max ?? lv.maxFloor;
      if (lvMin !== undefined && floor >= lvMin && (lvMax === undefined || floor <= lvMax)) {
        return i + 1;
      }
    }
  }
  return 1;
}

/** 現在のダンジョン・階で出現可能かを、特殊フロア生成からも使える形で返す。 */
export function isMonsterDefAvailableAt(base, depth, dungeonType = null, { poolFloor = null } = {}) {
  const floor = poolFloor != null ? poolFloor : depth + 1;
  return isMonsterDefAllowedAtFloor(base, floor, dungeonType);
}

/** 水場に置く水棲限定敵を、通常湧きと同じ階別プールから抽選する。 */
export function pickWaterOnlyMonsterDef(depth, dungeonType = null, { poolFloor = null, existingMonsters = [] } = {}) {
  const floor = poolFloor != null ? poolFloor : depth + 1;
  const eligible = MONS.filter((m) => m.waterOnly && isMonsterDefAllowedAtFloor(m, floor, dungeonType));
  if (!eligible.length) return null;
  const base = dungeonType === "legend"
    ? pickWeightedMonster(eligible, (monster) => (
      legendMonsterSpawnWeight(monster.baseKind, floor) *
      legendMonsterAffinityMultiplier(monster.baseKind, floor, existingMonsters)
    ))
    : dungeonType === "advanced"
      ? pickWeightedMonster(eligible, (monster) => (
        advancedMonsterAffinityMultiplier(monster.baseKind, floor, existingMonsters)
      ))
      : dungeonType === "intermediate"
        ? pickWeightedMonster(eligible, (monster) => (
          intermediateMonsterPackMultiplier(monster.baseKind, existingMonsters)
        ))
        : pick(eligible);
  return { base, spawnLevel: monsterSpawnLevelAtFloor(base, floor, dungeonType) };
}

/**
 * 水浸し特殊フロア用。通常フロアの出現帯とは別に、水棲敵を階層相応で必ず供給する。
 * 初心者は水浸しフロア自体を通常抽選から除外するため、ここでも候補を返さない。
 */
export function pickFloodedWaterMonsterDef(depth, dungeonType = null, { poolFloor = null, existingMonsters = [] } = {}) {
  const floor = poolFloor != null ? poolFloor : depth + 1;
  if (dungeonType === "beginner" || dungeonType === "tutorial") return null;
  const candidates = MONS.filter((m) => {
    if (!m.waterOnly || m.penaltyOnly) return false;
    if (m.dungeons && dungeonType && !m.dungeons.includes(dungeonType)) return false;
    const df = dungeonType ? m.dungeonFloors?.[dungeonType] : undefined;
    return df !== null;
  });
  if (!candidates.length) return null;

  const distanceToBaseRange = (m) => {
    if (m.minFloor !== undefined && floor < m.minFloor) return m.minFloor - floor;
    if (m.maxFloor !== undefined && floor > m.maxFloor) return floor - m.maxFloor;
    return 0;
  };

  /* 通常の階別プール（および水浸し用範囲）を軸に候補を決める。 */
  const pickFromFloor = (targetFloor) => {
    const regular = candidates.filter((m) => isMonsterDefAllowedAtFloor(m, targetFloor, dungeonType, { allowFloodedOnly: true }));
    if (regular.length === 0) return null;
    const pool = (dungeonType !== "advanced" && dungeonType !== "legend")
      ? [...regular, ...candidates.filter((m) => distanceToBaseRange(m) === 0 && !regular.includes(m))]
      : regular;
    const base = dungeonType === "legend"
      ? pickWeightedMonster(pool, (monster) => (
        legendMonsterSpawnWeight(monster.baseKind, targetFloor) *
        legendMonsterAffinityMultiplier(monster.baseKind, targetFloor, existingMonsters)
      ))
      : dungeonType === "advanced"
        ? pickWeightedMonster(pool, (monster) => (
          advancedMonsterAffinityMultiplier(monster.baseKind, targetFloor, existingMonsters)
        ))
        : pick(pool);
    return { base, spawnLevel: monsterSpawnLevelAtFloor(base, targetFloor, dungeonType, { allowFloodedOnly: true }) };
  };

  const direct = pickFromFloor(floor);
  if (direct) return direct;

  /* プールが空の階（B1F・B27F・B41Fなど）は、直近の前後階の水棲プールとレベルを借りる。 */
  for (let delta = 1; delta <= 50; delta++) {
    const prev = floor - delta >= 1 ? pickFromFloor(floor - delta) : null;
    if (prev) return prev;
    const next = pickFromFloor(floor + delta);
    if (next) return next;
  }

  /* それでも無い場合のみ基礎出現帯が最も近い水棲敵を選ぶ。 */
  const nearestDistance = Math.min(...candidates.map(distanceToBaseRange));
  const nearest = candidates.filter((m) => distanceToBaseRange(m) === nearestDistance);
  const base = pick(nearest);
  return { base, spawnLevel: monsterSpawnLevelAtFloor(base, floor, dungeonType, { allowFloodedOnly: true }) };
}

/**
 * 変化の杖・魔法用。現在のフロアに出現する種族から、指定Lvの定義を返す。
 * 祝福／呪いのLv補正は元の敵を基準にし、Lv1〜3の範囲で止める。
 */
export function pickTransformMonsterDef(depth, dungeonType = null, sourceLevel = 1, levelOffset = 0, { poolFloor = null } = {}) {
  const floor = poolFloor != null ? poolFloor : depth + 1;
  const targetLevel = Math.max(1, Math.min(3, (sourceLevel || 1) + levelOffset));
  const eligible = MONS.filter(m => {
    if (m.penaltyOnly || m.floodedOnly || (m.bodySize || 1) > 1) return false;
    if (m.dungeons && dungeonType && !m.dungeons.includes(dungeonType)) return false;
    if (dungeonType === "advanced") return advancedMonsterAllowed(m.baseKind, floor);
    if (dungeonType === "legend") return legendMonsterAllowed(m.baseKind, floor);
    const df = dungeonType ? m.dungeonFloors?.[dungeonType] : undefined;
    if (df === null) return false;
    const minF = df?.min !== undefined ? df.min : m.minFloor;
    const maxF = df?.max !== undefined ? df.max : m.maxFloor;
    if (minF <= floor && floor <= maxF) return true;
    return m.levels?.some(lv => {
      const lvDf = dungeonType ? lv.dungeonFloors?.[dungeonType] : undefined;
      if (lvDf === null) return false;
      const lvMin = lvDf?.min ?? lv.minFloor;
      const lvMax = lvDf?.max ?? lv.maxFloor;
      return lvMin !== undefined && floor >= lvMin && (lvMax === undefined || floor <= lvMax);
    }) ?? false;
  });
  const compatible = eligible.filter(m => targetLevel === 1 || m.levels?.[targetLevel - 2]);
  const fallback = MONS.filter(m => !m.penaltyOnly && !m.floodedOnly && (m.bodySize || 1) <= 1);
  const base = pick(compatible.length > 0 ? compatible : eligible.length > 0 ? eligible : fallback.length > 0 ? fallback : MONS);
  const availableLevel = Math.min(targetLevel, (base.levels?.length || 0) + 1);
  return buildMonStats(base, availableLevel);
}

const TRANSFORM_DEFINITION_KEYS = new Set(MONS.flatMap(base =>
  [base, ...(base.levels || [])].flatMap(definition => Object.keys(definition))
));

/** 定義にない元の固有特性を消し、座標・時計・状態異常など個体情報は保つ。 */
export function applyMonsterTransformation(target, definition, _dungeon = null, _player = null) {
  if (!definition || monsterBodySize(definition) > 1) return false;
  if (!("bodySize" in definition)) delete target.bodySize;
  for (const key of TRANSFORM_DEFINITION_KEYS) {
    if (!(key in definition)) delete target[key];
  }
  delete target.disguisedAsItem;
  delete target.disguiseItemId;
  delete target.disguiseTile;
  delete target.disguiseName;
  delete target.armorBreathBuffs;
  delete target.armorBreathBuffAmount;
  delete target.diamondWeaponBuffs;
  delete target.diamondWeaponBuffAmount;
  delete target.overBoost;
  delete target._baseAtk;
  delete target._baseExp;
  delete target._gelBoost;
  delete target._gelBaseAtk;
  delete target.atkBuffed;
  target._suppressHpDamageHook = true;
  try {
    Object.assign(target, definition, {
      maxHp: definition.hp, baseSpeed: definition.speed ?? 1, turnAccum: 0,
    });
  } finally {
    delete target._suppressHpDamageHook;
  }
  if (target.subtype === "itemMimic") target.disguisedAsItem = false;
  if (_dungeon) ensureItemMimicFloorItems(_dungeon);
  if (_player && _player.capturedBy === target.id && target.subtype !== "grabber" && target.subtype !== "giantEel") {
    _player.capturedBy = null;
  }
  const ammo = createMonsterProjectileAmmo(target);
  if (ammo) target.projectileAmmo = ammo;
  else delete target.projectileAmmo;
  if (target.subtype === "windAura" || target.baseKind === "sylph") {
    delete target.windDx;
    delete target.windDy;
    ensureMonsterWindDir(target);
  } else {
    delete target.windDx;
    delete target.windDy;
  }
  return true;
}

/** depth/spawnLevel からモンスターのステータスオブジェクトを作る */
function buildMonStats(base, spawnLevel) {
  const { levels: _lvls, ...mt } = base;
  if (spawnLevel >= 2 && base.levels?.[spawnLevel - 2]) {
    const stats = { ...mt, ...base.levels[spawnLevel - 2], monLevel: spawnLevel };
    // ゼラチンキューブはLv3で等速になる。直接Lv3湧きでも同じ速度にする。
    if (base.baseKind === "gelcube" && spawnLevel === 3) stats.speed = 1;
    return stats;
  }
  return mt;
}

function hasInventorySpaceForMonsterGift(player) {
  return !!player?.inventory && player.inventory.length < (player.maxInventory || 30);
}

/* 盗投士は「盗んだアイテムを1個だけ」保持する。配列だけを状態源にすると、
 * フロア更新や古いセーブデータの正規化で配列が空になった際に、手持ちを
 * 失った扱いになって再び盗めてしまうため、単一の保持スロットも同期する。 */
function syncStealthrowerHeldItem(m) {
  if (!Array.isArray(m.heldItems)) m.heldItems = [];
  if (m._stealthrowerHeldItem) {
    if (m.heldItems[0] !== m._stealthrowerHeldItem || m.heldItems.length > 1) {
      m.heldItems = [m._stealthrowerHeldItem];
    }
  } else if (m.heldItems.length > 0) {
    m._stealthrowerHeldItem = m.heldItems[0];
    m.heldItems = [m._stealthrowerHeldItem];
  }
  return m._stealthrowerHeldItem || null;
}

function clearStealthrowerHeldItem(m, item) {
  m.heldItems = Array.isArray(m.heldItems) ? m.heldItems.filter(it => it !== item) : [];
  delete m._stealthrowerHeldItem;
}

/* 所持品から弾き出すアイテムが装備中なら、装備参照も同時に解除する。 */
function detachPlayerEquipment(pl, item) {
  if (!pl || !item) return;
  unequipPlayerItem(pl, item);
}

function pushChargedFuzzball(mon, player, messages, message = `${mon.name}が帯電毛玉を押し付けてきた！`) {
  if (!hasInventorySpaceForMonsterGift(player)) return false;
  const gift = { ...CHARGED_FUZZBALL_T, id: uid() };
  trackItem(gift);
  player.inventory.push(gift);
  messages.push(message);
  return true;
}

function potRaiderTargets(player) {
  return (player?.inventory || []).filter((item) =>
    item?.type === "pot" && imprisonPotRemainingCapacity(item) > 0,
  );
}

/* 壺へ押し込むのは小型のヤドカリではなく、押し込む個体と同レベルの新たなヤドカリ壺荒らし。 */
function makePotRaiderSpawn(mon, player) {
  const base = MONS.find((b) => b.baseKind === "potRaider");
  const level = Math.min(3, Math.max(1, mon.monLevel || 1));
  return makeMonsterFromBase(base, level, mon.x, mon.y, {
    aware: true,
    lastPx: player?.x ?? mon.x,
    lastPy: player?.y ?? mon.y,
  });
}

function fireCookTargets(player) {
  const equipped = new Set([
    player?.weapon,
    player?.armor,
    player?.arrow,
    ...(player?.rings || []),
  ].filter(Boolean));
  return (player?.inventory || []).filter(item =>
    item && item.type !== "gold" && item.type !== "goal" && !isItemProtected(item) && !equipped.has(item));
}

function makeRandomBurntFood() {
  const food = genFood();
  if (!food.cooked) {
    food.value = Math.max(1, Math.floor(food.value * 2));
    cookFoodMeta(food);
    food.name = `焼いた${food.name}`;
  }
  burnFoodItem(food, []);
  food.id = uid();
  return food;
}

function useFireCookAbility(mon, dungeon, player, messages, luFn) {
  const targets = fireCookTargets(player);
  if (targets.length === 0) return false;
  const target = pick(targets);
  const originalIndex = player.inventory.indexOf(target);
  if (originalIndex < 0) return false;
  mon.turnAttacks++;
  if (consumeBarrier(player, messages)) return true;
  if (target._hitokuibako
    && revealHitokuibakoOnItemChange(dungeon, target, player, messages)) return true;
  const targetName = target.name || "道具";

  if (target.type === "food" && target.yabai) {
    recookYabaiFood(target);
    target.tile = 66;
    trackItem(target);
    messages.push(`${mon.name}が${targetName}を焦がし直し、焦げた料理に変えた！`);
    return true;
  }

  if (target.type === "food" && target.rotten) {
    burnFoodItem(target, []);
    trackItem(target);
    messages.push(`${mon.name}が${targetName}を焼いて腐敗を取り除いた！`);
    return true;
  }

  if (target.type === "food" && target.burnt) {
    burnFoodItem(target, []);
    trackItem(target);
    messages.push(`${mon.name}が${targetName}をさらに焦がし、ヤバイ料理に変えた！`);
    return true;
  }

  if (target.type === "pot" && potOccupancyCount(target) > 0) {
    scatterPotContents(target, dungeon, player.x, player.y, player, messages, luFn, null, { killerMon: mon });
    target.contents = [];
    target.confinedMonsters = [];
  }

  const food = makeRandomBurntFood();
  const currentIndex = player.inventory.indexOf(target);
  if (currentIndex >= 0) player.inventory[currentIndex] = food;
  else player.inventory.splice(Math.min(originalIndex, player.inventory.length), 0, food);
  trackItem(food);
  messages.push(`${mon.name}が${targetName}を料理し、${food.name}に変えてしまった！`);
  return true;
}

function consumeFailedMonsterSpecial(mon, messages, message) {
  if (mon.turnAttacks < monEffectiveMaxAttacks(mon)) mon.turnAttacks++;
  messages.push(`${mon.name}${message}`);
}

/* ヤドカリ壺荒らしの在庫：1体が押し込み・投げで生み出せるのは4体まで。
   在庫は単なる残数であり、撃破時にドロップへ変わることはない。 */
const POT_RAIDER_STOCK_MAX = 4;
export function potRaiderStockLeft(mon) {
  if (mon.potRaiderStock == null) mon.potRaiderStock = POT_RAIDER_STOCK_MAX;
  return Math.max(0, mon.potRaiderStock);
}
function consumePotRaiderStock(mon) {
  if (potRaiderStockLeft(mon) <= 0) return false;
  mon.potRaiderStock--;
  return true;
}

/* 仕掛け花火師系の在庫：生成時に8〜12回分の罠在庫を持つ。
   在庫は単なる残数であり、撃破時にドロップへ変わることはない。 */
export const TRAPMASTER_STOCK_MIN = 8;
export const TRAPMASTER_STOCK_MAX = 12;
function createTrapmasterStock() {
  return rng(TRAPMASTER_STOCK_MIN, TRAPMASTER_STOCK_MAX);
}
export function trapmasterStockLeft(mon) {
  if (!mon) return 0;
  if (mon.trapmasterStock == null) mon.trapmasterStock = createTrapmasterStock();
  return Math.max(0, mon.trapmasterStock);
}
function consumeTrapmasterStock(mon) {
  if (trapmasterStockLeft(mon) <= 0) return false;
  mon.trapmasterStock--;
  return true;
}
function buildTrapmasterTrap(template, x, y, dg, pl) {
  const permanentVision = isPlayerPermanentTrapVisible(dg, pl);
  const visible = isPlayerTrapVisible(dg, pl);
  const temporaryVision = visible && !permanentVision;
  const trap = createTrapInstance(template, {
    id: uid(),
    x,
    y,
    revealed: visible,
    ...(temporaryVision ? { _foodTemporaryReveal: true } : {}),
  });
  if (permanentVision) trackTrap(trap);
  return trap;
}

function usePotRaiderAbility(mon, dungeon, player, messages, luFn) {
  if (potRaiderTargets(player).length === 0) return false;
  if (potRaiderStockLeft(mon) <= 0) return false;
  mon.turnAttacks++;
  if (consumeBarrier(player, messages)) return true;
  const spawned = makePotRaiderSpawn(mon, player);
  const ok = insertSpawnedPotRaider(mon, spawned, dungeon, player, messages, luFn);
  if (ok) consumePotRaiderStock(mon);
  return ok;
}

/* 生成済みの壺荒らしを、対象の壺へ実際に押し込む（加熱・消費系はその場で撃破）。 */
function insertSpawnedPotRaider(mon, spawned, dungeon, player, messages, luFn) {
  const targets = potRaiderTargets(player);
  if (targets.length === 0) return false;
  const pot = pick(targets);
  if (!Array.isArray(dungeon.monsters)) dungeon.monsters = [];
  if (!dungeon.monsters.includes(spawned)) dungeon.monsters.push(spawned);

  if (pot._hitokuibako) {
    dungeon.monsters = (dungeon.monsters || []).filter((entry) => entry !== spawned);
    revealHitokuibakoOnItemChange(dungeon, pot, player, messages);
    return true;
  }
  if (pot.potEffect === "boil") {
    pot.capacity = Math.max(0, (pot.capacity ?? 3) - 1);
    messages.push(`${mon.name}がヤドカリ壺荒らしを加熱の壺に押し込んだ！熱で焼けた！`);
    spawned.hp = 0;
    killMonster(spawned, dungeon, player, messages, luFn);
    return true;
  }

  if (potConsumesInsertedContent(pot)) {
    pot.capacity = Math.max(0, (pot.capacity ?? 3) - 1);
    if (pot.potEffect === "wish_pot") {
      const potIdx = player.inventory.indexOf(pot);
      if (potIdx >= 0) player.inventory.splice(potIdx, 1);
    }
    messages.push(`${mon.name}がヤドカリ壺荒らしを壺に押し込んだ！`);
    spawned.hp = 0;
    killMonster(spawned, dungeon, player, messages, luFn);
    return true;
  }

  if (!Array.isArray(pot.confinedMonsters)) pot.confinedMonsters = [];
  pot.confinedMonsters.push(JSON.parse(JSON.stringify(spawned)));
  dungeon.monsters = dungeon.monsters.filter((entry) => entry !== spawned);
  messages.push(`${mon.name}がヤドカリ壺荒らしを壺に押し込んだ！`);
  return true;
}

/* 投げられた壺荒らしの落下・出現位置を、基準マスからDRO順に探す。 */
function placeThrownPotRaider(spawned, cx, cy, dg, pl) {
  for (const [dx, dy] of DRO) {
    const x = cx + dx, y = cy + dy;
    if (x < 0 || x >= MW || y < 0 || y >= MH) continue;
    const tile = dg.map[y]?.[x];
    if (tile === T.WALL || tile === T.BWALL || tile === T.SD || tile === T.SU) continue;
    if (x === pl.x && y === pl.y) continue;
    if (dg.monsters.some((o) => monsterOccupiesCell(o, x, y))) continue;
    if (dg.bigboxes?.some((b) => b.x === x && b.y === y)) continue;
    if (dg.springs?.some((s) => s.x === x && s.y === y)) continue;
    if (dg.gachaMachines?.some((g) => g.x === x && g.y === y)) continue;
    if (dg.altars?.some((a) => a.x === x && a.y === y)) continue;
    if (statueAt(dg, x, y)) continue;
    if (!canMonsterSurviveOnWater(spawned, dg, x, y)) continue;
    if (!canPlaceMonsterBody(dg, spawned, x, y, pl)) continue;
    spawned.x = x;
    spawned.y = y;
    spawned.aware = true;
    spawned.lastPx = pl.x;
    spawned.lastPy = pl.y;
    spawned.actionTime = pl?.actionTime || 0;
    if (!Array.isArray(dg.monsters)) dg.monsters = [];
    if (!dg.monsters.includes(spawned)) dg.monsters.push(spawned);
    return true;
  }
  return false;
}

/* 投げられた壺荒らしが大箱へ入った時の処理。拡散は部屋中へ投げた個体の攻撃として拡散し、
   ゴミ箱では消滅して通常撃破扱い、ニトロ箱は仕様通り即爆発、それ以外の大箱では中へ保持される。 */
function enterBigboxWithPotRaider(mon, spawned, bb, dg, pl, ml, luFn) {
  if (bb.kind === "scatter") {
    const room = findRoom(dg.rooms, bb.x, bb.y);
    const targets = room
      ? dg.monsters.filter((o) => !o.disguisedAsItem && monsterBodyCells(o).some((c) => c.x >= room.x && c.x < room.x + room.w && c.y >= room.y && c.y < room.y + room.h))
      : [];
    const pInRoom = !!room && pl.x >= room.x && pl.x < room.x + room.w && pl.y >= room.y && pl.y < room.y + room.h;
    if (targets.length === 0 && !pInRoom) {
      ml.push(`${spawned.name}が${bb.name}に入ったが、部屋には誰もいなかった。`);
    } else {
      ml.push(`${spawned.name}が部屋中に拡散した！`);
      for (const target of [...targets]) {
        if (!dg.monsters.includes(target) || target.hp <= 0) continue;
        if (consumeBarrier(target, ml)) continue;
        const dmg = monScaleOutgoingDamage(spawned, Math.max(1, spawned.atk - Math.floor((target.def || 0) / 2) + rng(-2, 2)));
        target.hp -= dmg;
        ml.push(`${spawned.name}が${target.name}に命中！${dmg}ダメージ！`);
        if (target.hp <= 0) killMonster(target, dg, pl, ml, luFn, false, spawned);
      }
      if (pInRoom && !consumeBarrier(pl, ml)) {
        const dmg = monScaleOutgoingDamage(spawned, calcAtkDefDmg(spawned.atk, calcPlayerDef(pl), { defWeight: 1.5 }));
        pl.deathCause = `拡散した${spawned.name}に当たって`;
        pl.hp -= dmg;
        ml.push(`${spawned.name}が${plName(pl)}に命中！${playerHpEffectLabel(pl, dmg)}！`);
        interruptPlayerSleep(pl, ml);
      }
    }
    bb.capacity = Math.max(0, (bb.capacity ?? 1) - 1);
    return;
  }
  if (bb.kind === "nitro") {
    /* ニトロ箱の仕様通り：入った瞬間に箱ごと爆発する。投げられた個体は中身として爆発で消滅し、
       爆風の帰属は投げた側になる（範囲内の投げ手自身も巻き込まれる）。 */
    ml.push(`${spawned.name}が${bb.name}に入った！`);
    detonateNitroBox(bb, dg, pl, ml, luFn, null, null, mon);
    ml.push(`${spawned.name}がニトロ箱の爆発で消滅した！`);
    return;
  }
  if (bb.kind === "trash") {
    spawned.x = bb.x;
    spawned.y = bb.y;
    if (!Array.isArray(dg.monsters)) dg.monsters = [];
    dg.monsters.push(spawned);
    spawned.hp = 0;
    ml.push(`${spawned.name}が${bb.name}に入って消滅した！`);
    killMonster(spawned, dg, pl, ml, luFn);
    return;
  }
  spawned.x = bb.x;
  spawned.y = bb.y;
  if (!Array.isArray(bb.confinedMonsters)) bb.confinedMonsters = [];
  bb.confinedMonsters.push(JSON.parse(JSON.stringify(spawned)));
  ml.push(`${spawned.name}が${bb.name}に入った！`);
}

/* 投げられた壺荒らしが泉へ入った時：水棲として溺れず、泉の中に保持される。 */
function enterSpringWithPotRaider(spawned, spr, ml) {
  spawned.x = spr.x;
  spawned.y = spr.y;
  if (!Array.isArray(spr.confinedMonsters)) spr.confinedMonsters = [];
  spr.confinedMonsters.push(JSON.parse(JSON.stringify(spawned)));
  ml.push(`${spawned.name}は泉の中に入った！`);
}

/* Lv3の放物線投げ：同レベルの壺荒らしをプレイヤーへ放物線で投げる。
   命中（通常投擲と同じ命中率82%と回避判定）すれば壺へ押し込み、外れるとプレイヤーの隣に出現する。
   飛行中の壁で手前に落ち、途中の敵に当たると消滅し、大箱・泉へ入ることもある。 */
function monsterThrowPotRaider(m, dg, pl, ml, luFn) {
  if (potRaiderTargets(pl).length === 0) return false;
  if (!consumePotRaiderStock(m)) return false;
  const spawned = makePotRaiderSpawn(m, pl);
  m.turnAttacks++;
  ml.push(`${m.name}が${spawned.name}を投げた！`);
  const dist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
  let cx = m.x, cy = m.y, lx = m.x, ly = m.y;
  const path = [{ x: m.x, y: m.y }];
  const finishAnim = (toX, toY) => {
    if (path.length > 1) pushAnim({ type: "monProjectile", fromX: m.x, fromY: m.y, toX, toY, color: "#d8a860", path: [...path], flightArc: true, flightArcHeight: 0.9 });
  };
  const spawnAtFall = (fx, fy) => {
    if (placeThrownPotRaider(spawned, fx, fy, dg, pl)) ml.push(`${spawned.name}は落ちて現れた！`);
    else ml.push(`${spawned.name}は落ちて消えた…`);
  };
  for (let step = 0; step < dist; step++) {
    /* 放物線のホーミング：毎マス、プレイヤーの現在位置へ向きを更新する */
    const dx = Math.sign(pl.x - cx), dy = Math.sign(pl.y - cy);
    const tx = cx + dx, ty = cy + dy;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH || dg.map[ty]?.[tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL || statueAt(dg, tx, ty)) {
      ml.push(`${spawned.name}は壁に当たった！`);
      spawnAtFall(lx, ly);
      finishAnim(lx, ly);
      return true;
    }
    cx = tx; cy = ty; lx = tx; ly = ty;
    path.push({ x: tx, y: ty });
    const bb = dg.bigboxes?.find((b) => b.x === tx && b.y === ty);
    if (bb) {
      enterBigboxWithPotRaider(m, spawned, bb, dg, pl, ml, luFn);
      finishAnim(tx, ty);
      return true;
    }
    const spr = dg.springs?.find((s) => s.x === tx && s.y === ty);
    if (spr) {
      enterSpringWithPotRaider(spawned, spr, ml);
      finishAnim(tx, ty);
      return true;
    }
    const blocker = dg.monsters.find((o) => o !== m && !o.disguisedAsItem && monsterOccupiesCell(o, tx, ty));
    if (blocker) {
      if (monSubmergesProjectiles(blocker)) {
        ml.push(`${blocker.name}が潜って${spawned.name}をかわした！`);
        continue;
      }
      ml.push(`${spawned.name}は${blocker.name}に当たって消えた…`);
      finishAnim(tx, ty);
      return true;
    }
    if (tx === pl.x && ty === pl.y) {
      const dodgeMode = getDodgePentacleMode(dg, pl.x, pl.y);
      let missed = false;
      if (dodgeMode === "dodge") {
        ml.push(`みかわしの魔方陣の加護で${spawned.name}をかわした！`);
        missed = true;
      } else if (dodgeMode !== "sure" && !isEvasionDisabledByStatus(pl) && rollArmorDodge(pl)) {
        ml.push(`${spawned.name}をひらりとかわした！`);
        missed = true;
      } else if (dodgeMode !== "sure" && !isEvasionDisabledByStatus(pl) && (pl.oliveEvasionTurns || 0) > 0 && Math.random() < 0.15) {
        ml.push(`オリーブオイルの力で${spawned.name}をするりとかわした！`);
        missed = true;
      } else if (dodgeMode !== "sure" && !isEvasionDisabledByStatus(pl) && Math.random() >= 0.82) {
        ml.push(`${m.name}の投げた${spawned.name}は外れた！`);
        missed = true;
      }
      if (missed || consumeBarrier(pl, ml)) {
        if (placeThrownPotRaider(spawned, pl.x, pl.y, dg, pl)) ml.push(`${spawned.name}が隣に現れた！`);
        else ml.push(`${spawned.name}は消えた…`);
      } else {
        insertSpawnedPotRaider(m, spawned, dg, pl, ml, luFn);
      }
      finishAnim(tx, ty);
      return true;
    }
  }
  spawnAtFall(lx, ly);
  finishAnim(lx, ly);
  return true;
}

const MONSTER_PROJECTILE_SUBTYPES = new Set(["archer", "stonethrow", "potionthrow", "potionhealer", "gwen_veteran"]);

/* 飛び道具を使う敵は、生成時に8〜12回分の弾薬を持つ。 */
function createMonsterProjectileAmmo(mon) {
  if (!MONSTER_PROJECTILE_SUBTYPES.has(mon?.subtype)) return null;
  if (mon.subtype === "gwen_veteran") return makePiercingArrow(12);
  const count = rng(8, 12);
  if (mon.subtype === "potionthrow" || mon.subtype === "potionhealer") {
    return { type: "potion", count };
  }
  if (mon.subtype === "archer") {
    const level = mon.monLevel || 1;
    return level >= 3 ? makePiercingArrow(count) : level >= 2 ? makeStrongArrow(count) : makeArrow(count);
  }
  return (mon.monLevel || 1) >= 3 ? makeMagicStone(count) : makeStone(count);
}

/* 旧セーブやものまね用に弾薬が未保存でも、最初の使用時に遅延初期化する。 */
function ensureMonsterProjectileAmmo(mon) {
  if (!MONSTER_PROJECTILE_SUBTYPES.has(mon?.subtype)) return null;
  if (!mon.projectileAmmo) mon.projectileAmmo = createMonsterProjectileAmmo(mon);
  return mon.projectileAmmo;
}

export function hasMonsterProjectileAmmo(mon) {
  if (!MONSTER_PROJECTILE_SUBTYPES.has(mon?.subtype)) return false;
  /* 手作りのテスト個体や旧セーブは、攻撃直前に遅延初期化する。 */
  return !mon.projectileAmmo || (Number(mon.projectileAmmo.count) || 0) > 0;
}

function consumeMonsterProjectileAmmo(mon) {
  if (!MONSTER_PROJECTILE_SUBTYPES.has(mon?.subtype)) return true;
  const ammo = ensureMonsterProjectileAmmo(mon);
  if (!ammo || (Number(ammo.count) || 0) <= 0) return false;
  ammo.count--;
  return true;
}

/** ランダムにモンスター1体を生成してオブジェクトを返す */
export function makeMonster(depth, x, y, { aware = false, lastPx = 0, lastPy = 0, immediateAct = false, dungeonType = null, excludeWaterOnly = false, excludeLarge = false, poolFloor = null, existingMonsters = [], dormant = false } = {}) {
  const { base, spawnLevel } = pickMonsterDef(depth, dungeonType, excludeWaterOnly, { excludeLarge, poolFloor, existingMonsters });
  const st = buildMonStats(base, spawnLevel);
  const id = uid();
  const projectileAmmo = createMonsterProjectileAmmo(st);
  const wind = (st.subtype === "windAura" || st.baseKind === "sylph") ? ensureMonsterWindDir({}) : null;
  const mon = { ...st, id, x, y, maxHp: st.hp, baseSpeed: st.speed ?? 1, turnAccum: immediateAct ? -(st.speed ?? 1) : 0, aware, dir: { x: 0, y: 0 }, lastPx, lastPy, patrolTarget: null,
    ...((st.baseKind === "boss_flock" || st.baseKind === "boss_flock_revenge" || st.baseKind === "boss_flock_stalker") ? { _flockHpDialogueSnapshot: st.hp } : {}),
    ...(st.baseKind === "boss_darkbullet" ? { _sionHpDialogueSnapshot: st.hp } : {}),
    ...(wind ? { windDx: wind.dx, windDy: wind.dy } : {}),
    ...(st.subtype === "sleepingLion" || dormant ? { dormant: true, _dormantHp: st.hp } : {}),
    ...(st.subtype === "trapmaster" ? { trapmasterStock: createTrapmasterStock() } : {}),
    ...(projectileAmmo ? { projectileAmmo } : {}),
    ...(st.subtype === "itemMimic" ? { disguisedAsItem: true, disguiseItemId: `item-mimic-${id}` } : {}) };
  installMonsterHpHook(mon);
  return mon;
}

/** 指定のベース定義・レベルでモンスターを生成する（固定取り巻き用） */
export function makeMonsterFromBase(base, spawnLevel, x, y, { aware = false, lastPx = 0, lastPy = 0, dormant = false, windDx = null, windDy = null } = {}) {
  const st = buildMonStats(base, spawnLevel);
  const id = uid();
  const projectileAmmo = createMonsterProjectileAmmo(st);
  const isSleepingLion = st.subtype === "sleepingLion";
  const wind = (st.subtype === "windAura" || st.baseKind === "sylph") ? ensureMonsterWindDir({ windDx, windDy }) : null;
  const mon = { ...st, id, x, y, maxHp: st.hp, baseSpeed: st.speed ?? 1, turnAccum: 0, aware, dormant: isSleepingLion || dormant, dir: { x: 0, y: 0 }, lastPx, lastPy, patrolTarget: null,
    ...((st.baseKind === "boss_flock" || st.baseKind === "boss_flock_revenge") ? { _flockHpDialogueSnapshot: st.hp } : {}),
    ...(st.baseKind === "boss_darkbullet" ? { _sionHpDialogueSnapshot: st.hp } : {}),
    ...(wind ? { windDx: wind.dx, windDy: wind.dy } : {}),
    ...(isSleepingLion ? { _dormantHp: st.hp } : {}),
    ...(st.subtype === "trapmaster" ? { trapmasterStock: createTrapmasterStock() } : {}),
    ...(projectileAmmo ? { projectileAmmo } : {}),
    ...(st.subtype === "itemMimic" ? { disguisedAsItem: true, disguiseItemId: `item-mimic-${id}` } : {}) };
  installMonsterHpHook(mon);
  return mon;
}

/* 石像の報酬敵は monsters 側から供給し、fixtures との循環 import を避ける。 */
function spawnStatueMonster(statue, dg, p, ml, depth) {
  const d = Math.max(0, (typeof depth === "number" ? depth : null) ?? (p?.depth ? p.depth - 1 : 0));
  let mx = statue.x, my = statue.y;
  const blocked = (x, y) =>
    (p && p.x === x && p.y === y) ||
    (dg.monsters || []).some((m) => monsterOccupiesCell(m, x, y)) ||
    dg.map[y]?.[x] === T.WALL || dg.map[y]?.[x] === T.BWALL;
  if (blocked(mx, my)) {
    for (const [ox, oy] of [[0,1],[1,0],[0,-1],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = statue.x + ox, ny = statue.y + oy;
      if (nx < 0 || nx >= MW || ny < 0 || ny >= MH || blocked(nx, ny)) continue;
      mx = nx; my = ny;
      break;
    }
    if (blocked(mx, my)) {
      ml.push("強敵が出現しそうだったが、場所がなかった…");
      return;
    }
  }
  try {
    const _poolFloor = resolveRuntimeSpawnPoolFloor(dg, d + 1);
    const { base, spawnLevel } = pickMonsterDef(d, dg.dungeonType ?? null, false, {
      excludeLarge: true, poolFloor: _poolFloor, existingMonsters: dg.monsters,
    });
    const boosted = Math.min(3, (spawnLevel || 1) + 1);
    const mon = makeMonsterFromBase(base, boosted, mx, my, {
      aware: true,
      lastPx: p?.x ?? mx,
      lastPy: p?.y ?? my,
    });
    dg.monsters.push(mon);
    ml.push(`${mon.name}が現れた！`);
  } catch {
    ml.push("強敵が出現しそうだったが、うまく出られなかった…");
  }
}

setStatueSpawnHandler(spawnStatueMonster);

/** count 体のモンスターを centerX,centerY 周辺 → ランダム部屋にスポーンさせる */
export function spawnMonsters(dg, count, depth, centerX, centerY, p, { aware = false, immediateAct = false, poolFloor = null } = {}) {
  const DIRS8 = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  let spawned = 0;
  const _poolFloor = poolFloor != null ? poolFloor : resolveRuntimeSpawnPoolFloor(dg, depth + 1);
  /* 隣接マスに優先配置 */
  for (const [dy, dx] of DIRS8) {
    if (spawned >= count) break;
    const nx = centerX + dx, ny = centerY + dy;
    if (dg.map[ny]?.[nx] === T.FLOOR && !dg.monsters.some(m => monsterOccupiesCell(m, nx, ny)) && (!p || nx !== p.x || ny !== p.y)) {
      dg.monsters.push(makeMonster(depth, nx, ny, { aware, lastPx: centerX, lastPy: centerY, immediateAct, dungeonType: dg.dungeonType ?? null, excludeLarge: true, poolFloor: _poolFloor, existingMonsters: dg.monsters }));
      spawned++;
    }
  }
  /* 残りはランダム部屋に配置 */
  for (let i = spawned; i < count; i++) {
    if (!dg.rooms?.length) break;
    for (let att = 0; att < 30; att++) {
      const room = dg.rooms[rng(0, dg.rooms.length - 1)];
      const sx = rng(room.x + 1, room.x + room.w - 2);
      const sy = rng(room.y + 1, room.y + room.h - 2);
      if (dg.map[sy]?.[sx] === T.FLOOR && !dg.monsters.some(m => monsterOccupiesCell(m, sx, sy)) && (!p || sx !== p.x || sy !== p.y)) {
        dg.monsters.push(makeMonster(depth, sx, sy, { aware: false, immediateAct, dungeonType: dg.dungeonType ?? null, excludeLarge: true, poolFloor: _poolFloor, existingMonsters: dg.monsters }));
        spawned++;
        break;
      }
    }
  }
  return spawned;
}

/* ===== LINE OF SIGHT (Bresenham) ===== */
export function hasLOS(map, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0),
    dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1,
    sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let cx = x0,
    cy = y0;
  while (true) {
    if (cx === x1 && cy === y1) return true;
    if ((map[cy][cx] === T.WALL || map[cy][cx] === T.BWALL) && !(cx === x0 && cy === y0)) return false;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
    if (!inBounds(cx, cy)) return false;
  }
}

function isOpaqueMonsterSightTile(dg, x, y) {
  if (!inBounds(x, y)) return true;
  const tile = dg?.map?.[y]?.[x];
  return tile === T.WALL || tile === T.BWALL;
}

function giantLineOfSight(dg, x0, y0, x1, y1) {
  if (isOpaqueMonsterSightTile(dg, x0, y0) || isOpaqueMonsterSightTile(dg, x1, y1)) return false;
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, cx = x0, cy = y0;
  while (cx !== x1 || cy !== y1) {
    const e2 = 2 * err;
    let moveX = false, moveY = false;
    if (e2 > -dy) { err -= dy; moveX = true; }
    if (e2 < dx) { err += dx; moveY = true; }
    if (moveX && moveY &&
        isOpaqueMonsterSightTile(dg, cx + sx, cy) &&
        isOpaqueMonsterSightTile(dg, cx, cy + sy)) return false;
    if (moveX) cx += sx;
    if (moveY) cy += sy;
    if (isOpaqueMonsterSightTile(dg, cx, cy)) return false;
  }
  return true;
}

/** 巨大敵の露出した体マスから対象へ、壁を挟まず視線が通るか調べる。 */
export function monsterBodyHasLineOfSight(monster, dungeon, x, y) {
  if (monsterBodySize(monster) <= 1) return true;
  if (isOpaqueMonsterSightTile(dungeon, x, y)) return false;
  return monsterBodyCells(monster).some(cell =>
    !isOpaqueMonsterSightTile(dungeon, cell.x, cell.y) &&
    giantLineOfSight(dungeon, cell.x, cell.y, x, y)
  );
}

/** 巨大敵は体との距離だけでなく、壁のない露出マスから届く場合だけ干渉できる。壁抜け中は壁を無視する。 */
export function monsterCanInteractAtRange(monster, dungeon, x, y, maxDistance = 1, ignoreWalls = false) {
  if (monsterPointDistance(monster, x, y) > maxDistance) return false;
  if (monsterBodySize(monster) <= 1) return true;
  if (ignoreWalls) {
    return monsterBodyCells(monster).some(cell =>
      Math.max(Math.abs(cell.x - x), Math.abs(cell.y - y)) <= maxDistance
    );
  }
  if (isOpaqueMonsterSightTile(dungeon, x, y)) return false;
  return monsterBodyCells(monster).some(cell =>
    !isOpaqueMonsterSightTile(dungeon, cell.x, cell.y) &&
    Math.max(Math.abs(cell.x - x), Math.abs(cell.y - y)) <= maxDistance &&
    giantLineOfSight(dungeon, cell.x, cell.y, x, y)
  );
}

/* ===== BFS PATHFINDING ===== */
/** 大型モンスターは基準マスだけでなく、体のどのマスも聖域に重ねない（移動可否の判定用）。 */
export function monsterBodyOverlapsSanctuary(dg, m, x, y) {
  if (!dg?.pentacles?.length || !m) return false;
  const cells = monsterBodySize(m) > 1 ? monsterBodyCells(m, x, y) : [{ x, y }];
  return dg.pentacles.some((pc) => pc.kind === "sanctuary" && cells.some((c) => c.x === pc.x && c.y === pc.y));
}

export function bfsNext(map, mons, sx, sy, tx, ty, self, maxDist = 20, pentacles = null, float = false, tileFilter = null, fallbackNearest = false, rooms = null, dg = null) {
  if (sx === tx && sy === ty) return null;
  /* モンスター位置と聖域位置をSetに変換 (O(1)ルックアップ) */
  const monSet = new Set();
  for (const m of mons) { if (m !== self) for (const cell of monsterBodyCells(m)) monSet.add(cell.x + cell.y * MW); }
  const _noSanct = rooms ? inMagicSealRoom({ pentacles: pentacles || [], rooms }, sx, sy) : false;
  const sanctSet = new Set();
  if (pentacles && !_noSanct) for (const pc of pentacles) { if (pc.kind === "sanctuary") sanctSet.add(pc.x + pc.y * MW); }
  const visited = new Set();
  visited.add(sx + sy * MW);
  const queue = [{ x: sx, y: sy, firstX: null, firstY: null }];
  let qHead = 0;
  const _sdx = Math.sign(tx - sx), _sdy = Math.sign(ty - sy);
  const dirs = [
    [0, -1], [0, 1], [-1, 0], [1, 0],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];
  /* ターゲット方向に最も近い向きを先頭に：同コスト経路のタイブレーカー */
  dirs.sort((a, b) =>
    ((a[0]-_sdx)**2 + (a[1]-_sdy)**2) - ((b[0]-_sdx)**2 + (b[1]-_sdy)**2)
  );
  const _selfLargeSanct = !!self && monsterBodySize(self) > 1 && sanctSet.size > 0;
  const _canEnterFn = tileFilter
    ? (x, y) => tileFilter(x, y)
    : (x, y) => canEnter(map, x, y, float, dg);
  /* fallbackNearest: 目標未到達時に最も目標に近いタイルへの第一歩を記録 */
  let _nearFx = null, _nearFy = null, _nearDist = Infinity;
  let steps = 0;
  while (qHead < queue.length && steps < maxDist * 50) {
    const cur = queue[qHead++];
    steps++;
    /* 到達不可能時フォールバック用: 目標に最も近いタイルを追跡 */
    if (fallbackNearest && cur.firstX !== null) {
      const _d = Math.max(Math.abs(cur.x - tx), Math.abs(cur.y - ty));
      if (_d < _nearDist) { _nearDist = _d; _nearFx = cur.firstX; _nearFy = cur.firstY; }
    }
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!_canEnterFn(nx, ny)) continue;
      const nk = nx + ny * MW;
      if (sanctSet.has(nk) && !(nx === tx && ny === ty)) continue;
      if (_selfLargeSanct && !(nx === tx && ny === ty) &&
          monsterBodyCells(self, nx, ny).some((c) => sanctSet.has(c.x + c.y * MW) && !(c.x === tx && c.y === ty))) continue;
      if (visited.has(nk)) continue;
      visited.add(nk);
      const fx = cur.firstX !== null ? cur.firstX : nx;
      const fy = cur.firstY !== null ? cur.firstY : ny;
      if (nx === tx && ny === ty) return { x: fx, y: fy };
      if (!monSet.has(nk)) {
        queue.push({ x: nx, y: ny, firstX: fx, firstY: fy });
      }
    }
  }
  /* 目標未到達: fallbackNearest が有効なら最近傍タイルへの第一歩を返す */
  if (fallbackNearest && _nearFx !== null) return { x: _nearFx, y: _nearFy };
  return null;
}

export function findRoom(rooms, x, y) {
  return (
    rooms?.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ||
    null
  );
}

function chebyshevDistance(a, b) {
  return monsterDistance(a, b);
}

function livePlayerClone(dg) {
  return dg?.monsters?.find((monster) => monster.isPlayerClone && monster.hp > 0) || null;
}

function isFleeingMonster(m) {
  return m?.subtype === "runner" ||
    (m?.subtype === "goldthief" && m._stolenFromPlayer) ||
    (m?.fleeingTurns || 0) > 0;
}

/** 分身がプレイヤー以上に近く、敵から認識できる位置にいるか。 */
function cloneIsPreferredTarget(m, dg, pl, clone) {
  if (!clone || !pl || clone === m) return false;
  /* ターゲット同士の距離で比較する。分身とプレイヤーが同じ距離なら分身を優先する。 */
  if (chebyshevDistance(m, clone) > chebyshevDistance(m, pl)) return false;
  if (chebyshevDistance(m, clone) <= 1) return true;
  const cloneRoom = findRoom(dg.rooms || [], clone.x, clone.y);
  const monsterRoom = findRoom(dg.rooms || [], m.x, m.y);
  if (cloneRoom && monsterRoom && cloneRoom.x === monsterRoom.x && cloneRoom.y === monsterRoom.y) return true;
  return chebyshevDistance(m, clone) <= 8 && hasLOS(dg.map, m.x, m.y, clone.x, clone.y);
}

/** 現在のAI状態でモンスターを引き寄せる、通常／祝福の囮または分身を返す。 */
function recognizedDecoyForMonster(m, dg, pl) {
  if (!m || !dg || !pl || inMagicSealRoom(m.x, m.y, dg) ||
      pl.x === m.x && pl.y === m.y) return null;
  const decoy = dg.pentacles?.find((pc) => pc.kind === "decoy" && !pc.cursed);
  if (decoy) {
    if (pl.x === decoy.x && pl.y === decoy.y) return null;
    if (decoy.blessed) return decoy;
    const decoyRoom = findRoom(dg.rooms || [], decoy.x, decoy.y);
    const monsterRoom = findRoom(dg.rooms || [], m.x, m.y);
    return decoyRoom && monsterRoom && decoyRoom.x === monsterRoom.x && decoyRoom.y === monsterRoom.y
      ? decoy
      : null;
  }
  if (isFleeingMonster(m)) return null;
  const clone = livePlayerClone(dg);
  return cloneIsPreferredTarget(m, dg, pl, clone) ? clone : null;
}

function attackPlayerClone(m, clone, dg, pl, ml, luFn) {
  const rawDamage = monScaleOutgoingDamage(m, Math.max(1, calcAtkDefDmg(m.atk || 1, clone.def || 0, { defWeight: 1 })));
  const res = applyDamageToMonster(clone, rawDamage, {
    isPhysical: true,
    skipBarrier: true,
    attacker: m,
    dungeon: dg,
    player: pl,
    messages: ml,
    killIfDead: true,
    luFn: luFn || null,
  });
  if (!res.blocked) {
    ml.push(`${m.name}が分身を攻撃！${res.damage}ダメージ！`);
  }
}

/** プレイヤーを通らずに囮へ到達できる経路があるか。 */
function hasOpenDecoyPath(m, dg, pl, decoy, float = false) {
  if (!decoy) return false;
  if (m.x === decoy.x && m.y === decoy.y) return true;
  const tileFilter = (x, y) =>
    (x === pl.x && y === pl.y) ? false : canEnter(dg.map, x, y, float, dg, monEffectiveWaterWalker(m));
  const maxDist = decoy.blessed ? 120 : 40;
  return !!bfsNext(
    dg.map, dg.monsters || [], m.x, m.y, decoy.x, decoy.y, m,
    maxDist, dg.pentacles, float, tileFilter, false, dg.rooms, dg,
  );
}

export function getOpenDirs(map, x, y, float = false, dg = null) {
  const res = [];
  const ds = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dx, dy] of ds) {
    const nx = x + dx,
      ny = y + dy;
    if (canEnter(map, nx, ny, float, dg))
      res.push({ x: dx, y: dy });
  }
  return res;
}

/** 部屋から廊下などへ出る出口マス（部屋外の歩行可能タイル） */
export function getRoomExits(map, room, dg = null, float = false, waterWalker = false) {
  if (!room) return [];
  const exits = [];
  const seen = new Set();
  const tryAdd = (ex, ey) => {
    if (!canEnter(map, ex, ey, float, dg, waterWalker)) return;
    const k = ex + ey * MW;
    if (seen.has(k)) return;
    seen.add(k);
    exits.push({ x: ex, y: ey });
  };
  for (let x = room.x; x < room.x + room.w; x++) {
    tryAdd(x, room.y - 1);
    tryAdd(x, room.y + room.h);
  }
  for (let y = room.y; y < room.y + room.h; y++) {
    tryAdd(room.x - 1, y);
    tryAdd(room.x + room.w, y);
  }
  return exits;
}

/* ===== 行商人の目的地巡回 ===== */
const MERCHANT_PATROL_DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

function merchantTargetIsFree(x, y, m, dg, pl) {
  if (!canEnter(dg.map, x, y, false, dg)) return false;
  if (pl && pl.x === x && pl.y === y) return false;
  if (!canPlaceMonsterBody(dg, m, x, y, pl)) return false;
  if (!inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some((pc) => pc.kind === "sanctuary" && pc.x === x && pc.y === y)) return false;
  return true;
}

function merchantRoomPoint(room, m, dg, pl) {
  if (!room) return null;
  const cx = room.cx ?? room.x + Math.floor((room.w - 1) / 2);
  const cy = room.cy ?? room.y + Math.floor((room.h - 1) / 2);
  const cells = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      cells.push({ x, y, distance: Math.abs(x - cx) + Math.abs(y - cy) });
    }
  }
  cells.sort((a, b) => a.distance - b.distance);
  return cells.find(({ x, y }) => merchantTargetIsFree(x, y, m, dg, pl)) || null;
}

function merchantFallbackPoint(m, dg, pl) {
  const candidates = [];
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      if (!merchantTargetIsFree(x, y, m, dg, pl)) continue;
      const distance = Math.abs(x - m.x) + Math.abs(y - m.y);
      const previous = m.lastPatrolTarget;
      const previousDistance = previous ? Math.abs(x - previous.x) + Math.abs(y - previous.y) : -1;
      candidates.push({ x, y, distance, previousDistance });
    }
  }
  candidates.sort((a, b) =>
    b.distance - a.distance || b.previousDistance - a.previousDistance || a.y - b.y || a.x - b.x
  );
  return candidates[0] || null;
}

/** 行商人が次に巡回する部屋・床を決める。部屋間の移動は必ず廊下経由のBFSになる。 */
export function chooseMerchantPatrolTarget(m, dg, pl) {
  const rooms = (dg.rooms || []).filter((room) => room && room.w > 0 && room.h > 0);
  const currentRoom = findRoom(rooms, m.x, m.y);
  const currentRoomIndex = currentRoom ? rooms.indexOf(currentRoom) : -1;
  const previousRoomIndex = Number.isInteger(m.merchantPatrolRoomIndex)
    ? m.merchantPatrolRoomIndex
    : currentRoomIndex;

  if (rooms.length > 1) {
    const start = previousRoomIndex >= 0 ? previousRoomIndex : 0;
    for (let offset = 1; offset <= rooms.length; offset++) {
      const roomIndex = (start + offset) % rooms.length;
      if (roomIndex === currentRoomIndex) continue;
      const point = merchantRoomPoint(rooms[roomIndex], m, dg, pl);
      if (!point) continue;
      m.merchantPatrolRoomIndex = roomIndex;
      return { ...point, roomIndex };
    }
  }

  /* 部屋が1つしかないフロアでは、その部屋の出口を往復して廊下にも出る。 */
  if (currentRoom) {
    const exits = getRoomExits(dg.map, currentRoom, dg).filter(({ x, y }) => merchantTargetIsFree(x, y, m, dg, pl));
    if (exits.length > 0) {
      const previous = m.lastPatrolTarget;
      exits.sort((a, b) => {
        const ad = previous ? Math.abs(a.x - previous.x) + Math.abs(a.y - previous.y) : 0;
        const bd = previous ? Math.abs(b.x - previous.x) + Math.abs(b.y - previous.y) : 0;
        return bd - ad || a.y - b.y || a.x - b.x;
      });
      return exits[0];
    }
  }

  /* 廊下しかないフロアや、特殊配置で部屋を目標にできない場合の決定的な遠距離巡回。 */
  return merchantFallbackPoint(m, dg, pl);
}

/** 行商人専用の4方向BFS。斜め抜けを許さず、部屋と廊下を自然に歩かせる。 */
function merchantBfsNext(m, dg, pl, target) {
  if (!target || (m.x === target.x && m.y === target.y)) return null;
  const occupied = new Set();
  for (const other of (dg.monsters || [])) {
    if (other === m || other.disguisedAsItem) continue;
    for (const cell of monsterBodyCells(other)) {
      occupied.add(cell.x + cell.y * MW);
    }
  }
  const queue = [{ x: m.x, y: m.y, first: null }];
  const visited = new Set([m.x + m.y * MW]);
  let head = 0;
  const dirs = [...MERCHANT_PATROL_DIRS].sort((a, b) =>
    (Math.abs(target.x - (m.x + a[0])) + Math.abs(target.y - (m.y + a[1]))) -
    (Math.abs(target.x - (m.x + b[0])) + Math.abs(target.y - (m.y + b[1])))
  );
  const canWalk = (x, y) => {
    if (!canEnter(dg.map, x, y, false, dg)) return false;
    if (pl && pl.x === x && pl.y === y) return false;
    if (occupied.has(x + y * MW)) return false;
    if (!inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some((pc) => pc.kind === "sanctuary" && pc.x === x && pc.y === y)) return false;
    return true;
  };
  while (head < queue.length) {
    const current = queue[head++];
    for (const [dx, dy] of dirs) {
      const x = current.x + dx;
      const y = current.y + dy;
      if (!canWalk(x, y)) continue;
      const key = x + y * MW;
      if (visited.has(key)) continue;
      visited.add(key);
      const first = current.first || { x, y };
      if (x === target.x && y === target.y) return first;
      queue.push({ x, y, first });
    }
  }
  return null;
}

/**
 * プレイヤーから逃げる1歩。
 * 同室なら出口へBFS（一時的に近づいても廊下へ出る）。
 * プレイヤー隣接は「隣接を避ける経路」「直近マスを避ける経路」を
 * 先に試し、どちらも無い場合だけ段階的に条件を緩める。
 * @returns {{x:number,y:number}|null}
 */
export function fleeFromPlayerStep(m, dg, pl, float = false, waterWalker = false) {
  if (!m || !dg || !pl) return null;
  const map = dg.map;
  const rooms = dg.rooms || [];
  const mons = dg.monsters || [];
  const isLargeSelf = monsterBodySize(m) > 1;
  const clone = livePlayerClone(dg);
  const threatDist2 = (x, y) => {
    const _playerDist = (x - pl.x) * (x - pl.x) + (y - pl.y) * (y - pl.y);
    if (!clone) return _playerDist;
    const _cloneDist = (x - clone.x) * (x - clone.x) + (y - clone.y) * (y - clone.y);
    return Math.min(_playerDist, _cloneDist);
  };
  const recent = new Set((m.posHistory || []).map(p => p.x + p.y * MW));
  const isThreatAdjacent = (x, y) =>
    Math.max(Math.abs(x - pl.x), Math.abs(y - pl.y)) <= 1 ||
    (clone && Math.max(Math.abs(x - clone.x), Math.abs(y - clone.y)) <= 1);
  const localDirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

  const makeFleeFilter = ({ avoidAdjacent, avoidRecent }) => (x, y) => {
    if (x === pl.x && y === pl.y) return false;
    if (clone && x === clone.x && y === clone.y) return false;
    if (avoidAdjacent && isThreatAdjacent(x, y)) return false;
    if (avoidRecent && recent.has(x + y * MW)) return false;
    if (isLargeSelf && !canPlaceMonsterBody(dg, m, x, y, pl)) return false;
    return canEnter(map, x, y, float, dg, waterWalker);
  };

  const tryGoal = (tx, ty, mode) => {
    if (tx == null || ty == null || (tx === m.x && ty === m.y)) return null;
    const next = bfsNext(
      map, mons, m.x, m.y, tx, ty, m, 60, dg.pentacles, float,
      makeFleeFilter(mode), true, rooms, dg,
    );
    if (!next) return null;
    if (next.x === pl.x && next.y === pl.y) return null;
    if (mode.avoidAdjacent && isThreatAdjacent(next.x, next.y)) return null;
    if (mode.avoidRecent && recent.has(next.x + next.y * MW)) return null;
    if (mons.some(o => o !== m && !o.disguisedAsItem && monsterOccupiesCell(o, next.x, next.y))) return null;
    if (isLargeSelf && !canPlaceMonsterBody(dg, m, next.x, next.y, pl)) return null;
    if (!canEnter(map, next.x, next.y, float, dg, waterWalker)) return null;
    return next;
  };

  const room = findRoom(rooms, m.x, m.y);
  const plRoom = findRoom(rooms, pl.x, pl.y);
  const exits = room && plRoom === room
    ? getRoomExits(map, room, dg, float, waterWalker).sort((a, b) => threatDist2(b.x, b.y) - threatDist2(a.x, a.y))
    : [];

  /* プレイヤーと別部屋の中心・隅・遠方サンプルを候補にする。 */
  const farGoals = [];
  for (const r of rooms) {
    if (plRoom && r === plRoom) continue;
    const cx = r.x + Math.floor(r.w / 2);
    const cy = r.y + Math.floor(r.h / 2);
    if (canEnter(map, cx, cy, float, dg, waterWalker)) farGoals.push({ x: cx, y: cy, score: threatDist2(cx, cy) });
    for (const [cx2, cy2] of [
      [r.x, r.y], [r.x + r.w - 1, r.y],
      [r.x, r.y + r.h - 1], [r.x + r.w - 1, r.y + r.h - 1],
    ]) {
      if (canEnter(map, cx2, cy2, float, dg, waterWalker)) farGoals.push({ x: cx2, y: cy2, score: threatDist2(cx2, cy2) });
    }
  }
  for (let i = 0; i < 30; i++) {
    const x = rng(1, MW - 2), y = rng(1, MH - 2);
    if (canEnter(map, x, y, float, dg, waterWalker)) farGoals.push({ x, y, score: threatDist2(x, y) });
  }
  farGoals.sort((a, b) => b.score - a.score);
  const uniqueFarGoals = [];
  const seenG = new Set();
  for (const g of farGoals) {
    const k = g.x + g.y * MW;
    if (seenG.has(k)) continue;
    seenG.add(k);
    uniqueFarGoals.push(g);
    if (uniqueFarGoals.length >= 10) break;
  }

  const localStep = (mode) => {
    const local = [];
    for (const [dx, dy] of localDirs) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!canEnter(map, nx, ny, float, dg, waterWalker)) continue;
      if (mons.some(o => o !== m && !o.disguisedAsItem && monsterOccupiesCell(o, nx, ny))) continue;
      if (isLargeSelf && !canPlaceMonsterBody(dg, m, nx, ny, pl)) continue;
      if (nx === pl.x && ny === pl.y) continue;
      if (clone && nx === clone.x && ny === clone.y) continue;
      if (mode.avoidAdjacent && isThreatAdjacent(nx, ny)) continue;
      if (mode.avoidRecent && recent.has(nx + ny * MW)) continue;
      if (!inMagicSealRoom(m.x, m.y, dg) &&
          monsterBodyOverlapsSanctuary(dg, m, nx, ny)) continue;
      local.push({ x: nx, y: ny, score: threatDist2(nx, ny) });
    }
    local.sort((a, b) => b.score - a.score);
    return local[0] ? { x: local[0].x, y: local[0].y } : null;
  };

  /* 隣接禁止・直近マス禁止 → 隣接禁止 → 直近マス禁止 → 最終手段 */
  for (const mode of [
    { avoidAdjacent: true, avoidRecent: true },
    { avoidAdjacent: true, avoidRecent: false },
    { avoidAdjacent: false, avoidRecent: true },
    { avoidAdjacent: false, avoidRecent: false },
  ]) {
    for (const ex of exits) {
      const next = tryGoal(ex.x, ex.y, mode);
      if (next) return next;
    }
    for (const goal of uniqueFarGoals) {
      const next = tryGoal(goal.x, goal.y, mode);
      if (next) return next;
    }
    const local = localStep(mode);
    if (local) return local;
  }
  return null;
}

/* ===== STRAIGHT-LINE CHECK ===== */
export function inStraightLine(x0, y0, x1, y1) {
  const adx = Math.abs(x1 - x0), ady = Math.abs(y1 - y0);
  return adx === 0 || ady === 0 || adx === ady;
}

/* 矢の落下位置を魔方陣のないマスに調整するヘルパー */
function _arrowBlocked(x, y, dg) {
  if (dg.map[y]?.[x] === T.WALL || dg.map[y]?.[x] === T.BWALL) return true;
  if (dg.map[y]?.[x] === T.SD || dg.map[y]?.[x] === T.SU) return true;
  if (dg.statues?.some(s => s.x === x && s.y === y)) return true;
  if (dg.bigboxes?.some(b => b.x === x && b.y === y)) return true;
  if (dg.pentacles?.some(pc => pc.x === x && pc.y === y)) return true;
  if (dg.items?.some(i => i.x === x && i.y === y)) return true;
  if (dg.traps?.some(t => t.x === x && t.y === y)) return true;
  if (dg.springs?.some(s => s.x === x && s.y === y)) return true;
  return false;
}
function safeArrowDrop(x, y, dg) {
  /* 落下先の探索順は標準のDRO（placeItemAtと同一）に合わせる。
     [0,0]の自マスから左・右・上・下、斜め、2マス先まで同順に探す。 */
  for (const [ddx, ddy] of DRO) {
    const nx = x + ddx, ny = y + ddy;
    if (!inBounds(nx, ny)) continue;
    if (!_arrowBlocked(nx, ny, dg)) return { x: nx, y: ny };
  }
  return null; /* 見つからなければ消滅 */
}

/* 落下位置が泉なら泉に落とし、そうでなければ床に置く。posがnullなら消滅 */
function _monDropWithSpring(pos, item, dg, ml, pl = null) {
  if (!pos) return;
  maybeDisguiseGeneratedItem(item, dg, pl);
  const spr = dg.springs?.find(s => s.x === pos.x && s.y === pos.y);
  if (spr) { soakItemIntoSpring(spr, { ...item, x: pos.x, y: pos.y }, ml, dg, null, pl); }
  else { dg.items.push({ ...item, x: pos.x, y: pos.y }); }
}

/* ===== MONSTER ARROW SHOT ===== */
function monsterShootArrow(m, dg, pl, ml, opts) {
  const _ammo = ensureMonsterProjectileAmmo(m);
  if (!_ammo || (Number(_ammo.count) || 0) <= 0) return false;
  _ammo.count--;
  /* レベル別矢の種類: lv1=矢, lv2=強矢, lv3=貫きの矢 */
  const _isPierce = !!_ammo.pierce;
  const _isStrong = !!_ammo.strong;
  const _makeAr = () => _isPierce ? makePiercingArrow(1) : _isStrong ? makeStrongArrow(1) : makeArrow(1);
  const _arName = _isPierce ? "貫きの矢" : _isStrong ? "強矢" : "矢";
  const _arColor = _isPierce ? "#ff8844" : _isStrong ? "#ffcc44" : "#d0a050";
  const _arAtkBonus = _isPierce ? 5 : _isStrong ? 8 : 3;
  if (!monEffectiveMagicImmune(m) && hasGravityPentacle(dg, m.x, m.y)) {
    ml.push(`${m.name}が${_arName}を放った！`);
    if (_isPierce) {
      ml.push(`しかし重力の魔方陣の力でそのまま足元に落ちて消滅した！`);
    } else {
      dropProjectileAtFeetByGravity(m, dg, _makeAr(), ml, pl, null, {
        killerMon: m,
        sourceIsPlayer: false,
        bbFn: opts?.bbFn || null,
        alreadyAnnounced: true,
      });
    }
    return true;
  }
  /* 矢落下：pierceなら消滅、それ以外は地面/泉に落とす */
  const _dropAr = (px, py, mlx) => {
    if (_isPierce) return;
    /* 遠投中は敵の弾も落下せず消滅する（プレイヤー側の遠投弾と同じ） */
    if (getFarcastMode(pl.x, pl.y, dg) === "farcast") return;
    const _d = safeArrowDrop(px, py, dg);
    _monDropWithSpring(_d, _makeAr(), dg, mlx, pl);
  };
  _resolveBolt(m, dg, pl, ml, null, {
    dx: Math.sign(pl.x - m.x), dy: Math.sign(pl.y - m.y),
    baseRange: 10,
    animColor: _arColor,
    fireMsg: `${m.name}が${_arName}を放った！`,
    boltName: _arName,
    deathCause: `${m.name}の${_arName}の攻撃で`,
    calcPlDmg: () => calcAtkDefDmg(m.atk + _arAtkBonus, calcPlayerDef(pl), { defWeight: 1.5 }),
    calcMonDmg: (mon) => Math.max(1, calcAtkDefDmg(m.atk + _arAtkBonus, mon.def || 0, { defWeight: 1 })),
    hitChance: 0.82,
    applyVulnPentacle: true,
    pierce: _isPierce,
    onMiss: (px, py, mlx) => {
      _dropAr(px, py, mlx);
      /* 落下点が罠の場合はプレイヤーに罠発動 */
      if (px === pl.x && py === pl.y) {
        const _trap = dg.traps?.find(t => t.x === px && t.y === py);
        if (_trap && opts.fireTrapFn) opts.fireTrapFn(_trap, pl, dg, mlx);
      }
    },
    onMonHit: (mon, mlx) => {
      if (absorbProjectileIntoMonster(mon, _makeAr(), dg, pl, mlx, null, {
        bbFn: opts.bbFn,
        killerMon: m,
        sourceIsPlayer: false,
        messagePrefix: `${m.name}の`,
      })) {
        return "consumed";
      }
      const rawDmg = monScaleOutgoingDamage(m, Math.max(1, calcAtkDefDmg(m.atk + _arAtkBonus, mon.def || 0, { defWeight: 1 })));
      const res = applyDamageToMonster(mon, rawDmg, {
        isPhysical: true,
        attacker: m,
        dungeon: dg,
        player: pl,
        messages: mlx,
        killIfDead: true,
      });
      if (!res.blocked) {
        mlx.push(`${m.name}の${_arName}が${mon.name}に命中！${res.damage}ダメージ！`);
      }
    },
    onBigbox: (bb, lx, ly, mlx) => {
      mlx.push(`${m.name}の${_arName}が${bb.name}に当たった。`);
      if (opts.bbFn) opts.bbFn(bb, _makeAr(), dg, mlx, { killerMon: m, sourceIsPlayer: false, fireTrapFn: opts.fireTrapFn });
      else { const _arDrop = { ..._makeAr(), x: lx, y: ly }; maybeDisguiseGeneratedItem(_arDrop, dg, pl); dg.items.push(_arDrop); }
    },
    onSpring: (spr, lx, ly, mlx) => {
      mlx.push(`${m.name}の${_arName}が泉に落ちた！`);
      const _arSpring = { ..._makeAr(), x: lx, y: ly }; maybeDisguiseGeneratedItem(_arSpring, dg, pl); soakItemIntoSpring(spr, _arSpring, mlx, dg, null, pl);
    },
    onWallStop: _dropAr,
    onFlyOff: _dropAr,
  });
}

/* ===== ゴゴペンの帯電毛玉投射 ===== */
function monsterThrowChargedFuzzball(m, dg, pl, ml, luFn) {
  _resolveBolt(m, dg, pl, ml, luFn, {
    dx: Math.sign(pl.x - m.x),
    dy: Math.sign(pl.y - m.y),
    baseRange: 10,
    animColor: "#66ddff",
    fireMsg: `${m.name}が帯電毛玉を投げつけてきた！`,
    boltName: "帯電毛玉",
    hitChance: 0.82,
    /* 帯電毛玉はダメージを与えず、命中時だけインベントリへ入る */
    customPlHit: (mlx) => {
      pushChargedFuzzball(m, pl, mlx, `${m.name}の帯電毛玉が命中！アイテム欄に押し付けられた！`);
    },
    onMonHit: (mon, mlx) => {
      mlx.push(`${m.name}の帯電毛玉が${mon.name}に当たって消えた。`);
    },
  });
}

/* ===== MONSTER STONE THROW (ワッカ) — 放物線で敵や床オブジェクトを越えるホーミング投げ ===== */
function monsterThrowStone(m, dg, pl, ml, opts = {}) {
  const ammo = ensureMonsterProjectileAmmo(m);
  if (!ammo || (Number(ammo.count) || 0) <= 0) return false;
  ammo.count--;
  const isMagic = !!ammo.magicStone;
  if (!monEffectiveMagicImmune(m) && hasGravityPentacle(dg, m.x, m.y)) {
    const _stItem = ammo.rightStone ? makeRightStone(1) : isMagic ? makeMagicStone(1) : makeStone(1);
    ml.push(`${m.name}が${_stItem.name}を投げた！`);
    dropProjectileAtFeetByGravity(m, dg, _stItem, ml, pl, null, {
      killerMon: m,
      sourceIsPlayer: false,
      bbFn: opts?.bbFn || null,
      alreadyAnnounced: true,
    });
    return true;
  }
  if (ammo.rightStone) {
    ml.push(`${m.name}が右を投げた！`);
    throwItemAlongLine(m, dg, makeRightStone(1), 1, 0, 3, ml, pl, null, {
      killerMon: m,
      hitChance: 0.82,
      calcPlDmg: () => {
        const attack = m.atk + 3;
        const defense = calcPlayerDef(pl);
        return calcAtkDefDmg(attack, defense, { defWeight: 1.5 });
      },
      plHitMsg: (dmg) => `${m.name}の右が命中！${playerHpEffectLabel(pl, dmg)}！`,
      deathCausePhrase: `${m.name}の右投げで`,
      animColor: "#aaaaaa",
      bbFn: opts.bbFn,
    });
    return true;
  }
  const hitChance = 0.82;
  const stoneName = isMagic ? "魔法の石" : "石";
  const dropStone = () => isMagic ? makeMagicStone(1) : makeStone(1);
  const color = isMagic ? "#cc88ff" : "#aaaaaa";
  /* 本来の着弾点＝投げた瞬間のプレイヤー位置（ここで風があれば曲がる） */
  const aimX = pl.x, aimY = pl.y;
  const windAtAim = getWindAt(dg, aimX, aimY);
  ml.push(`${m.name}が${stoneName}を投げた！`);

  const dropMissedStoneAtPlayer = () => {
    /* 遠投中は敵の投げ物も落下せず消滅する */
    if (getFarcastMode(pl.x, pl.y, dg) === "farcast") return;
    const x = pl.x, y = pl.y;
    const stone = dropStone();
    /* 直撃を免れた石は足元へ落とし、そこにある床効果へ渡す。 */
    if (dg.traps?.some(t => t.x === x && t.y === y)) {
      placeItemAt(dg, x, y, stone, ml, new Set(), 0, pl, x, y);
      return;
    }
    const spring = dg.springs?.find(s => s.x === x && s.y === y);
    if (spring) {
      soakItemIntoSpring(spring, { ...stone, x, y }, ml, dg, null, pl);
      return;
    }
    const bigbox = dg.bigboxes?.find(b => b.x === x && b.y === y);
    if (bigbox) {
      if (opts.bbFn) {
        opts.bbFn(bigbox, stone, dg, ml, { killerMon: m, sourceIsPlayer: false });
      } else {
        (bigbox.contents ||= []).push(stone);
        ml.push(`${stoneName}が${bigbox.name || "大箱"}に入った。`);
      }
      return;
    }
    placeItemAt(dg, x, y, stone, ml, new Set(), 0, pl, x, y);
  };

  const _hitPlayer = () => {
    const _stDodgePcMode = getDodgePentacleMode(dg, pl.x, pl.y);
    if (_stDodgePcMode === "dodge") {
      ml.push(`みかわしの魔方陣の加護で${m.name}の${stoneName}をかわした！${stoneName}が落ちた。`);
      dropMissedStoneAtPlayer();
      return;
    }
    const _stSanc = !inMagicSealRoom(pl.x, pl.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.blessed && pc.x === pl.x && pc.y === pl.y);
    if (_stSanc) {
      dropMissedStoneAtPlayer();
      ml.push(`祝福された聖域の加護が${m.name}の${stoneName}を防いだ！${stoneName}が落ちた。`);
      return;
    }
    const dodged = _stDodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && rollArmorDodge(pl);
    if (dodged) {
      ml.push(`${stoneName}をひらりとかわした！${stoneName}が落ちた。`);
      dropMissedStoneAtPlayer();
      return;
    }
    if (_stDodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) &&
        (pl.oliveEvasionTurns || 0) > 0 && Math.random() < 0.15) {
      ml.push(`オリーブオイルの力で${stoneName}をするりとかわした！${stoneName}が落ちた。`);
      dropMissedStoneAtPlayer();
      return;
    }
    const miss = _stDodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && Math.random() >= hitChance;
    if (miss) {
      ml.push(`${stoneName}は外れた！${stoneName}が足元に落ちた。`);
      dropMissedStoneAtPlayer();
      return;
    }
    if (consumeBarrier(pl, ml)) {
      dropMissedStoneAtPlayer();
      return;
    }
    const _stVulnPc = findVulnPentacle(dg, pl.x, pl.y);
    const _stBonus = isMagic ? 5 : 3;
    const _stAp = m.atk + _stBonus;
    const _stPdef = calcPlayerDef(pl);
    let dmg = calcAtkDefDmg(_stAp, _stPdef, { defWeight: 1.5 });
    if (_stVulnPc) dmg = _stVulnPc.cursed ? Math.max(1, Math.floor(dmg / 2)) : dmg * (_stVulnPc.blessed ? 4 : 2);
    dmg = monScaleOutgoingDamage(m, dmg);
    pl.deathCause = `${m.name}の石投げで`;
    pl.hp -= dmg;
    ml.push(`${m.name}の${stoneName}が命中！${playerHpEffectLabel(pl, dmg)}！`);
    interruptPlayerSleep(pl, ml);
    weakenOrClearParalysis(pl, ml);
  };

  let fdx = Math.sign(pl.x - m.x), fdy = Math.sign(pl.y - m.y);
  if (fdx === 0 && fdy === 0) fdy = 1;
  let cx = m.x, cy = m.y, lx = m.x, ly = m.y;
  let deflected = false;
  let windMsg = false;
  const path = [{ x: m.x, y: m.y }];
  const maxSteps = MW + MH;
  const pushStoneArcAnim = (toX = lx, toY = ly) => {
    if (path.length <= 1) return;
    pushAnim({
      type: "monProjectile",
      fromX: m.x,
      fromY: m.y,
      toX,
      toY,
      color,
      path: [...path],
      flightArc: true,
      flightArcHeight: 0.9,
    });
  };

  for (let d = 1; d <= maxSteps; d++) {
    if (!deflected) {
      /* ホーミング：毎マスプレイヤーへ向きを更新（途中の風は無視） */
      fdx = Math.sign(pl.x - cx);
      fdy = Math.sign(pl.y - cy);
      if (fdx === 0 && fdy === 0) {
        /* 同一マス＝既に重なっている扱いで命中処理 */
        _hitPlayer();
        pushStoneArcAnim(cx, cy);
        return;
      }
    }
    const tx = cx + fdx, ty = cy + fdy;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH || dg.map[ty]?.[tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL) {
      if (getFarcastMode(pl.x, pl.y, dg) === "farcast") {
        ml.push(`${stoneName}は壁に当たって消えた。`);
      } else {
        const _sd = safeArrowDrop(lx, ly, dg);
        _monDropWithSpring(_sd, dropStone(), dg, ml, pl);
        ml.push(`${stoneName}は壁に当たって落ちた。`);
      }
      pushStoneArcAnim(lx, ly);
      return;
    }
    cx = tx; cy = ty; lx = tx; ly = ty;
    path.push({ x: tx, y: ty });

    /* 自分に戻った */
    if (tx === m.x && ty === m.y) {
      pushStoneArcAnim(tx, ty);
      if (consumeBarrier(m, ml)) return;
      const _stBonus = isMagic ? 5 : 3;
      const dmg = monScaleOutgoingDamage(m, calcAtkDefDmg(m.atk + _stBonus, m.def || 0, { defWeight: 1 }));
      m.hp -= dmg;
      ml.push(`風に煽られた${stoneName}が${m.name}自身に当たった！${dmg}ダメージ！`);
      if (m.hp <= 0) killMonster(m, dg, pl, ml, null, false, m);
      return;
    }

    const _stoneInterceptMon = dg.monsters?.find((monster) => monster !== m && monsterOccupiesCell(monster, tx, ty));
    if (_stoneInterceptMon &&
        (_stoneInterceptMon.baseKind === "synthmonster" || _stoneInterceptMon.baseKind === "gelcube") &&
        getFarcastMode(pl.x, pl.y, dg) !== "farcast" &&
        absorbProjectileIntoMonster(_stoneInterceptMon, dropStone(), dg, pl, ml, null, {
      bbFn: opts.bbFn,
      killerMon: m,
      sourceIsPlayer: false,
      messagePrefix: `${m.name}の`,
    })) {
      pushStoneArcAnim(tx, ty);
      return;
    }

    /* 本来の着弾点に風がある → 以降は風向きに直進（ホーミング終了） */
    if (!deflected && windAtAim && tx === aimX && ty === aimY) {
      const wdx = windAtAim.dx, wdy = windAtAim.dy;
      if (wdx !== fdx || wdy !== fdy) {
        fdx = wdx; fdy = wdy;
        deflected = true;
        if (!windMsg) { ml.push("風穴の風が石の軌道を変えた！"); windMsg = true; }
        /* プレイヤーが着弾点にいれば風より先に命中 */
        if (tx === pl.x && ty === pl.y) {
          _hitPlayer();
          pushStoneArcAnim(tx, ty);
          return;
        }
        continue;
      }
    }

    /* プレイヤー命中（ホーミング中／偏向後） */
    if (tx === pl.x && ty === pl.y) {
      _hitPlayer();
      pushStoneArcAnim(tx, ty);
      return;
    }

    /* 偏向後は一定距離で落下（無限飛行防止） */
    if (deflected && d > Math.max(Math.abs(aimX - m.x), Math.abs(aimY - m.y)) + 8) break;
  }

  const _sd = safeArrowDrop(lx, ly, dg);
  _monDropWithSpring(_sd, dropStone(), dg, ml, pl);
  ml.push(`${stoneName}はどこかへ落ちた。`);
  pushStoneArcAnim(lx, ly);
}

/* ===== わてり：水鉄砲攻撃 ===== */
export function monsterShootWaterGun(m, dg, pl, ml, luFn = null, originOverride = null) {
  const origin = originOverride || { x: m.x, y: m.y };
  const adx = pl.x - origin.x, ady = pl.y - origin.y;
  let dx = Math.sign(adx), dy = Math.sign(ady);
  const maxDist = 8;
  ml.push(`${m.name}が水鉄砲を撃った！`);
  pushMonsterBoltAnim(origin.x, origin.y, dx, dy, dg, pl, "#20c0ff", { wind: true, range: maxDist });
  const miss = Math.random() < 0.18;
  /* みかわしの魔方陣（プレイヤーマス到達時に判定） */
  const _wDodgePcMode = getDodgePentacleMode(dg, pl.x, pl.y);
  let _wgX = origin.x, _wgY = origin.y, _windMsg = false;
  for (let d = 1; d <= maxDist; d++) {
    const _st = stepProjectile(dg, _wgX, _wgY, dx, dy, { wind: true });
    if (_st.bent && !_windMsg) { ml.push("風穴の風が水鉄砲を曲げた！"); _windMsg = true; }
    dx = _st.dx; dy = _st.dy;
    const tx = _st.x, ty = _st.y;
    _wgX = tx; _wgY = ty;
    if (tx < 0 || tx >= MW || ty < 0 || ty >= MH ||
        dg.map[ty]?.[tx] === T.WALL || dg.map[ty]?.[tx] === T.BWALL) return;
    if (statueAt(dg, tx, ty)) {
      ml.push(`${m.name}の水鉄砲が石像に命中！`);
      hitStatueWithAction(dg, tx, ty, pl, ml, null, pl?.depth, {
        breaks: true,
        itemDeps: getFixtureItemDeps(),
      });
      return;
    }
    /* 射線上の魔方陣を消す */
    const _wgPcIdx = dg.pentacles ? dg.pentacles.findIndex(pc => pc.x === tx && pc.y === ty) : -1;
    if (_wgPcIdx >= 0) {
      const _wgPc = dg.pentacles[_wgPcIdx];
      dg.pentacles.splice(_wgPcIdx, 1);
      ml.push(`水鉄砲が${_wgPc.name}を消し去った！`);
    }
    /* 途中のモンスター（または風で戻った自分自身）に当たった場合 */
    const hitMon = dg.monsters.find(o => (d > 1 || o !== m) && !o.disguisedAsItem && monsterOccupiesCell(o, tx, ty));
    if (hitMon) {
      if (monSubmergesProjectiles(hitMon)) {
        ml.push(`${hitMon.name}が潜って水鉄砲をかわした！`);
        continue;
      }
      const _wgWater = hitMon.waterOnly || monEffectiveWaterWalker(hitMon);
      if (_wgWater) {
        if (consumeBarrier(hitMon, ml)) return;
        /* 水属性モンスターは回復 */
        const heal = Math.max(1, Math.floor(m.atk * 0.8) + rng(-1, 1));
        hitMon.hp = Math.min(hitMon.maxHp, hitMon.hp + heal);
        ml.push(`${m.name}の水鉄砲が${hitMon.name}に命中！${heal}HP回復した！`);
      } else {
        const rawDmg = Math.max(1, Math.floor(m.atk * 0.8) + rng(-1, 1));
        const res = applyDamageToMonster(hitMon, rawDmg, {
          isPhysical: true,
          attacker: m,
          dungeon: dg,
          player: pl,
          messages: ml,
          killIfDead: true,
          luFn: luFn || null,
        });
        if (res.blocked) return;
        ml.push(`${m.name}の水鉄砲が${hitMon.name}に命中！${res.damage}ダメージ！`);
      }
      if (hitMon.hp > 0) applySoakedStatusToMonster(hitMon, ml);
      return;
    }
    if (tx === pl.x && ty === pl.y) {
      if (_wDodgePcMode === "dodge") {
        ml.push(`みかわしの魔方陣の加護で${m.name}の水鉄砲をかわした！`);
        return;
      }
      if (_wDodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && rollArmorDodge(pl)) {
        ml.push("水鉄砲をひらりとかわした！");
        return;
      }
      if (_wDodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && (pl.oliveEvasionTurns || 0) > 0 && Math.random() < 0.15) {
        ml.push("オリーブオイルの力で水鉄砲をするりとかわした！");
        return;
      }
      if (_wDodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && miss) {
        ml.push(`${m.name}の水鉄砲は外れた！`);
        return;
      }
      if (consumeBarrier(pl, ml)) return;
      const _wVulnPc = findVulnPentacle(dg, pl.x, pl.y);
      let dmg = Math.max(1, Math.floor(m.atk * 0.8) + rng(-1, 1));
      if (_wVulnPc) dmg = _wVulnPc.cursed ? Math.max(1, Math.floor(dmg / 2)) : dmg * (_wVulnPc.blessed ? 4 : 2);
      dmg = reduceWaterDamage(dmg, pl);
      pl.deathCause = `${m.name}の水鉄砲で`;
      pl.hp -= dmg;
      ml.push(`${m.name}の水鉄砲が命中！${playerHpEffectLabel(pl, dmg)}！${waterResistDamageLabel(pl)}`);
      interruptPlayerSleep(pl, ml);
      weakenOrClearParalysis(pl, ml);
      /* ずぶ濡れ＋所持品への水影響（耐水で無効） */
      if (!hasWaterProof(pl)) {
        applySoakedStatus(pl, ml);
        applyWaterGunToInventory(pl, ml, null, dg);
      } else {
        ml.push("防具が水を弾いた！(耐水)");
      }
      /* Lv2以上：追加で食料腐敗 or 武器錆（耐水では防がない＝物理的劣化） */
      const _wLvl = m.monLevel || 1;
      if (_wLvl >= 2 && Math.random() < MONSTER_SPECIAL_RATE.ranged && !hasWaterProof(pl)) {
        const _foods = pl.inventory.filter(i => i.type === "food" && (!i.rotten || i.yabai) && !isItemProtected(i));
        const _canDegrade = pl.weapon && !hasAbility(pl.weapon, "no_degrade");
        if (_foods.length > 0 && (_canDegrade ? Math.random() < 0.6 : true)) {
          const _tf = pick(_foods);
          if (revealHitokuibakoOnItemChange(dg, _tf, pl, ml)) return;
          if (crumbleYabaiFood(_tf, "水", ml)) {
            pl.inventory = pl.inventory.filter(item => item !== _tf);
            return;
          }
          const _rotResult = rotFood(_tf);
          if (_rotResult === "restored") ml.push(`水びたしになって${resolveItemName(_tf)}の焦げが取れた！`);
          else if (_rotResult === "yabai") ml.push(`水びたしになって${resolveItemName(_tf)}がヤバイことになった！`);
          else ml.push(`水びたしになって${resolveItemName(_tf)}が腐ってしまった！`);
        } else if (_canDegrade) {
          if (pl.weapon._hitokuibako
            && revealHitokuibakoOnItemChange(dg, pl.weapon, pl, ml)) return;
          const _op = pl.weapon.plus || 0;
          pl.weapon.plus = _op - 1;
          ml.push(`水びたしになって${pl.weapon.name}が錆びた！${formatEquipmentPlusChange(pl.weapon, _op, pl.weapon.plus)}`);
        }
      }
      return;
    }
  }
}

/* ===== MONSTER AI ===== */
/* 重力ゾーンで罠を踏む処理 */
function _checkGravityTrap(m, dg, pl, ml, luFn, bbFn = null) {
  if (!hasGravityPentacle(dg, m.x, m.y)) return;
  const trap = dg.traps?.find(t => t.x === m.x && t.y === m.y);
  if (!trap) return;
  trap.revealed = true;
  trackTrap(trap);
  ml.push(`重力の力で${m.name}が${trap.name}を踏んだ！`);
  const result = fireTrapItem(
    trap,
    { name: "重力の力", type: "misc", x: m.x, y: m.y, _ephemeralTrapTrigger: true },
    dg,
    m.x,
    m.y,
    ml,
    new Set(),
    pl,
    it => it.name,
    luFn,
    null,
    bbFn,
  );
  if (result !== "already_activated" && result !== "time_stopped" && trap.effect !== "explode") {
    maybeBreakTrapAfterStep(trap, dg, ml, { fromStep: true, p: pl });
  }
}

/* ===== 直線飛翔の共通処理（物理弾道専用・魔法弾には使わない）=====
 * 第1引数 m: 射手（モンスターまたはプレイヤー）。プレイヤーの場合は isPlayerShooter:true を指定
 * 遠投の魔方陣: farcast→射程∞+壁貫通+貫通, cursed→射程1
 * みかわしの魔方陣: モンスター射手なら発射前に不発、プレイヤー射手では適用しない
 * みかわしの服: モンスター射手のみ、プレイヤー座標で25%回避
 * hitChance: プレイヤー命中時の命中判定（モンスター射手用、1.0=必中、0.82=矢、0.82=水鉄砲 など）
 * onMiss(px, py, ml): 回避/不発/外れ時のコールバック（矢などの弾薬を地面に落とす処理）
 * applyVulnPentacle: 脆弱の魔方陣のダメージ補正をプレイヤー命中時に適用するか
 * pierce: trueなら壁・敵・プレイヤー・大箱・泉を貫通して飛び続ける（farcastと同等の挙動）
 * reflectorRange: reflector反射時の最大飛距離（デフォルト20）
 * onReflectedMonHit(mon, ml, x, y, reflector, dx, dy): 反射後の敵命中を専用処理へ渡す。
 *   指定時は通常弾ダメージとonFlyOffを適用しない（薬・杖・壺などの共通投擲用）。
 * monsterMissMessage(mon): 専用の敵回避判定。外れた場合はメッセージを返す。
 * onMonsterMiss(mon, x, y, ml): 外れた矢をその場に落とした時は true を返して飛翔を止める。
 * onMonsterBarrier(mon, x, y): 敵のバリアで止まった弾を処理する。省略時はonFlyOffを使う。
 * customPlHit(ml, isReflected, reflectorMon): プレイヤー命中時のカスタム処理。指定するとデフォルトの
 *   ダメージ計算・deathCause・メッセージ・sleep解除をスキップして全てカスタム実装に委ねる。
 *   壺投げで割れて中身散乱、杖の効果発動など、ダメージ以外の処理を行いたい場合に使う。
 * onBigbox(bb, lx, ly, ml, prevX, prevY): 大箱命中時のコールバック。直前のマスも渡す。
 *   未指定なら大箱を素通り（シオン銃弾など、アイテムでない弾向け）。
 *   pierce/farcastでない場合はbigboxで弾道終了（onBigbox指定時のみ）。
 * onGacha(machine, lx, ly, ml): ガチャマシーン命中時のコールバック。
 *   指定時は大箱と同様に弾道を止める。
 * onSpring(spr, lx, ly, ml): 泉命中時のコールバック（矢を泉に沈める等）。
 *   未指定なら泉を素通り。pierce/farcastでない場合はspringで弾道終了（onSpring指定時のみ）。
 * onTrap(trap, lx, ly, ml) => string|undefined: 罠命中時のコールバック（押し出されアイテムが罠を踏む等）。
 *   未指定なら罠を素通り。"destroyed"を返すとアイテム消滅、それ以外は弾道はそこで終了。
  * onStatue(statue, lx, ly, ml): 物理弾が石像に命中した時のコールバック。
  * onSelfHit(mon, lx, ly, ml): 風などで敵の飛び道具が射手自身に命中した時のコールバック。
  * onEnemyProjectileHit(projectile, lx, ly, ml): プレイヤーの弾が敵の誘導弾に命中した時のコールバック。
 * onWallStop(lx, ly, ml): pierce/farcast以外で壁にぶつかって止まった時のコールバック
 * onFlyOff(lx, ly, ml, details): 飛翔終了時のコールバック。反射後の壁衝突では details.hitWall を渡す。
 * isPlayerShooter: プレイヤーが射手の場合true（mにplを渡す）。dodge魔方陣の早期returnをスキップ、
 *   プレイヤー軌道アニメを使用、デフォルトメッセージから射手名プレフィクスを除去、
 *   モンスター撃破時のkillerMonをnullにして経験値加算する。
 */
export function _resolveBolt(m, dg, pl, ml, luFn, opts) {
  let {
    dx, dy,
    origin = null,
    baseRange = 19,
    animColor = "#aaaaaa",
    fireMsg = null,
    boltName = "弾",
    deathCause = null,
    calcPlDmg = () => Math.max(1, m.atk - Math.floor(calcPlayerDef(pl) / 2) + rng(-3, 3)),
    calcMonDmg = (mon) => Math.max(1, m.atk - Math.floor((mon.def || 0) / 2) + rng(-2, 2)),
    ignorePoisonScale = false,
    onPlHit = null,
    onMonHit = null,
    monsterMissMessage = null,
    onMonsterMiss = null,
    onMonsterBarrier = null,
    onReflectedMonHit = null,
    onMiss = null,
    onBigbox = null,
    onGacha = null,
    onSpring = null,
    onTrap = null,
    onStatue = null,
    onSelfHit = null,
    onEnemyProjectileHit = null,
    onWallStop = null,
    onFlyOff = null,
    deferredStatueSpawns = null,
    hitChance = 1.0,
    applyVulnPentacle = false,
    wind = true,
    pierce = false,
    terminalOnly = false,
    isPlayerShooter = false,
    farcastMode = null,
    reflectorRange = 20,
    customPlHit = null,
    homingTarget = null,
    bypassDodgemole = false,
    skipProjectileAnim = false,
    startX = null,
    startY = null,
  } = opts;
  /* 風穴で方向が変わるため let で保持（opts から分割代入した dx,dy） */
  dx = Math.sign(dx || 0);
  dy = Math.sign(dy || 0);
  if (dx === 0 && dy === 0) dy = 1;

  const _shooterPrefix = isPlayerShooter ? "" : `${m.name}の`;
  const _killerMon = isPlayerShooter ? null : m;

  const _fcMode = farcastMode ?? getFarcastMode(pl.x, pl.y, dg);
  const _isFc = !terminalOnly && _fcMode === "farcast";
  const _isCursedFc = !terminalOnly && _fcMode === "cursed";
  const _passthrough = !terminalOnly && (_isFc || pierce);
  const maxRange = terminalOnly ? baseRange : _isCursedFc ? 1 : _isFc ? FARCAST_RANGE : pierce ? 50 : baseRange;

  const _dodgePcMode = getDodgePentacleMode(dg, pl.x, pl.y);

  if (fireMsg) ml.push(fireMsg);
  /* 魔法の石式ホーミング：壁や途中の対象を無視して指定敵へ直撃させる。 */
  if (homingTarget) {
    const _homingMon = dg.monsters?.find(mn =>
      mn === homingTarget && !mn.disguisedAsItem && (mn.hp ?? 1) > 0
    );
    if (!_homingMon) {
      if (onFlyOff) onFlyOff(m.x, m.y, ml);
      return;
    }
    if (!skipProjectileAnim) {
      pushAnim({
        type: isPlayerShooter ? "projectile" : "monProjectile",
        fromX: m.x,
        fromY: m.y,
        toX: _homingMon.x,
        toY: _homingMon.y,
        color: animColor,
      });
    }
    if (monSubmergesProjectiles(_homingMon) && !bypassDodgemole) {
      ml.push(`${_homingMon.name}が潜って${boltName}をかわした！`);
      return;
    }
    if (onMonHit) {
      onMonHit(_homingMon, ml, _homingMon.x, _homingMon.y, _homingMon.x, _homingMon.y);
    } else {
      const rawDmg = ignorePoisonScale ? calcMonDmg(_homingMon) : monScaleOutgoingDamage(m, calcMonDmg(_homingMon));
      const res = applyDamageToMonster(_homingMon, rawDmg, {
        isPhysical: true,
        attacker: _killerMon,
        dungeon: dg,
        player: pl,
        messages: ml,
        killIfDead: true,
        luFn: luFn || null,
      });
      if (!res.blocked) {
        ml.push(`${_shooterPrefix}${boltName}が${_homingMon.name}に命中！${res.damage}ダメージ！`);
      }
    }
    return;
  }
  /* 矢・石など物理弾：風で曲がる */
  const animOpts = {
    wind,
    range: maxRange,
    passThrough: _passthrough,
    terminalOnly,
    passThroughDodgemole: true,
    stopAtBigbox: !!onBigbox,
    stopAtSpring: !!onSpring,
    stopAtGacha: !!onGacha,
  };
  if (!skipProjectileAnim) {
    if (isPlayerShooter) pushBoltAnim(m.x, m.y, dx, dy, dg, animColor, animOpts);
    else pushMonsterBoltAnim(m.x, m.y, dx, dy, dg, pl, animColor, animOpts);
  }

  let _plHit = false;
  let _lx = m.x, _ly = m.y;
  let _cx = startX ?? m.x, _cy = startY ?? m.y; /* 風で曲がるため現在位置を積算。startX/startY は大型ボスの体セルなど発射起点の上書き用 */
  let _windAnnounced = false;
  for (let _d = 1; _d <= maxRange; _d++) {
    /* 風穴：現在マス／進入先で進行方向を上書きしてから1マス進む */
    const _step = stepProjectile(dg, _cx, _cy, dx, dy, { wind });
    if (_step.bent) {
      dx = _step.dx; dy = _step.dy;
      if (!_windAnnounced) { ml.push("風穴の風が飛び道具を曲げた！"); _windAnnounced = true; }
    } else {
      dx = _step.dx; dy = _step.dy;
    }
    const _tx = _step.x, _ty = _step.y;
    if (_tx < 0 || _tx >= MW || _ty < 0 || _ty >= MH) break;
    const _tile = dg.map[_ty]?.[_tx];
    if (_tile === T.WALL || _tile === T.BWALL) {
      if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
      if (onWallStop) onWallStop(_lx, _ly, ml);
      return;
    }
    /* 右の石は指定終点まで途中の生物・物体を飛び越えて、終点だけで判定する。 */
    if (terminalOnly && _d < maxRange) {
      _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty;
      continue;
    }
    if (isPlayerShooter) {
      const _enemyProjectile = destroyEnemyHomingProjectileAt(dg, _tx, _ty, ml, boltName);
      if (_enemyProjectile) {
        onEnemyProjectileHit?.(_enemyProjectile, _tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
        return;
      }
    }
    /* 石像：物理弾は破壊 */
    const _statue = statueAt(dg, _tx, _ty);
    if (_statue) {
      hitStatueWithAction(dg, _tx, _ty, pl, ml, luFn, pl?.depth, {
        breaks: true,
        itemDeps: getFixtureItemDeps(),
        deferredStatueSpawns,
      });
      if (onStatue) onStatue(_statue, _tx, _ty, ml);
      if (!_passthrough) return;
    }

    /* 風で曲がって射手（敵）自身に戻った */
    if (!isPlayerShooter && m.hp != null && _tx === m.x && _ty === m.y) {
      if (!consumeBarrier(m, ml)) {
        const _selfDmg = ignorePoisonScale ? calcMonDmg(m) : monScaleOutgoingDamage(m, calcMonDmg(m));
        m.hp -= _selfDmg;
        ml.push(`風に煽られた${boltName}が${m.name}自身に当たった！${_selfDmg}ダメージ！`);
        if (m.hp <= 0) killMonster(m, dg, pl, ml, luFn, false, m);
        if (onSelfHit) onSelfHit(m, _tx, _ty, ml);
      }
      if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
      return;
    }

    /* プレイヤー命中：敵の弾、または風で曲がって戻った自弾（_d>=1 で自分マス） */
    if (_tx === pl.x && _ty === pl.y && !_plHit) {
      _plHit = true;
      if (isPlayerShooter) {
        if (!customPlHit && consumeBarrier(pl, ml)) {
          if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
          return;
        }
        weakenOrClearParalysis(pl, ml);
        if (customPlHit) {
          customPlHit(ml, false, null);
        } else {
          let _sdmg = calcPlDmg();
          pl.hp -= _sdmg;
          pl.deathCause = deathCause ?? "風に煽られた飛び道具で";
          ml.push(`風に煽られた${boltName}が自分に当たった！${playerHpEffectLabel(pl, _sdmg)}！`);
        }
        if (onPlHit) onPlHit(ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
      // 本人への到達時だけ回避する。味方への投擲や途中の衝突は妨げない。
      if (m.hp != null && _dodgePcMode === "dodge") {
        ml.push(`${m.name}が発射したが、みかわしの魔方陣の加護で${boltName}をかわした！`);
        if (onMiss) onMiss(_tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
        return;
      }
      const _armDodge = _dodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && rollArmorDodge(pl);
      if (_armDodge) {
        ml.push(`${boltName}をひらりとかわした！`);
        if (onMiss) onMiss(_tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
      if (_dodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && (pl.oliveEvasionTurns || 0) > 0 && Math.random() < 0.15) {
        ml.push(`オリーブオイルの力で${boltName}をするりとかわした！`);
        if (onMiss) onMiss(_tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
      if (!inMagicSealRoom(pl.x, pl.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.blessed && pc.x === pl.x && pc.y === pl.y)) {
        ml.push(`祝福された聖域の加護が${boltName}を防いだ！`);
        if (onMiss) onMiss(_tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
      if (_dodgePcMode !== "sure" && !isEvasionDisabledByStatus(pl) && hitChance < 1.0 && Math.random() >= hitChance) {
        ml.push(`${_shooterPrefix}${boltName}は外れた！`);
        if (onMiss) onMiss(_tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
      if (!customPlHit && consumeBarrier(pl, ml)) {
        if (onMiss) onMiss(_tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
        return;
      }
      if (customPlHit) {
        /* customPlHit: ダメージ・メッセージ・deathCauseを完全カスタム（壺投げで割れて中身散乱、杖で効果発動など） */
        weakenOrClearParalysis(pl, ml);
        customPlHit(ml, false, null);
      } else {
        weakenOrClearParalysis(pl, ml);
        let _dmg = calcPlDmg();
        if (applyVulnPentacle) {
          const _vp = findVulnPentacle(dg, pl.x, pl.y);
          if (_vp) _dmg = _vp.cursed ? Math.max(1, Math.floor(_dmg / 2)) : _dmg * (_vp.blessed ? 4 : 2);
        }
        if (!ignorePoisonScale) _dmg = monScaleOutgoingDamage(m, _dmg);
        pl.hp -= _dmg;
        pl.deathCause = deathCause ?? `${m.name}の${boltName}で`;
        ml.push(`${_shooterPrefix}${boltName}が命中！${playerHpEffectLabel(pl, _dmg)}！`);
        interruptPlayerSleep(pl, ml);
      }
      if (onPlHit) onPlHit(ml);
      if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
    }
    const _mon = dg.monsters.find(mn => !mn.disguisedAsItem && monsterOccupiesCell(mn, _tx, _ty) && mn !== m);
    if (_mon) {
      if (monSubmergesProjectiles(_mon)) {
        ml.push(`${_mon.name}が潜って${boltName}をかわした！`);
        _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty;
        continue;
      }
      /* 回復役（potionhealer）が味方へ投げる回復薬は必中：対象モンスターの回避で外れない */
      let missMessage = null;
      if (monsterMissMessage) {
        missMessage = monsterMissMessage(_mon);
      } else if (checkMonsterEvasion(_mon, { baseMissRate: 0.05, sureHit: m.subtype === "potionhealer" })) {
        missMessage = _mon.baseKind === "boss_mireu" ? `${_mon.name}は攻撃をかわした！` : `${_mon.name}への${boltName}は外れた！`;
      }
      if (missMessage) {
        ml.push(missMessage);
        if (onMonsterMiss?.(_mon, _tx, _ty, ml)) return;
        _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty;
        continue;
      }
      if (consumeBarrier(_mon, ml)) {
        if (m && dg.monsters?.includes(m)) beginNpcRetaliation(_mon, m, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
        if (onMonsterBarrier) onMonsterBarrier(_mon, _tx, _ty);
        else if (onFlyOff) onFlyOff(_tx, _ty, ml);
        return;
      }
      /* reflector（ほっちもぺ等）：弾を射手方向へ跳ね返す（遠投貫通中は反射しない） */
      if (monReflectsProjectiles(_mon) && !_passthrough) {
        ml.push(`${boltName}が${_mon.name}に弾き返された！`);
        let _rrx = _tx, _rry = _ty;
        for (let _ri = 1; _ri <= reflectorRange; _ri++) {
          const _rnx = _rrx - dx, _rny = _rry - dy;
          if (_rnx < 0 || _rnx >= MW || _rny < 0 || _rny >= MH) break;
          const _rtile = dg.map[_rny]?.[_rnx];
          if (_rtile === T.WALL || _rtile === T.BWALL) {
            onFlyOff?.(_rrx, _rry, ml, { hitWall: true });
            return;
          }
          if (_rnx === pl.x && _rny === pl.y) {
            if (!customPlHit && consumeBarrier(pl, ml)) return;
            weakenOrClearParalysis(pl, ml);
            if (customPlHit) {
              customPlHit(ml, true, _mon);
            } else {
              let _rrdmg = calcPlDmg();
              if (applyVulnPentacle) {
                const _vp = findVulnPentacle(dg, pl.x, pl.y);
                if (_vp) _rrdmg = _vp.cursed ? Math.max(1, Math.floor(_rrdmg / 2)) : _rrdmg * (_vp.blessed ? 4 : 2);
              }
              if (!ignorePoisonScale) _rrdmg = monScaleOutgoingDamage(m, _rrdmg);
              pl.hp -= _rrdmg;
              pl.deathCause = `${_mon.name}に跳ね返された${boltName}で`;
              ml.push(`跳ね返された${boltName}が${plName(pl)}に命中！${playerHpEffectLabel(pl, _rrdmg)}！`);
              interruptPlayerSleep(pl, ml);
            }
            if (onPlHit) onPlHit(ml);
            return; /* プレイヤー命中時は弾消滅（onFlyOff呼ばない） */
          }
          /* 実体ある射手のみ反射弾の衝突対象。仮想射手（hp未定義）はその位置を素通り */
          if (m.hp != null && monsterOccupiesCell(m, _rnx, _rny)) {
            if (onReflectedMonHit) {
              onReflectedMonHit(m, ml, _rnx, _rny, _mon, -dx, -dy);
              return;
            }
            const _rawDmg = ignorePoisonScale ? calcMonDmg(m) : monScaleOutgoingDamage(m, calcMonDmg(m));
            const res = applyDamageToMonster(m, _rawDmg, {
              isPhysical: true,
              attacker: _mon,
              dungeon: dg,
              player: pl,
              messages: ml,
              killIfDead: true,
              luFn: luFn || null,
            });
            if (!res.blocked) {
              ml.push(`跳ね返された${boltName}が${m.name}に命中！${res.damage}ダメージ！`);
            }
            _rrx = _rnx; _rry = _rny;
            break;
          }
          const _rrMon = dg.monsters.find(o => monsterOccupiesCell(o, _rnx, _rny) && o !== m && o !== _mon);
          if (_rrMon) {
            if (onReflectedMonHit) {
              onReflectedMonHit(_rrMon, ml, _rnx, _rny, _mon, -dx, -dy);
              return;
            }
            const _rawDmg = ignorePoisonScale ? calcMonDmg(_rrMon) : monScaleOutgoingDamage(m, calcMonDmg(_rrMon));
            const res = applyDamageToMonster(_rrMon, _rawDmg, {
              isPhysical: true,
              attacker: _mon,
              dungeon: dg,
              player: pl,
              messages: ml,
              killIfDead: true,
              luFn: luFn || null,
            });
            if (!res.blocked) {
              ml.push(`跳ね返された${boltName}が${_rrMon.name}に命中！${res.damage}ダメージ！`);
            }
            _rrx = _rnx; _rry = _rny;
            break;
          }
          _rrx = _rnx; _rry = _rny;
        }
        /* 反射後にプレイヤー命中以外で終了：弾着位置でonFlyOffを呼ぶ（矢の地面ドロップ等） */
        if (onFlyOff) onFlyOff(_rrx, _rry, ml);
        return;
      }
      if (onMonHit) {
        if (onMonHit(_mon, ml, _lx, _ly, _tx, _ty) === "consumed") return;
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; }
        return;
      }
      const _rawDmg = ignorePoisonScale ? calcMonDmg(_mon) : monScaleOutgoingDamage(m, calcMonDmg(_mon));
      const res = applyDamageToMonster(_mon, _rawDmg, {
        isPhysical: true,
        attacker: _killerMon,
        dungeon: dg,
        player: pl,
        messages: ml,
        killIfDead: true,
        luFn: luFn || null,
      });
      if (!res.blocked) {
        ml.push(`${_shooterPrefix}${boltName}が${_mon.name}に命中！${res.damage}ダメージ！`);
      }
      if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
    }
    /* 大箱命中（onBigbox未指定なら素通り：シオン銃弾などアイテムでない弾向け）。遠投中は無視して素通り */
    if (onBigbox && !_isFc) {
      const _bb = dg.bigboxes?.find(b => b.x === _tx && b.y === _ty);
      if (_bb) {
        onBigbox(_bb, _tx, _ty, ml, _lx, _ly);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
    }
    /* ガチャマシーン命中（onGacha未指定なら素通り）。遠投中は無視して素通り */
    if (onGacha && !_isFc) {
      const _gacha = dg.gachaMachines?.find(g => g.x === _tx && g.y === _ty);
      if (_gacha) {
        onGacha(_gacha, _tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
    }
    /* 泉命中（onSpring未指定なら素通り：シオン銃弾などアイテムでない弾向け）。遠投中は無視して素通り */
    if (onSpring && !_isFc) {
      const _spr = dg.springs?.find(s => s.x === _tx && s.y === _ty);
      if (_spr) {
        onSpring(_spr, _tx, _ty, ml);
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } return;
      }
    }
    /* 罠命中（onTrap未指定なら素通り）。コールバックは"destroyed"を返すと弾消滅、それ以外は飛翔継続 */
    if (onTrap) {
      const _trap = dg.traps?.find(t => t.x === _tx && t.y === _ty);
      if (_trap) {
        const _trapResult = onTrap(_trap, _tx, _ty, ml);
        if (_trapResult === "destroyed") return;
        /* 罠を踏んでも壊れなければ弾は同位置で停止（壁等と同様） */
        if (_passthrough) { _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty; continue; } _lx = _tx; _ly = _ty; if (onFlyOff) onFlyOff(_lx, _ly, ml); return;
      }
    }
    _cx = _tx; _cy = _ty; _lx = _tx; _ly = _ty;
  }
  if (onFlyOff) onFlyOff(_lx, _ly, ml);
}

/* ===== モンスター杖振り魔法弾の共通処理 =====
 * 魔法弾は射程20マス（既定）の直線飛翔。命中時の効果のみが各杖で異なる。
 * 共通処理:
 *   - 魔封じの魔方陣で消滅
 *   - 壁/境界で跳ね返り→射手に効果（onWallReflect）
 *   - プレイヤー命中：反射の鎧→射手に反射（onPlayerReflect）、祝福聖域→ブロック、
 *     statusImmune→無効、proofAbility装備→ブロック、それ以外→onPlayerHit
 *   - モンスター命中：magicImmune→無効、magicreflect→反射（onMagicReflect）、
 *     barrier→1回分消費、それ以外→onMonsterHit
 *   - 大箱/アイテム/罠命中：弾道停止＋onBigbox/onItem/onTrap（指定なしなら「効果なし」メッセージ）
 *   - 何にも当たらず：「虚空に消えた」メッセージ
 * opts:
 *   dx, dy: 発射方向
 *   range: 飛距離（既定20）
 *   boltColor: pushMonsterBoltAnimのcolor/effectキー
 *   reflectColor: 反射の鎧アニメ用カラー
 *   wandLabel: メッセージ用名称（例「眠り」「混乱」）
 *   fireMsg: 開始メッセージ（例「${m.name}が眠りの杖を振った！」）
 *   proofAbility: プレイヤー側の耐性能力ID（例 "sleep_proof"）。指定があれば自動チェック。
 *   onPlayerHit(mlx): プレイヤー命中時の効果適用
 *   onMonsterHit(mon, mlx): 中間モンスター命中時の効果適用
 *   onWallReflect(mlx): 壁/境界で跳ね返って射手に効果
 *   onMagicReflect(reflectorMon, mlx): magicreflectで射手に効果
 *   onPlayerReflect(mlx): 反射の鎧で射手に効果
 *   onBigbox(bb, mlx): 大箱命中時（任意）
 *   onItem(it, mlx): アイテム命中時（任意）
 *   onTrap(trap, mlx): 罠命中時（任意）
 *   onImpact(kind, target, x, y, mlx): 衝突地点の独自効果（指定時は通常の対象効果を置き換える）
 *   ignoreStatusProtection: ダメージ系魔法など、状態防止で直接ダメージを止めない時に指定
 *   itemNameFn(it): 表示名関数（任意、未指定なら .name）
 *   bbNameFn(bb): 大箱表示名関数（任意、未指定なら .name）
 */
export function _resolveMonsterWandBolt(m, dg, pl, ml, opts) {
  let {
    dx, dy,
    origin = null,
    range = 20,
    boltColor,
    reflectColor,
    wandLabel = "魔法",
    fireMsg = null,
    proofAbility = null,
    onPlayerHit,
    onMonsterHit,
    onWallReflect,
    onMagicReflect,
    onPlayerReflect,
    onBigbox = null,
    onItem = null,
    onTrap = null,
    onImpact = null,
    ignoreStatusProtection = false,
    itemNameFn = null,
    bbNameFn = (bb) => bb.name,
  } = opts;

  if (fireMsg) ml.push(fireMsg);
  /* 杖の魔法弾：判定・アニメとも風で曲がらない */
  const originX = origin?.x ?? m.x;
  const originY = origin?.y ?? m.y;
  pushMonsterBoltAnim(originX, originY, dx, dy, dg, pl, boltColor, false);

  let _hit = false;
  let _cx = originX, _cy = originY;
  for (let _d = 1; _d <= range; _d++) {
    const _st = stepProjectile(dg, _cx, _cy, dx, dy, { wind: false });
    dx = _st.dx; dy = _st.dy;
    const _tx = _st.x, _ty = _st.y;
    _cx = _tx; _cy = _ty;
    /* 魔封じの魔方陣 */
    if (inMagicSealRoom(_tx, _ty, dg)) {
      ml.push("魔法弾が魔封じの魔方陣で消えた！");
      _hit = true; break;
    }
    /* 壁/境界：跳ね返って射手に効果 */
    if (_tx < 0 || _tx >= MW || _ty < 0 || _ty >= MH || dg.map[_ty][_tx] === T.WALL || dg.map[_ty][_tx] === T.BWALL) {
      if (onImpact) onImpact("wall", null, _tx, _ty, ml);
      else onWallReflect(ml);
      _hit = true; break;
    }
    /* 石像：敵の杖弾は有害効果なので破壊 */
    if (statueAt(dg, _tx, _ty)) {
      hitStatueWithAction(dg, _tx, _ty, pl, ml, null, pl?.depth, {
        breaks: true,
        itemDeps: getFixtureItemDeps(),
      });
      if (onImpact) onImpact("statue", null, _tx, _ty, ml);
      _hit = true; break;
    }
    /* プレイヤー命中 */
    if (_tx === pl.x && _ty === pl.y) {
      if (hasPlayerMagicReflect(pl)) {
        ml.push(`${playerMagicReflectLabel(pl)}が${wandLabel}の魔法弾を反射した！`);
        if (reflectColor) pushAnim({ type: "monProjectileReturn", fromX: pl.x, fromY: pl.y, toX: m.x, toY: m.y, color: reflectColor });
        onPlayerReflect(ml);
      } else if (!inMagicSealRoom(pl.x, pl.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.blessed && pc.x === pl.x && pc.y === pl.y)) {
        ml.push(`祝福された聖域の加護が${wandLabel}の魔法を防いだ！`);
      } else if (!ignoreStatusProtection && (pl.statusImmune || 0) > 0) {
        ml.push(`${wandLabel}の魔法弾を受けた！しかし状態防止中のため効かなかった！`);
      } else if (!ignoreStatusProtection && proofAbility && hasAbility(pl.armor, proofAbility)) {
        ml.push(`${wandLabel}の魔法弾を受けた！しかし防具が防いだ！`);
      } else if (!onImpact && consumeBarrier(pl, ml)) {
        /* プレイヤーのバリアで魔法弾を防いだ */
      } else {
        weakenOrClearParalysis(pl, ml);
        pl._inParalysisHit = (pl._inParalysisHit || 0) + 1;
        try {
          if (onImpact) onImpact("player", pl, _tx, _ty, ml);
          else onPlayerHit(ml);
        } finally {
          if (pl._inParalysisHit > 1) pl._inParalysisHit--;
          else delete pl._inParalysisHit;
          if ((pl.paralyzeTurns || 0) > 0 || pl.paralyzed) pl._paralyzeHp = pl.hp;
        }
      }
      _hit = true; break;
    }
    /* モンスター命中 */
    const _mon = dg.monsters.find(mn => !mn.disguisedAsItem && monsterOccupiesCell(mn, _tx, _ty) && mn !== m);
    if (_mon) {
      if (monSubmergesProjectiles(_mon)) {
        ml.push(`${_mon.name}が潜って${wandLabel}の魔法弾をかわした！`);
        continue;
      }
      /* 魔法無効（キラープラスター等）：杖の魔法弾を完全無効化 */
      if (monEffectiveMagicImmune(_mon)) {
        ml.push(`魔法は${_mon.name}に効かない！`);
      } else if (monReflectsMagic(_mon)) {
        ml.push(`${_mon.name}が${wandLabel}の魔法弾を反射した！`);
        onMagicReflect(_mon, ml);
      } else if (onImpact) {
        onImpact("monster", _mon, _tx, _ty, ml);
      } else if (consumeBarrier(_mon, ml)) {
        /* バリア術師：1回分のバリアで消滅 */
      } else {
        onMonsterHit(_mon, ml);
      }
      _hit = true; break;
    }
    /* 大箱：弾道停止＋カスタム効果 or「効果なし」 */
    const _bb = dg.bigboxes?.find(b => b.x === _tx && b.y === _ty);
    if (_bb) {
      if (onImpact) onImpact("bigbox", _bb, _tx, _ty, ml);
      else if (onBigbox) onBigbox(_bb, ml);
      else ml.push(`${wandLabel}の魔法弾が${bbNameFn(_bb)}に命中したが効果がなかった。`);
      _hit = true; break;
    }
    /* アイテム */
    const _it = itemAt(dg, _tx, _ty);
    if (_it) {
      if (onImpact) onImpact("item", _it, _tx, _ty, ml);
      else if (onItem) onItem(_it, ml);
      else ml.push(`${wandLabel}の魔法弾が${itemNameFn(_it)}に命中したが効果がなかった。`);
      _hit = true; break;
    }
    /* 罠 */
    const _tr = dg.traps?.find(t => t.x === _tx && t.y === _ty);
    if (_tr) {
      if (onImpact) onImpact("trap", _tr, _tx, _ty, ml);
      else if (onTrap) onTrap(_tr, ml);
      else { _tr.revealed = true; trackTrap(_tr); ml.push(`${wandLabel}の魔法弾が${_tr.name}に命中したが効果がなかった。`); }
      _hit = true; break;
    }
  }
  if (!_hit) ml.push(`${wandLabel}の魔法弾は虚空に消えた。`);
}

/** フロックの炎魔法弾。プレイヤーに反射された場合は反射者に経験値を帰属する。 */
export function resolveFlockFireBolt(monster, dungeon, player, messages, dx, dy, opts = {}) {
  const { luFn = null, itemNameFn = null, bbNameFn = bb => bb.name } = opts;
  const impact = (x, y, log, killerMon = monster) => doExplosion(
    x, y, dungeon, player, log, itemNameFn, "炎の魔法", null, luFn,
    false, false, false, false,
    {
      radius: 1,
      killerMon,
      damageMultiplier: Math.max(1, Number(monster.flockMagicPowerMultiplier) || 1),
    },
  );

  _resolveMonsterWandBolt(monster, dungeon, player, messages, {
    dx, dy, range: 10, boltColor: "fire_wand", reflectColor: "#ff6622", wandLabel: "炎の魔法",
    fireMsg: monster.baseKind === "boss_flock" ? null : `${monster.name}が炎の魔法を唱えた！`,
    ignoreStatusProtection: true,
    itemNameFn,
    bbNameFn,
    onImpact: (_kind, _target, x, y, log) => impact(x, y, log),
    onPlayerReflect: log => impact(monster.x, monster.y, log, null),
    onMagicReflect: (reflector, log) => impact(monster.x, monster.y, log, reflector),
  });
}

function applyOmegaShinryuStatusToMonster(source, target, effect, ml) {
  if (!target || target.hp <= 0 || isStatusImmune(target, ml, target.name)) return;
  if (effect === "blaster") {
    applyMonsterParalyze(target, { ml, name: target.name });
    return;
  }
  const darknessTurns = statusTurns("darkness", { kind: "monster", target });
  if (applyMonsterDarkness(target, darknessTurns, ml) > 0) {
    ml.push(`${target.name}は虹色の風で暗闇になった！(${darknessTurns}ターン)`);
  }
  if (!blockLargeMonsterStatus(target, "seal", ml)) {
    startLargeMonsterStatusCooldown(target, "seal");
    const sealTurns = statusTurns("seal", { kind: "monster", target });
    target.sealed = true;
    target.sealedTurns = Math.max(target.sealedTurns || 0, sealTurns);
    ml.push(`${target.name}は虹色の風で封印された！(${sealTurns}ターン)`);
  }
  if (!blockLargeMonsterStatus(target, "poison", ml)) {
    startLargeMonsterStatusCooldown(target, "poison");
    const poisonTurns = statusTurns("poison", { kind: "monster", target });
    target.poisoned = true;
    target.poisonedTurns = (target.poisonedTurns || 0) + poisonTurns;
    if (source) {
      target.sporePoisonKillerId = source.id;
      target.sporePoisonKillerName = source.name;
    } else {
      delete target.sporePoisonKillerId;
      delete target.sporePoisonKillerName;
    }
    if (!target.poisonHalfAtk) {
      target.poisonOrigAtk = target.atk;
      target.poisonHalfAtk = true;
      target.atk = Math.max(1, Math.floor((target.atk || 1) / 2));
    }
    ml.push(`${target.name}は虹色の風で毒になった！(${poisonTurns}ターン)`);
  }
}

function resolveOmegaShinryuStatusRay(monster, dg, pl, line, effect, ml, opts = {}) {
  const isBlaster = effect === "blaster";
  const label = isBlaster ? "ブラスター" : "虹色の風";
  const applyToPlayer = () => {
    if (blockPlayerStatus(pl, ml)) return;
    if (isBlaster) {
      if (blockPlayerStatus(pl, ml, {
        proofAbility: "paralyze_proof", proofMsg: "しかし防具が金縛りを防いだ！(耐金縛り)",
      })) return;
      const turns = statusTurns("paralyze", { kind: "player" });
      applyPlayerParalyze(pl, turns, { mode: "add" });
      ml.push(`ブラスターに当たった！金縛りになった！(${turns}ターン)`);
      return;
    }
    if (!blockPlayerStatus(pl, ml, {
      proofAbility: "darkness_proof", proofMsg: "しかし防具が暗闇を防いだ！(耐暗闇)",
    })) {
      const turns = statusTurns("darkness", { kind: "player" });
      pl.darknessTurns = (pl.darknessTurns || 0) + turns;
      ml.push(`虹色の風で暗闇になった！(${turns}ターン)`);
    }
    const sealTurns = applyPlayerSeal(pl, ml);
    if (sealTurns > 0) ml.push(`虹色の風で魔法が封印された！(${sealTurns}ターン)`);
    const poison = applyPlayerPoison(pl, { sourceName: monster.name });
    if (!poison.blocked) {
      ml.push(`虹色の風で毒を受けた！(${poison.turns}ターン)${poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`);
    }
  };
  const applyToMonster = target => applyOmegaShinryuStatusToMonster(monster, target, effect, ml);
  _resolveMonsterWandBolt(monster, dg, pl, ml, {
    dx: line.dx,
    dy: line.dy,
    origin: line.origin,
    range: 10,
    boltColor: isBlaster ? "paralyze_wand" : "curse_wand",
    reflectColor: "#dd44ff",
    wandLabel: label,
    fireMsg: `${monster.name}が${label}を放った！`,
    onPlayerHit: applyToPlayer,
    onMonsterHit: target => applyToMonster(target),
    onWallReflect: () => applyToMonster(monster),
    onPlayerReflect: () => applyOmegaShinryuStatusToMonster(null, monster, effect, ml),
    onMagicReflect: reflector => applyOmegaShinryuStatusToMonster(reflector, monster, effect, ml),
    luFn: opts.luFn,
  });
  return true;
}

function isStationaryGrabber(m) {
  return m && (m.subtype === "grabber" || m.baseKind === "grabber");
}

function isStationaryMonster(m) {
  return !!m?.stationary;
}

/* かわしモグラは通過した罠を作動させず、その場で消滅させる。 */
function _clearDodgemoleTrap(m, dg, ml, pl) {
  if (m.baseKind !== "dodgemole" || m.sealed) return;
  const trap = dg.traps?.find(t => t.x === m.x && t.y === m.y);
  if (!trap) return;
  removeTrap(dg, trap, ml, { fromStep: true, message: `${m.name}が${trap.name}を潜って消した！`, p: pl });
}

/* ===== 夢喰い：眠っている敵を起こして回復／睡眠中のプレイヤーから吸収 ===== */
function findDreamEaterTarget(m, dg) {
  return (dg.monsters || [])
    .filter(o => o !== m && (o.hp || 0) > 0 && ((o.sleepTurns || 0) > 0 || (o.subtype === "sleepingLion" && o.dormant)))
    .map(o => ({ monster: o, dist: o.subtype === "sleepingLion"
      ? monsterPointDistance(o, m.x, m.y)
      : Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y)) }))
    .filter(o => o.dist <= 8)
    .sort((a, b) => a.dist - b.dist)[0]?.monster || null;
}

function dreamEaterWakeTarget(m, dg, ml) {
  const target = findDreamEaterTarget(m, dg);
  if (!target) return false;
  target.sleepTurns = 0;
  if (target.subtype === "sleepingLion") {
    target.dormant = false;
    target.dormantHouse = false;
    target.aware = true;
    target._dormantTouched = false;
    delete target._dormantHp;
    delete target._justWoke;
  } else {
    target._justWoke = true;
    target._movedThisTurn = true;
  }
  target.turnAccum = 0;
  const heal = Math.min(m.maxHp - m.hp, Math.max(5, Math.floor(m.maxHp * 0.15)));
  if (heal > 0) {
    m.hp += heal;
    ml.push(`${m.name}が${target.name}を起こし、夢を喰らってHPが${heal}回復した！`);
  } else {
    ml.push(`${m.name}が${target.name}を起こした！`);
  }
  return true;
}

function dreamEaterStrike(m, dg, pl, ml, onHit, onMiss, luFn) {
  let hit = false;
  let absorbed = 0;
  monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の夢喰い攻撃！${d}ダメージ！`, {
    damageMultiplier: 2,
    onPlayerHit: (dmg, mon) => {
      hit = true;
      onHit?.(dmg, mon);
      absorbed = Math.min(dmg, m.maxHp - m.hp);
      if (absorbed > 0) m.hp += absorbed;
    },
    onPlayerMiss: onMiss,
    luFn,
  });
  if (hit && absorbed > 0) ml.push(`${m.name}はHPを${absorbed}吸収した！`);
}

/** アイテムモドキの偽アイテムを拾おうとした時に正体を現し、即攻撃する。 */
export function revealItemMimicAt(dg, x, y, pl, ml, luFn = null) {
  ensureItemMimicFloorItems(dg);
  const mimic = (dg.monsters || []).find(m =>
    m.subtype === "itemMimic" && m.disguisedAsItem && m.x === x && m.y === y &&
    dg.items?.some(i => i.itemMimicId === m.id && i.x === x && i.y === y)
  );
  if (!mimic) return false;
  const fakeItem = dg.items.find(i => i.itemMimicId === mimic.id);
  /* 偽アイテムは拾われたので消える。本体のモンスターはその場に残す。 */
  dg.items = dg.items.filter(i => i !== fakeItem);
  mimic.disguisedAsItem = false;
  delete mimic.disguiseItemId;
  mimic.aware = true;
  mimic._itemMimicRevealed = true;
  mimic.turnAttacks = 0;
  ml.push(`${mimic.name}が正体を現した！`);
  if (pl && mimic.turnAttacks < monEffectiveMaxAttacks(mimic)) {
    mimic.turnAttacks++;
    monsterAttackPlayer(mimic, dg, pl, ml, d => `${mimic.name}の攻撃！${d}ダメージ！`, { luFn });
  }
  return true;
}

function itemThrowerRange(m) {
  const level = m.monLevel || 1;
  return level >= 3 ? 10 : level >= 2 ? 8 : 5;
}

function itemThrowerTarget(m, dg) {
  const _room = findRoom(dg.rooms || [], m.x, m.y);
  /* 拾い投げは、認識できている同じ部屋の床だけを探す。部屋外や別室は対象外。 */
  if (!_room) return null;
  return (dg.items || [])
    .filter(i => i.x !== undefined && i.y !== undefined && i.type !== "sign" && !i.wallEmbedded)
    .filter(i => i.shopPrice == null && i._shopId == null && i._shopCharge == null)
    .filter(i => findRoom(dg.rooms || [], i.x, i.y) === _room)
    .filter(i => !dg.monsters?.some(o => o !== m && o.disguisedAsItem && o.x === i.x && o.y === i.y))
    .map(i => ({ item: i, dist: Math.max(Math.abs(i.x - m.x), Math.abs(i.y - m.y)) }))
    .sort((a, b) => a.dist - b.dist)[0]?.item || null;
}

function monsterThrowCarriedItem(m, dg, pl, ml, luFn, onHit, opts = {}) {
  const item = m.carriedItem;
  if (!item) return false;
  const dx = Math.sign(pl.x - m.x), dy = Math.sign(pl.y - m.y);
  const name = resolveItemName(item);
  delete m.carriedItem;
  const beforeHp = pl.hp;
  const result = throwItemAlongLine(m, dg, item, dx, dy, itemThrowerRange(m), ml, pl, luFn, {
    hitChance: 0.82,
    missLandFn: (x, y, missedItem, logs) => {
      /* 遠投中は敵の投げ物も落下せず消滅する */
      if (getFarcastMode(pl.x, pl.y, dg) === "farcast") return;
      if (missedItem.type === "charged_fuzzball") {
        placeItemAt(dg, x, y, missedItem, logs, new Set(), 0, pl);
      } else {
        const drop = safeArrowDrop(x, y, dg);
        _monDropWithSpring(drop, missedItem, dg, logs, pl);
        if (drop) logs.push(`${name}は地面に落ちた。`);
      }
    },
    animColor: "#ffbb55",
    killerMon: m,
    bbFn: opts.bbFn,
    nameFn: (it) => resolveItemName(it),
    monHitMsg: (target, dmg) => `${m.name}が${name}を投げつけて${target.name}に命中！${dmg}ダメージ！`,
    potHitMsg: (target, dmg) => `${m.name}が${name}を投げつけて${target.name}に命中！${dmg}ダメージ！壺が割れた！`,
    potionHitMsg: (target) => `${m.name}が${name}を投げつけて${target.name}に命中！`,
    wandHitMsg: (target) => `${m.name}が${name}を投げつけて${target.name}に命中！`,
    plHitMsg: (dmg) => `${m.name}が${name}を投げつけてきた！${dmg}ダメージ！`,
    potPlHitMsg: (dmg) => `${m.name}が${name}を投げつけてきた！${dmg}ダメージ！壺が割れた！`,
    potionPlHitMsg: () => `${m.name}が${name}を投げつけてきた！`,
    wandPlHitMsg: () => `${m.name}が${name}を投げつけてきた！`,
    bigboxLandMsg: (bb) => `${m.name}が${name}を投げつけて${bb.name}に当てた。`,
    springLandMsg: (spr) => `${m.name}が${name}を投げつけて${spr?.name || "泉"}に落とした。`,
    noHitLandMsg: () => `${m.name}が${name}を投げつけたが、遮られて地面に落ちた。`,
  });
  if (result.hitPlayer) onHit?.(Math.max(0, beforeHp - pl.hp), m);
  else if (result.missedPlayer) opts.onPlayerMiss?.(m);
  return true;
}

/** 魔方陣を描ける空床か（プレイヤーのペンと同じ：階段・アイテム・罠等があると不可） */
function isPentacleDrawBlocked(dg, x, y) {
  if (!dg?.map) return true;
  const tile = dg.map[y]?.[x];
  if (tile === T.WALL || tile === T.BWALL || tile === T.SD || tile === T.SU || tile === T.WATER) return true;
  if (dg.items?.some(i => i.x === x && i.y === y)) return true;
  if (dg.traps?.some(t => t.x === x && t.y === y)) return true;
  if (dg.springs?.some(s => s.x === x && s.y === y)) return true;
  if (dg.bigboxes?.some(b => b.x === x && b.y === y)) return true;
  if (dg.oilyTiles?.some(t => t.x === x && t.y === y)) return true;
  if (dg.statues?.some(s => s.x === x && s.y === y)) return true;
  if (dg.vents?.some(v => v.x === x && v.y === y)) return true;
  if (dg.pentacles?.some(pc => pc.x === x && pc.y === y)) return true;
  return false;
}

const MONSTER_SWAP_STUCK_TURNS = 15;

/** 状態異常や詠唱・待機などで移動自体ができない状態か */
function isMonsterMovementDisabled(m, dg, gravityLocksFlightOnly = false) {
  if (!m) return true;
  return !!(
    m.paralyzed ||
    (m.sleepTurns || 0) > 0 ||
    (m.immobileTurns || 0) > 0 ||
    (m.knockdownTurns || 0) > 0 ||
    gravityLocksFlightOnly ||
    isStationaryMonster(m) ||
    m._isPetroBreathing ||
    dg?.pendingPetroBreaths?.some(b => b.sourceId === m.id) ||
    m._isCaswackCasting ||
    dg?.pendingCaswacks?.some(c => c.sourceId === m.id) ||
    hasPendingOmegaShinryuCharge(m, dg) ||
    m._hexLiberatioCharging ||
    m._hexLiberatioReady
  );
}

/** 十分なターン数を塞がれ、かつ相互に対向している通常モンスター同士のみ位置を交換する */
function trySwapWithBlocker(m, blocker, next, dg, map, pl, ml) {
  if (!m || !blocker || !next || !dg || !map || !pl) return false;
  if ((m._blockedSwapTurns || 0) < MONSTER_SWAP_STUCK_TURNS) return false;
  if (monsterBodySize(m) !== 1 || monsterBodySize(blocker) !== 1) return false;
  if (m.isBoss || m.forcedMoveImmune || isStationaryGrabber(m) || isStationaryMonster(m) || m.type === "shopkeeper") return false;
  if (blocker.isBoss || blocker.forcedMoveImmune || isStationaryGrabber(blocker) || isStationaryMonster(blocker) || blocker.type === "shopkeeper") return false;
  if (!blocker.aware || blocker.dormant || blocker.dormantHouse || blocker.disguisedAsItem) return false;

  const blockerGravityLocksFlightOnly = !!(blocker.flightOnly && !monEffectiveMagicImmune(blocker) && hasGravityPentacle(dg, blocker.x, blocker.y));
  if (isMonsterMovementDisabled(blocker, dg, blockerGravityLocksFlightOnly)) return false;
  if ((blocker.pacifistTurns || 0) > 0 || (blocker.confusedTurns || 0) > 0 || isAlcoholDirectionRandomized(blocker) ||
      (blocker.darknessTurns || 0) > 0 || isFleeingMonster(blocker)) return false;

  /* m・blocker の双方がスワップ先のマスへ安全に入れること */
  if (m.x === pl.x && m.y === pl.y) return false;
  if (m.waterOnly && map[next.y]?.[next.x] !== T.WATER && !dg.springs?.some(s => s.x === next.x && s.y === next.y)) return false;

  const bEffFloat = monEffectiveFloat(blocker) && (monEffectiveMagicImmune(blocker) || !hasGravityPentacle(dg, blocker.x, blocker.y));
  const bWaterWalker = monEffectiveWaterWalker(blocker);
  const bWaterOnlyOk = map[m.y]?.[m.x] === T.WATER || !!dg.springs?.some(s => s.x === m.x && s.y === m.y);
  if (blocker.waterOnly ? !bWaterOnlyOk : !canEnter(map, m.x, m.y, bEffFloat, dg, bWaterWalker)) return false;
  if (!inMagicSealRoom(blocker.x, blocker.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === m.x && pc.y === m.y)) return false;

  const bTileFilter = blocker.waterOnly
    ? (nx, ny) => inBounds(nx, ny) && isWalkable(map, nx, ny, dg) &&
        (map[ny][nx] === T.WATER || (dg.springs?.some(s => s.x === nx && s.y === ny) ?? false))
    : bWaterWalker
      ? (nx, ny) => isWalkable(map, nx, ny, dg)
      : null;
  const bTx = blocker.lastPx ?? pl.x;
  const bTy = blocker.lastPy ?? pl.y;
  const bNext = bfsNext(map, [], blocker.x, blocker.y, bTx, bTy, blocker, 4, dg.pentacles, bEffFloat, bTileFilter, false, dg.rooms, dg);
  if (!bNext || bNext.x !== m.x || bNext.y !== m.y) return false;

  blocker.dir = { x: m.x - next.x, y: m.y - next.y };
  blocker.x = m.x;
  blocker.y = m.y;
  blocker._idleStuck = 0;
  blocker.posHistory = [];
  delete blocker._blockedSwapTurns;
  m.dir = { x: next.x - m.x, y: next.y - m.y };
  m.x = next.x;
  m.y = next.y;
  m._idleStuck = 0;
  m.posHistory = [];
  delete m._blockedSwapTurns;
  if (monHasFlameMantle(m)) _fireDemonBurnItems(m, dg, ml, pl);
  if (m.baseKind === "gelcube") _gelCubeAbsorbItems(m, dg, ml);
  return true;
}

/** 長時間停滞／往復時に別方向へ1歩逃がす */
function tryUnstickMove(m, dg, pl, float = false) {
  if (!m || !dg) return false;
  if (isStationaryGrabber(m) || isStationaryMonster(m) || m.type === "shopkeeper" || m.dormant || m.dormantHouse) return false;
  if (m._isPetroBreathing || dg.pendingPetroBreaths?.some(b => b.sourceId === m.id)) return false;
  if (m._isCaswackCasting || dg.pendingCaswacks?.some(c => c.sourceId === m.id)) return false;
  if (hasPendingOmegaShinryuCharge(m, dg) || m._hexLiberatioCharging || m._hexLiberatioReady) return false;
  const map = dg.map;
  const recent = new Set((m.posHistory || []).map(p => p.x + p.y * MW));
  recent.add(m.x + m.y * MW);
  const dirs = shuffle([[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]);
  const tryDirs = (preferNew) => {
    for (const [dx, dy] of dirs) {
      const nx = m.x + dx, ny = m.y + dy;
      const _waterOnlyDest = m.waterOnly && inBounds(nx, ny) &&
        (map[ny]?.[nx] === T.WATER || dg.springs?.some(s => s.x === nx && s.y === ny));
      if (m.waterOnly ? !_waterOnlyDest : !canEnter(map, nx, ny, float, dg, monEffectiveWaterWalker(m))) continue;
      if (nx === pl?.x && ny === pl?.y) continue;
      if (!canPlaceMonsterBody(dg, m, nx, ny, pl)) continue;
      if (!inMagicSealRoom(m.x, m.y, dg) &&
          monsterBodyOverlapsSanctuary(dg, m, nx, ny)) continue;
      if (preferNew && recent.has(nx + ny * MW)) continue;
      m.dir = { x: dx, y: dy };
      m.x = nx; m.y = ny;
      m.posHistory = [];
      m._idleStuck = 0;
      m.patrolTarget = null;
      return true;
    }
    return false;
  };
  /* 最近通ったマス以外を優先 → だめならどこでも */
  return tryDirs(true) || tryDirs(false);
}

function isPosHistoryStuck(m) {
  const ph = m.posHistory || [];
  if (ph.length < 6) return false;
  const allSame = ph.every(p => p.x === ph[0].x && p.y === ph[0].y);
  const isOsc = (ph[0].x !== ph[1].x || ph[0].y !== ph[1].y) &&
    ph.every((p, i) => i % 2 === 0
      ? (p.x === ph[0].x && p.y === ph[0].y)
      : (p.x === ph[1].x && p.y === ph[1].y));
  return allSame || isOsc;
}

/* ===== ものまね師：隣接キャラの特技コピー ===== */
const _MIMIC_SKIP_SUBTYPES = new Set([
  "mimic", "runner", "deathbomb", "kamikaze", "reflector", "magicreflect", "guardian",
  "splitter", "tattoobird", "seaDevil", /* パッシブ寄り／コピー実装なし */
]);

/** 隣接限定かつコピー実行実装済みの特技（プレイヤー隣接時のみ真似る） */
const _MIMIC_ADJ_SUBTYPES = new Set([
  "tripper", "ruster", "thief", "knocker", "berserker", "trapmaster",
  "itempusher", "manaEater",
]);

function supportBreathTargets(m, dg) {
  return (dg.monsters || []).filter((target) =>
    target.hp > 0 &&
    !target.disguisedAsItem &&
    !target.isPlayerClone &&
    target.state !== "friendly" &&
    (target === m || Math.max(Math.abs(target.x - m.x), Math.abs(target.y - m.y)) <= 1),
  );
}

function armorBreathTargets(m, dg) {
  return supportBreathTargets(m, dg);
}

function diamondWeaponTargets(m, dg) {
  return supportBreathTargets(m, dg);
}

function useArmorBreath(m, dg, ml) {
  const bonus = getArmorBreathDefBonus(m);
  if (inMagicSealRoom(m.x, m.y, dg)) {
    ml.push(`${m.name}のロックアーマーが魔封じの魔法陣で無効になった！`);
    m.turnAttacks++;
    return true;
  }
  const targets = armorBreathTargets(m, dg);
  if (targets.length === 0) return false;
  const target = pick(targets);
  if (inMagicSealRoom(target.x, target.y, dg)) {
    ml.push(`${m.name}のロックアーマーが魔封じの魔法陣で無効になった！`);
    m.turnAttacks++;
    return true;
  }
  if (monEffectiveMagicImmune(target)) {
    ml.push(`魔法は${target.name}に効かない！`);
    m.turnAttacks++;
    return true;
  }
  if (monReflectsMagic(target)) {
    ml.push(`${target.name}がロックアーマーを反射した！`);
    if (inMagicSealRoom(m.x, m.y, dg) || monEffectiveMagicImmune(m)) {
      ml.push(`魔法は${m.name}に効かない！`);
    } else {
      addArmorBreathBuff(m, bonus);
      ml.push(`跳ね返ったロックアーマーが${m.name}にかかり、防御力が${bonus}上がった！`);
    }
    m.turnAttacks++;
    return true;
  }
  addArmorBreathBuff(target, bonus);
  m.turnAttacks++;
  ml.push(`${m.name}がロックアーマーを唱えた！${target === m ? "自分" : target.name}の防御力が${bonus}上がった！`);
  return true;
}

function useDiamondWeapon(m, dg, ml) {
  const bonus = getDiamondWeaponAtkBonus(m);
  if (inMagicSealRoom(m.x, m.y, dg)) {
    ml.push(`${m.name}のダイヤモンドウエポンが魔封じの魔法陣で無効になった！`);
    m.turnAttacks++;
    return true;
  }
  const targets = diamondWeaponTargets(m, dg);
  if (targets.length === 0) return false;
  const target = pick(targets);
  if (inMagicSealRoom(target.x, target.y, dg)) {
    ml.push(`${m.name}のダイヤモンドウエポンが魔封じの魔法陣で無効になった！`);
    m.turnAttacks++;
    return true;
  }
  if (monEffectiveMagicImmune(target)) {
    ml.push(`魔法は${target.name}に効かない！`);
    m.turnAttacks++;
    return true;
  }
  if (monReflectsMagic(target)) {
    ml.push(`${target.name}がダイヤモンドウエポンを反射した！`);
    if (inMagicSealRoom(m.x, m.y, dg) || monEffectiveMagicImmune(m)) {
      ml.push(`魔法は${m.name}に効かない！`);
    } else {
      addDiamondWeaponBuff(m, bonus);
      ml.push(`跳ね返ったダイヤモンドウエポンが${m.name}にかかり、攻撃力が${bonus}上がった！`);
    }
    m.turnAttacks++;
    return true;
  }
  addDiamondWeaponBuff(target, bonus);
  m.turnAttacks++;
  ml.push(`${m.name}がダイヤモンドウエポンを唱えた！${target === m ? "自分" : target.name}の攻撃力が${bonus}上がった！`);
  return true;
}

/** ものまねの対象になる特技持ちか（パッシブのみの敵は除外） */
export function isMimicableSkillSource(o) {
  if (!o || (o.hp || 0) <= 0) return false;
  /* コピー元が封印やバーサーク状態であっても、型を持っていればものまね師は真似できる */
  if (o.subtype === "mimic" || o.baseKind === "mimic") return false;
  if (o.type === "shopkeeper") return false;
  if (o.subtype) {
    if (_MIMIC_SKIP_SUBTYPES.has(o.subtype)) return false;
    return true;
  }
  if (o.type === "guard") return true;
  /* ドラゴン／氷竜：ブレス特技をコピー対象に含める */
  if (o.baseKind === "dragon" || o.baseKind === "icedragon") return true;
  return false;
}

/** 隣接する特技持ちモンスター一覧 */
export function getAdjacentMimicSources(m, dg) {
  return (dg.monsters || []).filter((o) =>
    o !== m &&
    Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y)) === 1 &&
    isMimicableSkillSource(o),
  );
}

/** 催眠術使いのレベル別射程（Lv1/2は隣接、Lv3は視界内の直線10マス） */
function canHypnotistUse(m, pl, { canSee = false, plOnSanc = false, plOnBlessedSanc = false } = {}) {
  if (!m || !pl || plOnBlessedSanc) return false;
  const dx = pl.x - m.x, dy = pl.y - m.y;
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  if ((m.monLevel || 1) >= 3) {
    const inLine = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
    return canSee && inLine && distance >= 1 && distance <= 10;
  }
  return distance === 1 && !plOnSanc;
}

/** 危険な花びらのレベル別睡眠特技の射程。Lv1は隣接、Lv2は直線、Lv3は同じ部屋。 */
function canDangerousPetalUse(m, pl, { canSee = false, sameRoom = false, plOnSanc = false, plOnBlessedSanc = false, dg = null } = {}) {
  if (!m || !pl || plOnBlessedSanc) return false;
  const dx = pl.x - m.x, dy = pl.y - m.y;
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  if (distance < 1) return false;
  if ((m.monLevel || 1) >= 3) return canSee && sameRoom;
  if ((m.monLevel || 1) >= 2) {
    const inLine = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
    return canSee && inLine && distance <= 10 && (!dg || hasLOS(dg.map, m.x, m.y, pl.x, pl.y));
  }
  return canSee && distance === 1 && !plOnSanc;
}

function useDangerousPetalSleep(m, dg, pl, ml) {
  m.turnAttacks++;
  if (inMagicSealRoom(m.x, m.y, dg) || inMagicSealRoom(pl.x, pl.y, dg)) {
    ml.push(`${m.name}が眠りの花粉をまこうとしたが、魔封じの魔方陣で封じられた！`);
    return true;
  }
  if (consumeBarrier(pl, ml)) return true;
  if ((pl.statusImmune || 0) > 0) {
    ml.push(`${m.name}が眠りの花粉をまいた！しかし状態防止中のため眠らなかった！`);
    return true;
  }
  if (hasAbility(pl.armor, "sleep_proof")) {
    ml.push(`${m.name}が眠りの花粉をまいた！しかし防具が睡眠を防いだ！`);
    return true;
  }
  /* 眠っている間に花粉を重ねられても、睡眠を延長して永久化させない。 */
  if ((pl.sleepTurns || 0) > 0) {
    ml.push(`${m.name}が眠りの花粉をまいた！しかしすでに眠っている。`);
    return true;
  }
  const turns = statusTurns("sleep", { kind: "player" });
  weakenOrClearParalysis(pl, ml);
  pl.sleepTurns = turns;
  ml.push(`${m.name}が眠りの花粉をまいた！眠ってしまった！(${turns}ターン)`);
  return true;
}

function useHypnosis(m, dg, pl, ml) {
  m.turnAttacks++;
  if (inMagicSealRoom(m.x, m.y, dg) || inMagicSealRoom(pl.x, pl.y, dg)) {
    ml.push(`${m.name}が催眠術をかけようとしたが、魔封じの魔方陣で封じられた！`);
  } else if (!consumeBarrier(pl, ml) && !isStatusImmune(pl, ml)) {
    pl.hypnosisPending = (pl.hypnosisPending || 0) + 1;
    ml.push(`${m.name}が催眠術をかけた！次の行動を勝手に行ってしまう！`);
  }
  return true;
}

function useDefenseHalvingMagic(m, dg, pl, ml, plOnBlessedSanc) {
  m.turnAttacks++;
  if (inMagicSealRoom(m.x, m.y, dg)) {
    ml.push(`${m.name}の魔法が魔封じの魔方陣に封じられた！`);
    return true;
  }
  if (hasPlayerMagicReflect(pl)) {
    ml.push(`${m.name}の防御半減魔法！${playerMagicReflectLabel(pl)}が弾き返した！`);
    if (monEffectiveMagicImmune(m)) {
      ml.push(`魔法は${m.name}に効かない！`);
    } else if (!consumeBarrier(m, ml) && !isStatusImmune(m, ml, m.name)) {
      m.def = Math.floor((m.def || 0) / 2);
      ml.push(`跳ね返った魔法が${m.name}に命中！${m.name}の防御力が半減した！`);
    }
  } else if (plOnBlessedSanc) {
    ml.push("祝福された聖域の加護が防御半減魔法を防いだ！");
  } else if (!consumeBarrier(pl, ml) && !isStatusImmune(pl, ml)) {
    const turns = statusTurns("defSoftened", { kind: "player" });
    pl.defSoftenedTurns = (pl.defSoftenedTurns || 0) + turns;
    ml.push(`${m.name}の魔法！防御力が${turns}ターン半減した！`);
  }
  return true;
}

/**
 * キノコ系モンスターの被弾カウンター胞子。
 * プレイヤーの直接攻撃、矢や石などの物理攻撃を受けた時に、
 * キノコの周囲1マス（8方向）へ無差別に胞子を撒き散らす。
 * - Lv1（ドクキノコ）: 毒胞子
 * - Lv2（ネムリキノコ）: 睡眠胞子
 * - Lv3（マダラキノコ）: 混乱胞子
 * 封印中（mon.sealed）は発動しない。
 */
export function triggerMushroomCounterSpore(mon, dg, p, ml) {
  if (!mon || mon.baseKind !== "mushroom" || mon.sealed || !dg) return;
  const level = mon.monLevel || 1;
  const sporeType = level === 1 ? "poison" : level === 2 ? "sleep" : "confuse";
  const sporeName = level === 1 ? "毒胞子" : level === 2 ? "睡眠胞子" : "混乱胞子";

  ml.push(`${mon.name}は衝撃で周囲に${sporeName}を撒き散らした！`);

  const mx = mon.x;
  const my = mon.y;
  const targets = [];

  // 周囲1マス（8マス）にいるプレイヤー
  if (p && (p.hp || 0) > 0 && Math.max(Math.abs(p.x - mx), Math.abs(p.y - my)) === 1) {
    targets.push(p);
  }

  // 周囲1マス（8マス）にいる他のモンスター（生存中、擬態中・自身を除く）
  for (const other of (dg.monsters || [])) {
    if (other && other !== mon && !other.disguisedAsItem && (other.hp || 0) > 0 && Math.max(Math.abs(other.x - mx), Math.abs(other.y - my)) === 1) {
      targets.push(other);
    }
  }

  for (const target of targets) {
    const isPlayer = target === p;
    if (inMagicSealRoom(target.x, target.y, dg)) {
      ml.push(`${isPlayer ? "プレイヤー" : target.name}は魔封じの魔方陣に守られた！`);
      continue;
    }
    if (consumeBarrier(target, ml)) continue;

    if (isPlayer) {
      if ((p.statusImmune || 0) > 0) {
        ml.push(`状態防止中のため${sporeName}を防いだ！`);
        continue;
      }
      if (sporeType === "poison") {
        if (hasRingEffect(p, "antidote_ring")) {
          ml.push("毒消しの指輪が毒胞子を防いだ！");
        } else {
          const res = applyPlayerPoison(p);
          ml.push(statusResultMessage(res, `毒胞子を浴びた！毒状態(${res.turns}ターン)になった！${res.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
        }
      } else if (sporeType === "sleep") {
        if (hasAbility(p.armor, "sleep_proof")) {
          ml.push("防具が睡眠胞子を防いだ！");
        } else if ((p.sleepTurns || 0) > 0) {
          ml.push("すでに眠っている。");
        } else {
          const turns = statusTurns("sleep", { kind: "player" });
          p.sleepTurns = (p.sleepTurns || 0) + turns;
          ml.push(`睡眠胞子を浴びて眠ってしまった！(${turns}ターン)`);
        }
      } else if (sporeType === "confuse") {
        if (hasAbility(p.armor, "confuse_proof")) {
          ml.push("防具が混乱胞子を防いだ！");
        } else {
          const turns = statusTurns("confuse", { kind: "player" });
          if (applyPlayerConfusion(p, turns, ml)) ml.push(`混乱胞子を浴びて混乱してしまった！(${turns}ターン)`);
        }
      }
    } else {
      // モンスター対象
      if (isStatusImmune(target, ml, target.name)) continue;
      if (sporeType === "poison") {
        if (blockLargeMonsterStatus(target, "poison", ml)) continue;
        startLargeMonsterStatusCooldown(target, "poison");
        const turns = statusTurns("poison", { kind: "monster", target });
        target.poisoned = true;
        target.poisonedTurns = (target.poisonedTurns || 0) + turns;
        target.sporePoisonKillerId = mon.id;
        target.sporePoisonKillerName = mon.name;
        if (!target.poisonHalfAtk) {
          target.poisonOrigAtk = target.atk;
          target.poisonHalfAtk = true;
          target.atk = Math.max(1, Math.floor((target.atk || 1) / 2));
        }
        ml.push(`${target.name}は毒胞子を浴びて毒状態になった！(${turns}ターン)`);
      } else if (sporeType === "sleep") {
        if (blockLargeMonsterStatus(target, "sleep", ml)) continue;
        startLargeMonsterStatusCooldown(target, "sleep");
        const turns = statusTurns("sleep", { kind: "monster", target });
        target.sleepTurns = (target.sleepTurns || 0) + turns;
        ml.push(`${target.name}は睡眠胞子を浴びて眠りに落ちた！(${turns}ターン)`);
      } else if (sporeType === "confuse") {
        if (blockLargeMonsterStatus(target, "confuse", ml)) continue;
        startLargeMonsterStatusCooldown(target, "confuse");
        const turns = statusTurns("confuse", { kind: "monster", target });
        target.confusedTurns = (target.confusedTurns || 0) + turns;
        ml.push(`${target.name}は混乱胞子を浴びて混乱した！(${turns}ターン)`);
      }
    }
  }
}

/**
 * マナイーター系モンスターのMP吸収特技。
 * 隣接時にプレイヤーのMPを吸収して自身のHPを回復する。
 * - Lv1（マナイーター）: MP 3 吸収、HP 15 回復
 * - Lv2（マナドレイナー）: MP 5 吸収、HP 25 回復
 * - Lv3（マナヴォイド）: MP 10 吸収、HP 50 回復
 */
export function useManaEaterDrain(m, pl, ml) {
  if (!m || !pl || !ml) return false;
  const lvl = m.monLevel || 1;
  const drainMax = lvl >= 3 ? 10 : lvl === 2 ? 5 : 3;
  const healAmount = lvl >= 3 ? 50 : lvl === 2 ? 25 : 15;
  const curMp = pl.mp || 0;
  const actualDrain = Math.min(curMp, drainMax);
  if (actualDrain > 0 && consumeBarrier(pl, ml)) return true;
  pl.mp = Math.max(0, curMp - drainMax);

  if (actualDrain > 0) {
    const maxHp = m.maxHp || m.hp;
    const healed = Math.min(healAmount, maxHp - m.hp);
    m.hp = Math.min(maxHp, m.hp + healAmount);
    if (healed > 0) {
      ml.push(`${m.name}がマナを吸い取った！MPが${actualDrain}減少し、${m.name}のHPが${healed}回復した！`);
    } else {
      ml.push(`${m.name}がマナを吸い取った！MPが${actualDrain}減少した！`);
    }
    return true;
  } else {
    ml.push(`${m.name}がマナを吸い取ろうとしたが、吸い取れるマナがなかった！`);
    return true;
  }
}

/**
 * ものまね師の位置から見て、コピー元の特技が「実行可能な条件」を満たすか。
 * ラクガキ魔：プレイヤー認識（canSee）ならどこでも試行可（足元失敗は実行時に処理）
 * アーチャー／杖／水鉄砲／突進：一直線
 * ドラゴンLv1：一直線、Lv2：同部屋、Lv3：同フロア
 * ルカチュウ等（部屋範囲）：同部屋
 * ワッカ系：特技の射程内
 * 隣接限定：プレイヤー隣接時
 */
export function canMimicSourceSkill(src, m, dg, pl, opts = {}, ctx = {}) {
  if (!src || !m || !pl) return false;
  /* コピー元(src)が封印やバーサークであっても、ものまね師本人が封印・バーサークでなければ真似可能 */
  const canSee = !!ctx.canSee;
  const sameRoom = !!ctx.sameRoom;
  const plOnSanc = !!ctx.plOnSanc;
  const plOnBlessedSanc = !!ctx.plOnBlessedSanc;
  const subtype = src.subtype;
  const baseKind = src.baseKind;
  const monLevel = src.monLevel || 1;
  const adx = pl.x - m.x, ady = pl.y - m.y;
  const lineLen = Math.max(Math.abs(adx), Math.abs(ady));
  const inLine = adx === 0 || ady === 0 || Math.abs(adx) === Math.abs(ady);
  const adjPl = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
  const orthoLine = adx === 0 || ady === 0;

  /* ラクガキ魔：認識していればどこでも真似る（失敗位置なら実行時に失敗メッセージ） */
  if (subtype === "pentaclePainter") return canSee;

  /* ルカチュウ等：部屋内範囲 → 同部屋かつ認識 */
  if (subtype === "defhalf") return canSee && sameRoom;
  if (subtype === "supporter") return canSee && sameRoom;
  if (subtype === "armorbreath") {
    return canSee && !inMagicSealRoom(src.x, src.y, dg) && armorBreathTargets(m, dg).length > 0;
  }
  if (subtype === "diamondweapon") {
    return canSee && !inMagicSealRoom(src.x, src.y, dg) && diamondWeaponTargets(m, dg).length > 0;
  }

  /* アーチャー・水鉄砲：一直線＋射程 */
  if (subtype === "archer") {
    return hasMonsterProjectileAmmo(src) && canSee && !plOnBlessedSanc && inLine && lineLen >= 1 && lineLen <= 10;
  }
  if (subtype === "watergunner") {
    return canSee && !plOnBlessedSanc && inLine && lineLen >= 1 && lineLen <= 8;
  }

  /* ワッカ系：射程内（ホーミングなので一直線不要） */
  if (subtype === "stonethrow") {
    const range = monLevel >= 3 ? 10 : monLevel >= 2 ? 5 : 3;
    return hasMonsterProjectileAmmo(src) && canSee && !plOnBlessedSanc && lineLen <= range;
  }

  /* 薬投げ：一直線＋射程 */
  if (subtype === "potionthrow") {
    const range = potionThrowRange(src, dg, pl);
    return hasMonsterProjectileAmmo(src) && canSee && !plOnBlessedSanc && inLine && lineLen <= range;
  }

  /* 杖使い：一直線 */
  if (subtype === "wanduser") {
    return canSee && !plOnBlessedSanc && inLine && lineLen >= 1 && lineLen <= 10 && !!opts.monsterWandFn;
  }

  /* 催眠術：Lv1/2は隣接、Lv3は視界内の一直線上から次の行動を強制する */
  if (subtype === "hypnotist") {
    return canHypnotistUse(src, pl, { canSee, plOnSanc, plOnBlessedSanc });
  }

  /* 危険な花びら：レベルごとの睡眠特技の射程をそのまま模倣する */
  if (subtype === "dangerousPetal") {
    return canDangerousPetalUse(src, pl, { canSee, sameRoom, plOnSanc, plOnBlessedSanc, dg });
  }

  /* 突進：一直線・距離2以上（最初の一歩が壁・水で塞がれていないこと） */
  if (subtype === "charger") {
    return canSee && !plOnSanc && inLine && lineLen >= 2 &&
      canMonsterChargeFirstStep(m, dg, pl, Math.sign(adx), Math.sign(ady));
  }

  /* ドラゴン／氷竜：Lv1一直線 / Lv2同部屋 / Lv3同フロア（距離2以上） */
  if (baseKind === "dragon" || baseKind === "icedragon" || baseKind === "im_boss_salamander") {
    if (lineLen < 2 || plOnBlessedSanc) return false;
    if (baseKind === "im_boss_salamander") return canSee && inLine;
    if (monLevel >= 3) return true;
    if (monLevel >= 2) return canSee && sameRoom;
    return canSee && inLine;
  }

  /* 衛兵：直交一直線で暗闇薬 */
  if (src.type === "guard") {
    return canSee && !plOnBlessedSanc && orthoLine && lineLen >= 2 && lineLen <= 8;
  }

  /* 隣接限定特技 */
  if (subtype && _MIMIC_ADJ_SUBTYPES.has(subtype)) {
    if (subtype === "itempusher") return adjPl && !plOnSanc && !plOnBlessedSanc && hasInventorySpaceForMonsterGift(pl);
    if (subtype === "trapmaster") return adjPl && !plOnSanc && !plOnBlessedSanc && trapmasterStockLeft(m) > 0;
    return adjPl && !plOnSanc && !plOnBlessedSanc;
  }

  /* 罠投げ：隣接＋射程内に罠 */
  if (subtype === "trapthrower") {
    if (!adjPl || plOnSanc || plOnBlessedSanc || !opts.fireTrapFn) return false;
    const range = monLevel >= 3 ? 10 : monLevel >= 2 ? 5 : 3;
    return !!(dg.traps?.some((t) =>
      t.revealed &&
      Math.max(Math.abs(t.x - m.x), Math.abs(t.y - m.y)) <= range &&
      Math.max(Math.abs(t.x - pl.x), Math.abs(t.y - pl.y)) >= 2
    ));
  }

  /* 敵投げ：射程内＋隣接に他モンスター（大型・強制移動無効・擬態中は除外） */
  if (subtype === "monsterthrow") {
    const range = monLevel >= 3 ? 10 : monLevel >= 2 ? 5 : 3;
    return canSee && lineLen <= range &&
      (dg.monsters || []).some((o) =>
        o !== m && o !== src && (o.hp || 0) > 0 && !o.forcedMoveImmune && !o.disguisedAsItem && monsterBodySize(o) <= 1 &&
        Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y)) === 1
      );
  }

  /* 実装済みでない特技は真似対象にしない（宣言だけして通常攻撃に落とさない） */
  return false;
}

/**
 * moveOnly 用：実行可能な隣接特技があれば 50% で予約してその場に留まる。
 * （移動すると攻撃フェーズがスキップされ、プレイヤー非隣接時にものまねできなくなる）
 */
export function tryReserveMimicSkill(m, dg, pl, opts = {}, ctx = {}) {
  if (!m || m.subtype !== "mimic" || m.sealed || isMonsterBerserk(m)) return false;
  if (m.turnAttacks >= monEffectiveMaxAttacks(m)) return false;
  const sources = getAdjacentMimicSources(m, dg).filter((src) =>
    canMimicSourceSkill(src, m, dg, pl, opts, ctx),
  );
  if (!sources.length) return false;
  if (!(m.alwaysUseSpecial || Math.random() < 0.5)) return false;
  const src = pick(sources);
  m._mimicReady = true;
  m._mimicSourceId = src.id;
  return true;
}

/**
 * コピー元の特技を一時的に借りて1回だけ使用を試みる。
 * 成功（特技の試行自体を行った）ら true。条件外・抽選外れは false（通常AIへ）。
 * 宣言後に通常攻撃へフォールスルーしないよう、試行可能なものだけ選ぶ。
 * ctx.forceReady: moveOnly で予約済みなら再抽選せず実行する。
 */
function canMonsterChargeFirstStep(m, dg, pl, dx, dy) {
  const nx = m.x + dx, ny = m.y + dy;
  if (!inBounds(nx, ny)) return false;
  if (nx === pl.x && ny === pl.y) return true;
  if (dg.monsters?.some(o => o !== m && monsterOccupiesCell(o, nx, ny))) return true;
  const float = monEffectiveFloat(m) && (monEffectiveMagicImmune(m) || !hasGravityPentacle(dg, m.x, m.y));
  return canEnter(dg.map, nx, ny, float, dg, monEffectiveWaterWalker(m));
}

/** 突進（charger／ものまね師）を実行する共通処理 */
function performMonsterChargeRush(m, dg, pl, ml, {
  dx,
  dy,
  plOnSanc = false,
  consumeTurnAttackOnEmpty = false,
  playerHitMsg,
  onHit,
  onMiss,
  luFn,
} = {}) {
  const level = m.monLevel || 1;
  const range = level >= 3 ? 8 : level >= 2 ? 5 : 3;
  const float = monEffectiveFloat(m) && (monEffectiveMagicImmune(m) || !hasGravityPentacle(dg, m.x, m.y));
  const waterWalker = monEffectiveWaterWalker(m);
  const startX = m.x, startY = m.y;
  let moved = 0;
  let hitPlayer = false, hitMonster = null, hitMonsterDmg = 0;
  for (let i = 0; i < range; i++) {
    const nx = m.x + dx, ny = m.y + dy;
    if (nx < 0 || nx >= MW || ny < 0 || ny >= MH) break;
    if (dg.map[ny]?.[nx] === T.WALL || dg.map[ny]?.[nx] === T.BWALL) break;
    if (nx === pl.x && ny === pl.y) {
      hitPlayer = true;
      break;
    }
    const other = dg.monsters.find(o => o !== m && monsterOccupiesCell(o, nx, ny));
    if (other) {
      hitMonster = other;
      hitMonsterDmg = monScaleOutgoingDamage(
        m,
        Math.max(1, calcAtkDefDmg(m.atk, other.def || 0, { defWeight: 1, variance: false }) + rng(-1, 1)),
      );
      break;
    }
    if (!canEnter(dg.map, nx, ny, float, dg, waterWalker)) break;
    if (monsterBodySize(m) > 1 && !inMagicSealRoom(m.x, m.y, dg) && monsterBodyOverlapsSanctuary(dg, m, nx, ny)) break;
    m.x = nx; m.y = ny; moved++;
  }
  /* 突進移動のログを、衝突・ダメージ・撃破のログより先に出す。 */
  if (moved > 0) {
    m._chargerMoveAnimation = { fromX: startX, fromY: startY, toX: m.x, toY: m.y };
    ml.push(`${m.name}が突進した！`);
  }
  if (hitPlayer) {
    if (!plOnSanc) {
      if (!consumeTurnAttackOnEmpty) m.turnAttacks++;
      monsterAttackPlayer(m, dg, pl, ml, playerHitMsg, { onPlayerHit: onHit, onPlayerMiss: onMiss, luFn });
    }
  } else if (hitMonster) {
    if (!consumeTurnAttackOnEmpty) m.turnAttacks++;
    applyDamageToMonster(hitMonster, hitMonsterDmg, {
      isPhysical: true,
      attacker: m,
      dungeon: dg,
      player: pl,
      messages: ml,
      killIfDead: true,
      luFn: luFn || null,
      onDamage: (damage) => {
        ml.push(`${m.name}が突進して${hitMonster.name}に当たった！${damage}ダメージ！`);
      },
    });
  }
}

export function tryMimicAdjacentSkill(m, dg, pl, ml, opts = {}, ctx = {}) {
  if (!m || m.subtype !== "mimic" || m.sealed || isMonsterBerserk(m)) return false;
  if (ctx.moveOnly) return false;
  if (m.turnAttacks >= monEffectiveMaxAttacks(m)) return false;

  const forceReady = !!(ctx.forceReady || m._mimicReady);
  const preferredId = ctx.preferredSourceId ?? m._mimicSourceId;
  delete m._mimicReady;
  delete m._mimicSourceId;

  let sources = getAdjacentMimicSources(m, dg).filter((src) =>
    canMimicSourceSkill(src, m, dg, pl, opts, ctx),
  );
  if (!sources.length) {
    const playerAdjacent = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) <= 1;
    if (forceReady || (playerAdjacent && (m.alwaysUseSpecial || Math.random() < 0.5))) {
      consumeFailedMonsterSpecial(m, ml, "はまねできる特技を探したが、見つからなかった！");
      return true;
    }
    return false;
  }
  /* 予約時に選んだソースがまだ有効なら優先 */
  if (preferredId != null) {
    const pref = sources.find((s) => s.id === preferredId);
    if (pref) sources = [pref];
  }
  /* 予約済みなら再抽選しない。未予約（both フェーズ等）は 50% */
  if (!forceReady && !(m.alwaysUseSpecial || Math.random() < 0.5)) return false;

  const src = pick(sources);
  ml.push(`${m.name}が${src.name}のものまねをした！`);

  const bak = {
    subtype: m.subtype,
    wandEffect: m.wandEffect,
    randomStatusWands: m.randomStatusWands,
    randomElementalWands: m.randomElementalWands,
    baseKind: m.baseKind,
    monLevel: m.monLevel,
    type: m.type,
    alwaysUseSpecial: m.alwaysUseSpecial,
  };
  m.subtype = src.subtype;
  m.wandEffect = src.wandEffect;
  m.randomStatusWands = src.randomStatusWands;
  m.randomElementalWands = src.randomElementalWands;
  m.baseKind = src.baseKind;
  m.monLevel = src.monLevel || 1;
  if (src.type === "guard") m.type = "guard";
  m.alwaysUseSpecial = true;

  try {
    const used = forceMonsterCopiedSpecial(m, dg, pl, ml, opts, ctx);
    /* 条件通過後は必ず行動消費扱い（失敗メッセージ込み）。通常攻撃へ落とさない */
    if (!used) {
      m.turnAttacks++;
      ml.push(`${m.name}の特技はうまく決まらなかった！`);
    }
    return true;
  } finally {
    m.subtype = bak.subtype;
    m.wandEffect = bak.wandEffect;
    m.randomStatusWands = bak.randomStatusWands;
    m.randomElementalWands = bak.randomElementalWands;
    m.baseKind = bak.baseKind;
    m.monLevel = bak.monLevel;
    m.type = bak.type;
    m.alwaysUseSpecial = bak.alwaysUseSpecial;
  }
}

/** 一時的に付与された subtype/baseKind で特技を1回試す（試行したら true） */
function forceMonsterCopiedSpecial(m, dg, pl, ml, opts = {}, ctx = {}) {
  if (m.turnAttacks >= monEffectiveMaxAttacks(m)) return false;
  const canSee = !!ctx.canSee;
  const _plOnSanc = !!ctx.plOnSanc;
  const _plOnBlessedSanc = !!ctx.plOnBlessedSanc;
  const _sameRoom = !!ctx.sameRoom;
  const _onHit = opts.onPlayerHit;
  const _onMiss = opts.onPlayerMiss;
  const _luFn = opts.luFn || (() => {});
  const rooms = dg.rooms;
  const adx = pl.x - m.x, ady = pl.y - m.y;
  const lineLen = Math.max(Math.abs(adx), Math.abs(ady));
  const inLine = adx === 0 || ady === 0 || Math.abs(adx) === Math.abs(ady);
  const adjPl = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;

  if (m.subtype === "itempusher" && adjPl && !_plOnSanc && !_plOnBlessedSanc && hasInventorySpaceForMonsterGift(pl)) {
    m.turnAttacks++;
    pushChargedFuzzball(m, pl, ml);
    return true;
  }

  /* ── ラクガキ魔：認識中なら足元に魔方陣（失敗位置なら失敗メッセージで行動消費） ── */
  if (m.subtype === "pentaclePainter" && canSee) {
    m.turnAttacks++;
    const _ppSeal = inMagicSealRoom(m.x, m.y, dg);
    if (_ppSeal) {
      ml.push(`${m.name}の魔方陣が魔封じの魔方陣に封じられた！`);
      return true;
    }
    if (isPentacleDrawBlocked(dg, m.x, m.y)) {
      ml.push(`${m.name}が魔方陣を描こうとしたが足元に別のものがあって失敗した！`);
      return true;
    }
    const _ppLv = m.monLevel || 1;
    const _ppKinds1 = [["heal_aura","回復の魔方陣"],["stone_throw","石飛ばしの魔方陣"],["equal_speed","等速の魔方陣"],["light","明かりの魔方陣"]];
    const _ppKinds2 = [["trap_gen","罠の魔方陣"],["gravity","重力の魔方陣"],["farcast","遠投の魔方陣"],["dodge","みかわしの魔方陣"]];
    const _ppKinds3 = [["sanctuary","聖域の魔方陣"],["light","明かりの魔方陣"],["heal_aura","回復の魔方陣"],["teleport_trap","テレポートの魔方陣"]];
    const _ppPool = _ppLv >= 3 ? _ppKinds3 : _ppLv >= 2 ? _ppKinds2 : _ppKinds1;
    const [_ppKind, _ppName] = pick(_ppPool);
    const _ppCursed = _ppLv >= 3;
    dg.pentacles = dg.pentacles || [];
    dg.pentacles.push({ x: m.x, y: m.y, painterId: m.id, kind: _ppKind, name: _ppName, blessed: false, cursed: _ppCursed, ...(_ppKind === "stone_throw" ? { stoneAmmo: rng(6, 12) } : {}) });
    ml.push(`${m.name}が足元に${_ppName}を描いた！`);
    return true;
  }

  /* ── ルカチュウ：同部屋で防御半減魔法 ── */
  if (m.subtype === "defhalf" && canSee && _sameRoom) {
    return useDefenseHalvingMagic(m, dg, pl, ml, _plOnBlessedSanc);
  }

  /* ── armorbreath：自分または隣接する味方の防御力を上げる ── */
  if (m.subtype === "armorbreath" && canSee && !inMagicSealRoom(m.x, m.y, dg)) {
    return useArmorBreath(m, dg, ml);
  }

  /* ── diamondweapon：自分または隣接する味方の攻撃力を上げる ── */
  if (m.subtype === "diamondweapon" && canSee && !inMagicSealRoom(m.x, m.y, dg)) {
    return useDiamondWeapon(m, dg, ml);
  }

  /* ── 催眠術使い：プレイヤーの次の行動を奪う ── */
  if (m.subtype === "hypnotist" && canHypnotistUse(m, pl, { canSee, plOnSanc: _plOnSanc, plOnBlessedSanc: _plOnBlessedSanc })) {
    return useHypnosis(m, dg, pl, ml);
  }

  /* ── 危険な花びら：レベル別射程の眠りの花粉 ── */
  if (m.subtype === "dangerousPetal" && canDangerousPetalUse(m, pl, {
    canSee, sameRoom: _sameRoom, plOnSanc: _plOnSanc, plOnBlessedSanc: _plOnBlessedSanc, dg,
  })) {
    return useDangerousPetalSleep(m, dg, pl, ml);
  }

  /* ── ドラゴン／氷竜ブレス ── */
  if ((m.baseKind === "dragon" || m.baseKind === "im_boss_salamander" || m.baseKind === "icedragon") && !_plOnBlessedSanc) {
    const _dfLvl = m.monLevel || 1;
    let _canFire = false;
    if (lineLen >= 2) {
      if (m.baseKind === "im_boss_salamander") {
        _canFire = canSee && inLine;
      } else if (_dfLvl >= 3) {
        _canFire = true;
      } else if (_dfLvl >= 2) {
        _canFire = canSee && _sameRoom;
      } else {
        _canFire = canSee && inLine;
      }
    }
    if (_canFire) {
      m.turnAttacks++;
      if (m.baseKind === "icedragon") monsterIceBreath(m, dg, pl, ml, _onHit);
      else monsterDragonFire(m, dg, pl, ml, _onHit);
      return true;
    }
  }

  /* 遠距離特技（視界あり前提が多い） */
  if (canSee) {
    if (m.subtype === "archer" && hasMonsterProjectileAmmo(m) && !_plOnBlessedSanc && inLine && lineLen >= 1 && lineLen <= 10) {
      m.turnAttacks++;
      monsterShootArrow(m, dg, pl, ml, opts);
      return true;
    }
    if (m.subtype === "watergunner" && !_plOnBlessedSanc && inLine && lineLen >= 1 && lineLen <= 8) {
      m.turnAttacks++;
      monsterShootWaterGun(m, dg, pl, ml, _luFn);
      return true;
    }
    if (m.subtype === "stonethrow" && hasMonsterProjectileAmmo(m) && !_plOnBlessedSanc) {
      const _stLvl = m.monLevel || 1;
      const _stRange = _stLvl >= 3 ? 10 : _stLvl >= 2 ? 5 : 3;
      if (lineLen <= _stRange) {
        m.turnAttacks++;
        monsterThrowStone(m, dg, pl, ml, opts);
        return true;
      }
    }
    if (m.subtype === "potionthrow" && hasMonsterProjectileAmmo(m) && !_plOnBlessedSanc) {
      const _ptRange = potionThrowRange(m, dg, pl);
      if (inLine && lineLen <= _ptRange) {
        m.turnAttacks++;
        monsterThrowPotion(m, dg, pl, ml, opts.bbFn, opts.fireTrapFn);
        return true;
      }
    }
    if (m.subtype === "wanduser" && inLine && lineLen >= 1 && lineLen <= 10 && opts.monsterWandFn && !_plOnBlessedSanc) {
      const _wSeal = inMagicSealRoom(m.x, m.y, dg);
      if (!_wSeal) {
        m.turnAttacks++;
        opts.monsterWandFn(m, Math.sign(adx), Math.sign(ady));
        return true;
      }
      m.turnAttacks++;
      ml.push(`${m.name}の魔法が魔封じの魔方陣に封じられた！`);
      return true;
    }
    if (m.subtype === "charger" && inLine && lineLen >= 2) {
      m.turnAttacks++;
      performMonsterChargeRush(m, dg, pl, ml, {
        dx: Math.sign(adx),
        dy: Math.sign(ady),
        plOnSanc: _plOnSanc,
        consumeTurnAttackOnEmpty: true,
        playerHitMsg: d => `${m.name}が突進して${d}ダメージ！`,
        onHit: _onHit,
        onMiss: _onMiss,
        luFn: _luFn,
      });
      return true;
    }
    if (m.type === "guard" && !_plOnBlessedSanc && (adx === 0 || ady === 0) && lineLen >= 2 && lineLen <= 8) {
      m.turnAttacks++;
      monsterThrowPotion(m, dg, pl, ml, opts.bbFn, opts.fireTrapFn, {
        potion: { name: "暗闇の薬", effect: "darkness", value: 20, tile: 16 },
        message: `${m.name}が暗闇の薬を投げた！`,
        color: "#334466",
      });
      return true;
    }
  }

  /* 隣接向け特技 */
  if (adjPl) {
    if (m.subtype === "tripper") {
      m.turnAttacks++;
      ml.push(`${m.name}が足払いを繰り出した！`);
      applyPlayerTrip(pl, dg, ml, {
        cause: `${m.name}の足払いにより`,
        checkFloat: true,
        luFn: _luFn,
      });
      return true;
    }
    if (m.subtype === "ruster") {
      m.turnAttacks++;
      const _eq = pl.weapon || pl.armor;
      if (_eq?._hitokuibako && !hasAbility(_eq, "no_degrade")
        && revealHitokuibakoOnItemChange(dg, _eq, pl, ml)) {
        /* 錆の代わりに出現 */
      } else if (_eq && !hasAbility(_eq, "no_degrade")) {
        const _op = _eq.plus || 0;
        _eq.plus = _op - 1;
        ml.push(`${m.name}が${_eq.name}を錆びさせた！${formatEquipmentPlusChange(_eq, _op, _eq.plus)}`);
      } else {
        ml.push(`${m.name}が錆を飛ばしたが効果がなかった！`);
      }
      return true;
    }
    if (m.subtype === "thief") {
      m.turnAttacks++;
      if (rollAntiSteal(pl)) {
        ml.push(`護盗の鎧が${m.name}の盗みを防いだ！`);
      } else if (pl.inventory?.length) {
        const cands = pl.inventory.filter(canStealInventoryItem);
        if (cands.length) {
          if (consumeBarrier(pl, ml)) return true;
          const stolen = cands[rng(0, cands.length - 1)];
          const idx = pl.inventory.indexOf(stolen);
          detachPlayerEquipment(pl, stolen);
          if (idx !== -1) pl.inventory.splice(idx, 1);
          placeItemAt(dg, m.x, m.y, stolen, ml, new Set());
          ml.push(`${m.name}が${stolen.name}を盗んだ！`);
        } else {
          ml.push(`${m.name}は盗めるものを持っていなかった！`);
        }
      } else {
        ml.push(`${m.name}は盗めるものを持っていなかった！`);
      }
      return true;
    }
    if (m.subtype === "knocker" && !_plOnSanc && !_plOnBlessedSanc) {
      m.turnAttacks++;
      monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, {
        onPlayerHit: _onHit,
        onPlayerMiss: _onMiss,
        luFn: _luFn,
        fireTrapFn: opts.fireTrapFn,
      });
      return true;
    }
    if (m.subtype === "berserker" && !_plOnSanc && !_plOnBlessedSanc) {
      m.turnAttacks++;
      const _bt = statusTurns("berserker", { kind: "monster", target: m });
      m.berserkerTurns = (m.berserkerTurns || 0) + _bt;
      ml.push(`${m.name}がバーサークした！(${_bt}ターン)`);
      monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      return true;
    }
    /* 罠師：隣接に罠設置 */
    if (m.subtype === "trapmaster") {
      if (trapmasterStockLeft(m) <= 0) return false;
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dx, dy] of dirs) {
        const nx = m.x + dx, ny = m.y + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        if (dg.map[ny]?.[nx] !== T.FLOOR) continue;
        if (dg.items?.some((item) => item.x === nx && item.y === ny)) continue;
        if (dg.traps?.some((t) => t.x === nx && t.y === ny)) continue;
        if (nx === pl.x && ny === pl.y) continue;
        const tmpl = pick(trapPoolForDungeon(dg.dungeonType ?? null, Math.max(1, Math.floor(Number(pl?.depth) || 1))));
        if (!tmpl) break;
        dg.traps = dg.traps || [];
        dg.traps.push(buildTrapmasterTrap(tmpl, nx, ny, dg, pl));
        consumeTrapmasterStock(m);
        m.turnAttacks++;
        ml.push(`${m.name}が罠を仕掛けた！`);
        return true;
      }
      m.turnAttacks++;
      ml.push(`${m.name}は罠を仕掛ける場所がなかった！`);
      return true;
    }
    /* マナイーター：隣接時にMP吸収＆回復 */
    if (m.subtype === "manaEater" && !_plOnSanc && !_plOnBlessedSanc) {
      m.turnAttacks++;
      useManaEaterDrain(m, pl, ml);
      return true;
    }
  }

  /* サポーター：同室でバフ */
  if (m.subtype === "supporter" && canSee && _sameRoom) {
    m.turnAttacks++;
    let buffed = 0;
    for (const o of dg.monsters) {
      if (o === m || o.hp <= 0) continue;
      if (Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y)) <= 3 && !consumeBarrier(o, ml)) {
        o.atk = (o.atk || 0) + 3;
        buffed++;
      }
    }
    ml.push(buffed > 0 ? `${m.name}が周囲の敵を鼓舞した！` : `${m.name}が鼓舞したが効果はなかった。`);
    return true;
  }

  return false;
}

function npcCanStandAt(monster, dungeon, player, x, y, float = false) {
  return inBounds(x, y) && !(player && x === player.x && y === player.y) &&
    canEnter(dungeon.map, x, y, float, dungeon, monEffectiveWaterWalker(monster)) &&
    !dungeon.monsters.some(other => other !== monster && monsterOccupiesCell(other, x, y));
}

function npcCanAttackMonster(monster, target, dungeon, x = monster.x, y = monster.y) {
  if (monsterBodySize(target) > 1) return monsterCanInteractAtRange(target, dungeon, x, y, 1);
  return monsterPointDistance(target, x, y) <= 1 &&
    !isOpaqueMonsterSightTile(dungeon, x, y) &&
    !isOpaqueMonsterSightTile(dungeon, target.x, target.y) &&
    giantLineOfSight(dungeon, x, y, target.x, target.y);
}

function npcApproachStep(monster, target, dungeon, player, float = false) {
  const points = new Map();
  for (const cell of monsterBodyCells(target)) {
    for (const [dx, dy] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]) {
      const x = cell.x + dx, y = cell.y + dy;
      if (monsterOccupiesCell(target, x, y) || !npcCanStandAt(monster, dungeon, player, x, y, float)) continue;
      if (!npcCanAttackMonster(monster, target, dungeon, x, y)) continue;
      points.set(`${x},${y}`, { x, y });
    }
  }
  const candidates = [...points.values()].sort((a, b) =>
    Math.max(Math.abs(a.x - monster.x), Math.abs(a.y - monster.y)) -
    Math.max(Math.abs(b.x - monster.x), Math.abs(b.y - monster.y))
  );
  for (const point of candidates) {
    const next = bfsNext(dungeon.map, dungeon.monsters, monster.x, monster.y, point.x, point.y,
      monster, 40, dungeon.pentacles, float, null, false, dungeon.rooms, dungeon);
    if (next && npcCanStandAt(monster, dungeon, player, next.x, next.y, float)) return next;
  }
  return null;
}

function endNpcRetaliation(npc) {
  const returnState = npc._npcRetaliationReturnState || "friendly";
  npc.state = returnState;
  npc.speed = npc._npcRetaliationReturnSpeed ?? npc.baseSpeed ?? 1;
  npc.aware = npc._npcRetaliationReturnAware ?? (returnState === "hostile");
  if (npc._npcRetaliationReturnLastPos) {
    npc.lastPx = npc._npcRetaliationReturnLastPos.x;
    npc.lastPy = npc._npcRetaliationReturnLastPos.y;
  }
  if (!isWanderingNpc(npc)) {
    npc._npcReturningHome = npc._npcRetaliationReturnPos ||
      (npc.homePos ? { ...npc.homePos } : { x: npc.x, y: npc.y });
  }
  delete npc._npcRetaliationTargetId;
  delete npc._npcRetaliationReturnState;
  delete npc._npcRetaliationReturnSpeed;
  delete npc._npcRetaliationReturnAware;
  delete npc._npcRetaliationReturnLastPos;
  delete npc._npcRetaliationReturnPos;
}

function npcRetaliationAI(monster, dungeon, player, messages, opts, float) {
  if (monster.type !== "shopkeeper") return false;
  let target = monster._npcRetaliationTargetId
    ? dungeon.monsters.find(other => other.id === monster._npcRetaliationTargetId && other.hp > 0)
    : null;
  if (monster._npcRetaliationTargetId && !target) endNpcRetaliation(monster);

  if (target) {
    monster.aware = true;
    monster.lastPx = target.x;
    monster.lastPy = target.y;
    if (npcCanAttackMonster(monster, target, dungeon)) {
      if (!opts.moveOnly && monster.turnAttacks < monEffectiveMaxAttacks(monster)) {
        if (isAttackSealed(monster)) {
          messages.push(`${monster.name}は攻撃が封印されていて殴れない！`);
        } else {
          monster.turnAttacks++;
          if (checkMonsterEvasion(target, { baseMissRate: 0.10 })) {
            messages.push(`${monster.name}の${target.name}への攻撃は外れた！`);
          } else {
            const rawDmg = monScaleOutgoingDamage(monster, Math.max(1, calcAtkDefDmg(monster.atk || 1, target.def || 0, { defWeight: 1 }) + rng(-1, 1)));
            const res = applyDamageToMonster(target, rawDmg, {
              isPhysical: true,
              skipBarrier: true,
              attacker: monster,
              dungeon,
              player,
              messages,
              killIfDead: true,
              luFn: opts.luFn || (() => {}),
            });
            messages.push(`${monster.name}が${target.name}を攻撃！${res.damage}ダメージ！`);
          }
        }
      }
      return true;
    }
    if (!opts.attackOnly) {
      const next = npcApproachStep(monster, target, dungeon, player, float);
      if (next) {
        monster.dir = { x: next.x - monster.x, y: next.y - monster.y };
        monster.x = next.x;
        monster.y = next.y;
      }
    }
    return true;
  }

  if (monster._npcReturningHome) {
    if (opts.attackOnly) return true;
    const desired = monster._npcReturningHome;
    if (!npcCanStandAt(monster, dungeon, player, desired.x, desired.y, float)) {
      /* 定位置がプレイヤーや敵に塞がれている間は帰還を継続する。 */
      return true;
    }
    if (monster.x === desired.x && monster.y === desired.y) {
      delete monster._npcReturningHome;
      return false;
    }
    const next = bfsNext(dungeon.map, dungeon.monsters, monster.x, monster.y, desired.x, desired.y,
      monster, 40, dungeon.pentacles, float, null, false, dungeon.rooms, dungeon);
    if (next && npcCanStandAt(monster, dungeon, player, next.x, next.y, float)) {
      monster.dir = { x: next.x - monster.x, y: next.y - monster.y };
      monster.x = next.x;
      monster.y = next.y;
      if (monster.x === desired.x && monster.y === desired.y) delete monster._npcReturningHome;
    }
    return true;
  }
  return false;
}

function strifeRingTarget(monster, dungeon, player) {
  if (!monster || !dungeon || !player || !hasRingEffect(player, "strife_ring") ||
      monsterDistance(monster, player) > 3) return null;
  const playerOnSanctuary = !inMagicSealRoom(player.x, player.y, dungeon) &&
    dungeon.pentacles?.some((pentacle) => pentacle.kind === "sanctuary" &&
      pentacle.x === player.x && pentacle.y === player.y);
  if (!playerOnSanctuary && monsterCanInteractAtRange(monster, dungeon, player.x, player.y, 1)) {
    return player;
  }
  const adjacentCreatures = (dungeon.monsters || []).filter((other) => {
    if (other === monster || other.hp <= 0 || monsterDistance(monster, other) !== 1) return false;
    if (monsterBodySize(monster) <= 1) return true;
    return monsterBodyCells(other).some((cell) =>
      monsterCanInteractAtRange(monster, dungeon, cell.x, cell.y, 1)
    );
  });
  return pick(adjacentCreatures) || null;
}

function strifeRingPlayerThreat(monster, dungeon, player, opts, context) {
  if (!monster || !dungeon || !player || !hasRingEffect(player, "strife_ring") ||
      monsterDistance(monster, player) > 3) return false;
  if (monsterCanInteractAtRange(monster, dungeon, player.x, player.y, 1) && !context.plOnSanc) return true;
  if (!context.canSee || context.plOnBlessedSanc) return false;
  if (monster._rangedAttackThisTurn) return true;
  const dx = player.x - monster.x, dy = player.y - monster.y;
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  const inLine = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
  const level = monster.monLevel || 1;
  const rangedSubtypes = new Set([
    "archer", "charger", "dangerousPetal", "defhalf", "hypnotist", "monsterthrow",
    "potionthrow", "stonethrow", "trapthrower", "wanduser", "waterFlower", "watergunner",
  ]);
  if (rangedSubtypes.has(monster.subtype) &&
      canMimicSourceSkill(monster, monster, dungeon, player, opts, context)) return true;
  if (monster.subtype === "waterFlower" && !monster.sealed && context.canSee && context.sameRoom) return true;
  if (monster.subtype === "mimic" && getAdjacentMimicSources(monster, dungeon).some((source) =>
    (rangedSubtypes.has(source.subtype) || ["dragon", "icedragon", "im_boss_salamander"].includes(source.baseKind) || source.type === "guard") &&
    canMimicSourceSkill(source, monster, dungeon, player, opts, context)
  )) return true;
  if (monster.subtype === "puller" && !monster.sealed && distance >= 2 &&
      distance <= (level >= 3 ? 8 : level >= 2 ? 6 : 4)) return true;
  if (monster.subtype === "itemThrower" && monster.carriedItem && !monster.sealed && context.canSee && inLine &&
      distance >= 2 && distance <= itemThrowerRange(monster)) return true;
  if (monster.subtype === "itempusher" && level >= 3 && !monster.sealed &&
      !context.plOnBlessedSanc && inLine && distance >= 2 && distance <= 10) return true;
  if (monster.subtype === "potRaider" && level >= 2 && !monster.sealed &&
      potRaiderStockLeft(monster) > 0 && !context.plOnBlessedSanc && ((level === 2 && inLine && distance >= 2 && distance <= 3) ||
        (level >= 3 && distance >= 2 && distance <= 4))) return true;
  if (monster.type === "guard" && !monster.sealed && (dx === 0 || dy === 0) &&
      distance >= 2 && distance <= 8) return true;
  if (monster.baseKind === "boss_darkbullet" && !monster.sealed && inLine &&
      distance >= 2 && distance <= 10) return true;
  if ((monster.baseKind === "dragon" || monster.baseKind === "icedragon" ||
       monster.baseKind === "im_boss_salamander" || monster.baseKind === "boss_korgon") &&
      !monster.sealed && distance >= 2 && (monster.baseKind === "boss_korgon"
        ? !!dragonBreathOrigin(monster, player)
        : level >= 3 || (level >= 2 && context.sameRoom) || inLine)) return true;
  if (monster.baseKind === "boss_batteringram" && !monster.sealed &&
      monsterCanInteractAtRange(monster, dungeon, player.x, player.y, 2) && canCastPetroBreath(monster, dungeon)) return true;
  if (monster.baseKind === "boss_chiranikuttsunnoku" && canUseChiranikuttsunnokuSpecial(monster) &&
      getVenomStingOriginAndDir(monster, dungeon, player)) return true;
  if (monster.baseKind === "boss_taisaijin" && canUseTaisaijinSpecial(monster) &&
      isTaisaijinFarLine(monster, dungeon, player)) return true;
  if (monster.baseKind === "boss_ohplenty" && canUseOhplentySpecial(monster) &&
      isOhplentyFarLine(monster, dungeon, player)) return true;
  if (monster.baseKind === "boss_mireu" && canUseMireuSpecial(monster) &&
      (isMireuFarLine(monster, dungeon, player) || (context.canSee && canCastMeteor(monster, dungeon)))) return true;
  if (monster.baseKind === "boss_krakenbio" && !monster.sealed && context.canSee &&
      ((inLine && distance >= 1 && distance <= 19) ||
       (dungeon.map?.[monster.y]?.[monster.x] === T.WATER && context.sameRoom))) return true;
  if (monster.baseKind === "boss_pyrobolos" && !monster.sealed && !isAttackSealed(monster) &&
      !context.plOnBlessedSanc && context.canSee && inLine && distance >= 2 && distance <= 10 &&
      !(dungeon.traps || []).some(trap => trap.effect === "bone" && trap.pyrobolosGroupId === monster.pyrobolosGroupId)) return true;
  if (monster.baseKind === "boss_gwen_veteran" && !monster.sealed && !isAttackSealed(monster) &&
      !context.plOnBlessedSanc && context.canSee && inLine && distance >= 2 && distance <= 10 &&
      (hasMonsterProjectileAmmo(monster) || (opts.monsterWandFn && monster.gwenWandCharges > 0 &&
        !inMagicSealRoom(monster.x, monster.y, dungeon)))) return true;
  if ((monster.baseKind === "boss_flock" || monster.baseKind === "boss_flock_revenge") &&
      !monster.sealed && opts.monsterWandFn && !inMagicSealRoom(monster.x, monster.y, dungeon) &&
      inLine && distance >= (monster.baseKind === "boss_flock_revenge" ? 2 : 3) && distance <= 10 &&
      monster.mp > 0) return true;
  return false;
}

function performStrifeRingAttack(monster, target, dungeon, player, messages, opts = {}) {
  if (!target || monster.turnAttacks >= monEffectiveMaxAttacks(monster)) return true;
  if (isAttackSealed(monster)) {
    messages.push(`${monster.name}は争いの指輪にあおられたが、攻撃を封じられている！`);
    return true;
  }
  monster.turnAttacks++;
  monster.dir = { x: Math.sign(target.x - monster.x), y: Math.sign(target.y - monster.y) };
  if (target === player) {
    monsterAttackPlayer(monster, dungeon, player, messages,
      (damage) => `${monster.name}は争いの指輪にあおられて襲いかかった！${damage}ダメージ！`, {
        onPlayerHit: opts.onPlayerHit,
        onPlayerMiss: opts.onPlayerMiss,
        luFn: opts.luFn,
      });
    return true;
  }
  if (checkMonsterEvasion(target, { baseMissRate: 0.10 })) {
    messages.push(`${monster.name}は争いの指輪にあおられて${target.name}に襲いかかったが、外れた！`);
    return true;
  }
  const rawDamage = monScaleOutgoingDamage(monster, Math.max(1,
    calcAtkDefDmg(monster.atk || 1, target.def || 0, { defWeight: 1 }) + rng(-1, 1)));
  const res = applyDamageToMonster(target, rawDamage, {
    isPhysical: true,
    skipBarrier: true,
    attacker: monster,
    dungeon,
    player,
    messages,
    killIfDead: true,
    luFn: opts.luFn || (() => {}),
  });
  messages.push(`${monster.name}は争いの指輪にあおられて${target.name}を攻撃！${res.damage}ダメージ！`);
  return true;
}

function tryStrifeRingNpcAction(monster, dungeon, player, messages, opts) {
  if (monster.type !== "shopkeeper") return false;
  const target = strifeRingTarget(monster, dungeon, player);
  if (!target) return false;
  if (opts.moveOnly) return true;
  return performStrifeRingAttack(monster, target, dungeon, player, messages, opts);
}

function rememberLethalPlayerCause(player) {
  if (!player || player.hp > 0 || player._lethalDamageCause) return;
  Object.defineProperty(player, "_lethalDamageCause", {
    configurable: true,
    enumerable: false,
    writable: true,
    value: player.deathCause || "不明の原因により",
  });
}

/** モンスターAI。移動後は重力罠。長時間動けなければ別方向へ強制移動。 */
export function monsterAI(m, dg, pl, ml, opts = {}) {
  const _sx = m.x, _sy = m.y;
  const _playerHpBeforeAI = pl?.hp;
  const _deathCauseBeforeAI = pl?.deathCause;
  /* 行動中にレベルアップ等で改名しても、死因に残った開始前の名前で照合できるようにする。 */
  const _monsterNameBeforeAI = m.name;
  if (_playerHpBeforeAI > 0) delete pl._lethalDamageCause;
  else rememberLethalPlayerCause(pl);
  const _previousDamageSourceName = pl?._activeDamageSourceName;
  if (pl) pl._activeDamageSourceName = m.name;
  const _movedThisTurn = m._movedThisTurn;
  const _shopkeeperHpBefore = new Map((dg.monsters || [])
    .filter(other => other !== m && other.type === "shopkeeper" && other.hp > 0)
    .map(other => [other, other.hp]));
  const _npcTrapDamage = new Map();
  const _aiOpts = typeof opts.fireTrapFn === "function" ? {
    ...opts,
    fireTrapFn: (...args) => {
      const beforeTrap = new Map([..._shopkeeperHpBefore.keys()].map(npc => [npc, npc.hp]));
      const result = opts.fireTrapFn(...args);
      for (const [npc, hpBefore] of beforeTrap) {
        const damage = Math.max(0, hpBefore - npc.hp);
        if (damage > 0) _npcTrapDamage.set(npc, (_npcTrapDamage.get(npc) || 0) + damage);
      }
      return result;
    },
  } : opts;
  const _gravityLocksFlightOnly = !!(m.flightOnly && !monEffectiveMagicImmune(m) &&
    !opts.attackOnly && hasGravityPentacle(dg, m.x, m.y));
  const _float = monEffectiveFloat(m) &&
    (monEffectiveMagicImmune(m) || !hasGravityPentacle(dg, m.x, m.y));
  const _prevActiveFireTrapFn = _activeMonsterFireTrapFn;
  _activeMonsterFireTrapFn = _aiOpts.fireTrapFn || null;
  try {
    _monsterAIBody(m, dg, pl, ml, _aiOpts);
  } finally {
    _activeMonsterFireTrapFn = _prevActiveFireTrapFn;
    /* 個別の特技処理が死因を書き忘れていても、致死行動をした敵名は残す。 */
    if (_playerHpBeforeAI > 0 && pl?.hp <= 0) {
      const cause = String(pl.deathCause || "");
      const namesThisMonster = [...new Set([_monsterNameBeforeAI, m.name].filter(Boolean))]
        .flatMap((name) => [`${name}の`, `${name}に`, `${name}が`, `${name}から`]);
      if (!namesThisMonster.some((name) => cause.includes(name))) {
        const hasSpecificCause = cause && cause !== _deathCauseBeforeAI && cause !== "不明の原因により";
        pl.deathCause = hasSpecificCause
          ? `${m.name}の行動で${cause}`
          : `${m.name}の攻撃で`;
      }
    }
    if (pl?.hp <= 0) {
      rememberLethalPlayerCause(pl);
      if (pl._lethalDamageCause) pl.deathCause = pl._lethalDamageCause;
    }
    /* AIの直接攻撃で受けたダメージだけを報復対象にする。罠の発火で受けた分は差し引く。 */
    if (m.hp > 0 && dg.monsters.includes(m) && !m.isPlayerClone) {
      for (const [npc, hpBefore] of _shopkeeperHpBefore) {
        const directDamage = hpBefore - npc.hp - (_npcTrapDamage.get(npc) || 0);
        if (npc.hp > 0 && directDamage > 0 && dg.monsters.includes(npc)) beginNpcRetaliation(npc, m, ml);
      }
    }
    /* 飛行専用の敵は重力下で自発移動できない。攻撃フェーズ・特技処理は通す。 */
    if (_gravityLocksFlightOnly && (m.x !== _sx || m.y !== _sy)) {
      m.x = _sx;
      m.y = _sy;
      if (_movedThisTurn === undefined) delete m._movedThisTurn;
      else m._movedThisTurn = _movedThisTurn;
    }
    /* 静止型モンスター：AI中に位置が変わっても必ず元位置へ戻す */
    if ((isStationaryGrabber(m) || isStationaryMonster(m)) && (m.x !== _sx || m.y !== _sy)) {
      m.x = _sx; m.y = _sy;
      m.dir = { x: 0, y: 0 };
    }
    /* ブレス準備中またはカスワック詠唱中：外因の強制移動でない自発的移動が発生していたら元位置へ戻す */
    if ((m._isCaswackCasting || dg.pendingCaswacks?.some(c => c.sourceId === m.id) ||
         m._isPetroBreathing || dg.pendingPetroBreaths?.some(b => b.sourceId === m.id) || hasPendingOmegaShinryuCharge(m, dg) || m._hexLiberatioCharging || m._hexLiberatioReady) &&
        !m._blownBack && (m.x !== _sx || m.y !== _sy)) {
      m.x = _sx; m.y = _sy;
      m.dir = { x: 0, y: 0 };
    }
    const moved = m.x !== _sx || m.y !== _sy;
    if (moved) {
      _clearDodgemoleTrap(m, dg, ml, pl);
      _checkGravityTrap(m, dg, pl, ml, opts.luFn || (() => {}), opts.bbFn);
    }
    const movementDisabled = isMonsterMovementDisabled(m, dg, _gravityLocksFlightOnly);
    if (movementDisabled) {
      m._idleStuck = 0;
      m.posHistory = [];
      delete m._blockedSwapTurns;
    }
    const _cloneCombatTurn = !!m._cloneCombatTurn;
    delete m._cloneCombatTurn;
    if (_cloneCombatTurn) {
      /* 分身との交戦中は、攻撃で動かないことを停滞とはみなさない。 */
      m._idleStuck = 0;
      m.posHistory = [];
      delete m._blockedSwapTurns;
    }
    /* 攻撃専用フェーズでは詰まりカウントしない（移動フェーズのみ） */
    if (!_cloneCombatTurn && !_gravityLocksFlightOnly && !movementDisabled && !opts.attackOnly &&
        !m._npcRetaliationTargetId && !m._npcReturningHome && !isStationaryGrabber(m) && !isStationaryMonster(m) && (m.type !== "shopkeeper" || isWanderingNpc(m)) &&
        !m.dormant && !m.dormantHouse) {
      /* プレイヤーと隣接中は戦闘優先：詰まり脱出で変な移動をしない */
      const _adjPl = pl && monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1) &&
        (pl.potConfinedTurns || 0) <= 0;
      if (m.baseKind === "boss_ohplenty" || (m.baseKind === "boss_pyrobolos" && m._pyrobolosPursuingBone)) {
        /* 特殊AIの目的地へ向かう敵は、汎用のランダム脱出移動で目標から離さない。 */
        m._idleStuck = 0;
        m.posHistory = [];
        delete m._blockedSwapTurns;
      } else if (_adjPl) {
        m._idleStuck = 0;
        delete m._blockedSwapTurns;
      } else {
        if (!moved) {
          m._idleStuck = (m._idleStuck || 0) + 1;
        } else {
          m._idleStuck = 0;
        }
        const stuckHist = isPosHistoryStuck(m);
        /* 9ターン以上同マス停滞、または往復・停滞パターンなら別方向へ */
        if (m._idleStuck >= 9 || stuckHist) {
          if (tryUnstickMove(m, dg, pl, _float)) {
            _clearDodgemoleTrap(m, dg, ml, pl);
            _checkGravityTrap(m, dg, pl, ml, opts.luFn || (() => {}), opts.bbFn);
          }
        }
      }
    }
    if (pl) {
      if (_previousDamageSourceName === undefined) delete pl._activeDamageSourceName;
      else pl._activeDamageSourceName = _previousDamageSourceName;
    }
  }
}

registerMonsterRuntime({
  getMonsterCatalog: () => MONS,
  pickTransformMonsterDef,
  applyMonsterTransformation,
  pickMonsterDef,
  makeMonsterFromBase,
  spawnMonsters,
  monLevelUp,
  monLevelDown,
  resolveMonsterBolt: _resolveBolt,
  findMonsterRoom: findRoom,
  scaleMonsterFireDamage: scaleMonFireDmg,
  monsterFireDamageLabel: monFireDmgLabel,
  triggerMushroomCounterSpore,
});

/** 分身が視界内（同部屋、または直線視線 hasLOS が通る）と認識できる敵か */
export function cloneCanSeeTarget(clone, target, dg) {
  if (!clone || !target || target === clone || target.hp <= 0) return false;
  if (chebyshevDistance(clone, target) <= 1) return true;
  const cloneRoom = findRoom(dg?.rooms || [], clone.x, clone.y);
  const targetRoom = findRoom(dg?.rooms || [], target.x, target.y);
  if (cloneRoom && targetRoom && cloneRoom.x === targetRoom.x && cloneRoom.y === targetRoom.y) return true;
  return chebyshevDistance(clone, target) <= 8 && hasLOS(dg?.map, clone.x, clone.y, target.x, target.y);
}

/** 分身の巡回：視界内に敵がいない場合、通常敵の未覚醒時と同様に別部屋や廊下を目標にしてフロアを探索する */
export function chooseClonePatrolTarget(m, dg, pl) {
  const map = dg.map;
  const rooms = dg.rooms || [];
  const room = findRoom(rooms, m.x, m.y);
  if (room) {
    const otherRooms = rooms.filter(r => r !== room);
    if (otherRooms.length > 0) {
      const prev = m.lastPatrolTarget;
      const destCands = prev
        ? otherRooms.filter(r => !(r.x <= prev.x && prev.x < r.x + r.w && r.y <= prev.y && prev.y < r.y + r.h))
        : otherRooms;
      const destRoom = pick(destCands.length > 0 ? destCands : otherRooms);
      for (let a = 0; a < 30; a++) {
        const tx = rng(destRoom.x, destRoom.x + destRoom.w - 1);
        const ty = rng(destRoom.y, destRoom.y + destRoom.h - 1);
        if (isWalkable(map, tx, ty, dg)) return { x: tx, y: ty };
      }
    }
    const exits = [];
    for (let ex = room.x; ex < room.x + room.w; ex++) {
      if (isWalkable(map, ex, room.y - 1, dg)) exits.push({ x: ex, y: room.y - 1 });
      if (isWalkable(map, ex, room.y + room.h, dg)) exits.push({ x: ex, y: room.y + room.h });
    }
    for (let ey = room.y; ey < room.y + room.h; ey++) {
      if (isWalkable(map, room.x - 1, ey, dg)) exits.push({ x: room.x - 1, y: ey });
      if (isWalkable(map, room.x + room.w, ey, dg)) exits.push({ x: room.x + room.w, y: ey });
    }
    if (exits.length > 0) {
      const prev = m.lastPatrolTarget;
      const cands = prev ? exits.filter(e => e.x !== prev.x || e.y !== prev.y) : exits;
      return pick(cands.length > 0 ? cands : exits);
    }
  } else {
    const dirs4 = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    const open = dirs4.filter(([dx, dy]) => isWalkable(map, m.x + dx, m.y + dy, dg));
    const notRev = m.dir
      ? open.filter(([dx, dy]) => !(dx === -m.dir.x && dy === -m.dir.y))
      : open;
    const chosen = pick(notRev.length > 0 ? notRev : open);
    if (chosen) {
      let ptx = m.x, pty = m.y;
      for (let s = 1; s <= 16; s++) {
        const nx = m.x + chosen[0] * s, ny = m.y + chosen[1] * s;
        if (!isWalkable(map, nx, ny, dg)) break;
        ptx = nx; pty = ny;
      }
      return { x: ptx, y: pty };
    }
  }
  return null;
}

/** 分身のAI。視界内の通常敵を優先して攻撃・接近し、敵が見えなければフロアを巡回・探索する。 */
function playerCloneAI(m, dg, pl, ml, opts = {}) {
  const _moveOnly = !!opts.moveOnly;
  const _attackOnly = !!opts.attackOnly;
  if (!m.isPlayerClone || m.hp <= 0) return;
  m.turnAttacks = m.turnAttacks || 0;

  /* 敵候補（他の分身・未看破の擬態モドキ・非敵対の店主を除く） */
  const _validEnemies = (dg.monsters || []).filter((other) =>
    other !== m && other.hp > 0 && !other.isPlayerClone &&
    !(other.subtype === "itemMimic" && other.disguisedAsItem !== false) &&
    !(other.type === "shopkeeper" && other.state !== "hostile")
  );

  /* 隣接敵チェック（即座に攻撃） */
  const _adjTargets = _validEnemies.filter((other) => chebyshevDistance(m, other) <= 1);
  const _adjTarget = _adjTargets[0] || null;
  if (_adjTarget) {
    m._cloneCombatTurn = true;
    m.patrolTarget = null;
    if (isAttackSealed(m)) return;
    if (_moveOnly) return;
    if (_attackOnly && m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
    if (m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
    m.turnAttacks++;
    const _rawDamage = monScaleOutgoingDamage(m, Math.max(1, calcAtkDefDmg(m.atk, _adjTarget.def || 0, { defWeight: 1 })));
    const res = applyDamageToMonster(_adjTarget, _rawDamage, {
      isPhysical: true,
      skipBarrier: true,
      attacker: m,
      dungeon: dg,
      player: pl,
      messages: ml,
      killIfDead: true,
      luFn: opts.luFn || null,
    });
    if (!res.blocked) {
      ml.push(`分身が${_adjTarget.name}を攻撃！${res.damage}ダメージ！`);
    }
    return;
  }
  if (_attackOnly) return;

  if ((m.immobileTurns || 0) > 0) return;

  /* 視界内の敵のみを索敵対象にする（壁の向こうや遠くの部屋の敵は追わない） */
  const _visibleTargets = _validEnemies
    .filter((other) => cloneCanSeeTarget(m, other, dg))
    .sort((a, b) => chebyshevDistance(m, a) - chebyshevDistance(m, b));
  const _visibleTarget = _visibleTargets[0] || null;

  if (_visibleTarget) {
    /* 視界内に敵がいる → 敵へ接近 */
    m.patrolTarget = null;
    const _next = bfsNext(dg.map, dg.monsters || [], m.x, m.y, _visibleTarget.x, _visibleTarget.y, m,
      40, dg.pentacles, false, null, false, dg.rooms, dg);
    if (_next && !(_next.x === pl.x && _next.y === pl.y) &&
        !dg.monsters.some((other) => other !== m && monsterOccupiesCell(other, _next.x, _next.y))) {
      m.dir = { x: _next.x - m.x, y: _next.y - m.y };
      m.x = _next.x;
      m.y = _next.y;
    }
    return;
  }

  /* 視界内に敵がいない場合：通常モンスターの未覚醒AIと同様にフロアを巡回探索 */
  const _arrived = m.patrolTarget && m.x === m.patrolTarget.x && m.y === m.patrolTarget.y;
  if (_arrived || !m.patrolTarget || Math.random() < 0.02) {
    if (_arrived) m.lastPatrolTarget = { x: m.patrolTarget.x, y: m.patrolTarget.y };
    m.patrolTarget = chooseClonePatrolTarget(m, dg, pl);
  }

  if (m.patrolTarget) {
    const _next = bfsNext(dg.map, [], m.x, m.y,
      m.patrolTarget.x, m.patrolTarget.y, m, 100, dg.pentacles, false, null, false, dg.rooms, dg);
    if (_next && !(_next.x === pl.x && _next.y === pl.y)) {
      if (!dg.monsters.some((other) => other !== m && monsterOccupiesCell(other, _next.x, _next.y))) {
        m.dir = { x: _next.x - m.x, y: _next.y - m.y };
        m.x = _next.x;
        m.y = _next.y;
        return;
      }
      /* 次マスが占有されている場合はランダムな隣接空きマスへ横ずれ */
      m.patrolTarget = null;
      const _tryDirs4 = shuffle([[0, 1], [0, -1], [1, 0], [-1, 0]]);
      for (const [_adx, _ady] of _tryDirs4) {
        const _anx = m.x + _adx, _any = m.y + _ady;
        if (!isWalkable(dg.map, _anx, _any, dg)) continue;
        if (_anx === pl.x && _any === pl.y) continue;
        if (dg.pentacles?.some((pc) => pc.kind === "sanctuary" && pc.x === _anx && pc.y === _any)) continue;
        if (dg.monsters.some((other) => other !== m && monsterOccupiesCell(other, _anx, _any))) continue;
        m.dir = { x: _adx, y: _ady };
        m.x = _anx;
        m.y = _any;
        return;
      }
    }
    m.patrolTarget = null;
  }
}

const GWEN_B5_SUMMON_BASE_KINDS = new Set(["zombie", "slime", "wokka"]);

function summonGwenMonster(gwen, dg, pl, ml) {
  if (!Array.isArray(dg.monsters)) dg.monsters = [];
  const floor = gwen.baseKind === "boss_gwen_veteran" ? 20 : 5;
  const poolFloor = gwen.baseKind === "boss_gwen_veteran" ? floor : 10;
  let base, spawnLevel;
  if (gwen.baseKind === "boss_gwen") {
    const summonPool = MONS.filter(monster => GWEN_B5_SUMMON_BASE_KINDS.has(monster.baseKind) &&
      legendMonsterAllowed(monster.baseKind, poolFloor) && (monster.bodySize || 1) <= 1);
    if (summonPool.length === 0) return false;
    base = pickWeightedMonster(summonPool, (monster) => (
      legendMonsterSpawnWeight(monster.baseKind, poolFloor) *
      legendMonsterAffinityMultiplier(monster.baseKind, poolFloor, dg.monsters)
    ));
    spawnLevel = legendMonsterSpawnLevel(base, poolFloor);
  } else {
    ({ base, spawnLevel } = pickMonsterDef(poolFloor - 1, "legend", true, {
      excludeLarge: true, existingMonsters: dg.monsters,
    }));
  }
  if (!base || !legendMonsterAllowed(base.baseKind, poolFloor)) return false;

  const offsets = shuffle([[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]);
  const occupiedObjects = [dg.items, dg.traps, dg.springs, dg.bigboxes, dg.pentacles, dg.statues,
    dg.vents, dg.oilyTiles, dg.gachaMachines, dg.altars, dg.dimensionalVaults];
  for (const [dx, dy] of offsets) {
    const x = gwen.x + dx, y = gwen.y + dy;
    const cells = monsterBodyCells(base, x, y);
    const hasObject = cells.some(cell => occupiedObjects.some(list =>
      list?.some(object => object.x === cell.x && object.y === cell.y)));
    if (cells.some(cell => dg.map[cell.y]?.[cell.x] !== T.FLOOR) || hasObject ||
        !canPlaceMonsterBody(dg, base, x, y, pl)) continue;

    const summoned = makeMonsterFromBase(base, spawnLevel, x, y, {
      aware: true, lastPx: pl.x, lastPy: pl.y,
    });
    /* moveOnlyで召喚した敵が同ターンのattackOnlyで動かず、次ターンから行動時計を進める。 */
    summoned.actionTime = Number.isFinite(pl?.actionTime) ? pl.actionTime : 0;
    summoned._gwenSummonedAtActionTime = summoned.actionTime;
    dg.monsters.push(summoned);
    ml.push(`グウェンの隣に${summoned.name}が現れた！`);
    return true;
  }
  return false;
}

function summonGwenWave(gwen, dg, pl, ml) {
  const summonCount = gwen.baseKind === "boss_gwen" && Math.random() < 0.25 ? 2 : 1;
  let summonedAny = false;
  for (let i = 0; i < summonCount; i++) {
    if (!summonGwenMonster(gwen, dg, pl, ml)) break;
    summonedAny = true;
  }
  return summonedAny;
}

function useGwenVeteranWand(monster, player, opts, dx, dy, effect) {
  if (!opts.monsterWandFn || (monster.gwenWandCharges || 0) <= 0) return false;
  monster.gwenWandCharges--;
  monster.turnAttacks++;
  const previousEffect = monster.wandEffect;
  monster.wandEffect = effect;
  try {
    opts.monsterWandFn(monster, dx, dy);
  } finally {
    if (previousEffect === undefined) delete monster.wandEffect;
    else monster.wandEffect = previousEffect;
  }
  return true;
}

function flockDistance(x1, y1, x2, y2) {
  return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2));
}

function moveFlockToFiringLine(monster, dungeon, player, { preferRange = null } = {}) {
  const flockFloat = monEffectiveFloat(monster) &&
    (monEffectiveMagicImmune(monster) || !hasGravityPentacle(dungeon, monster.x, monster.y));
  const tileCanEnter = (x, y) => canEnter(dungeon.map, x, y, flockFloat, dungeon, monEffectiveWaterWalker(monster));
  const goals = [];
  for (let range = 3; range <= 10; range++) {
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = player.x + dx * range, y = player.y + dy * range;
      if (!tileCanEnter(x, y) || !hasLOS(dungeon.map, x, y, player.x, player.y) ||
          dungeon.monsters?.some(other => other !== monster && monsterOccupiesCell(other, x, y))) continue;
      goals.push({ x, y, distance: flockDistance(monster.x, monster.y, x, y), range });
    }
  }
  goals.sort((a, b) => {
    if (preferRange != null) {
      const pa = a.range === preferRange ? 0 : 1;
      const pb = b.range === preferRange ? 0 : 1;
      if (pa !== pb) return pa - pb;
    }
    return a.distance - b.distance || a.range - b.range;
  });

  const minStepDist = Math.min(3, flockDistance(monster.x, monster.y, player.x, player.y) + 1);
  for (const goal of goals) {
    if (goal.x === monster.x && goal.y === monster.y) return false;
    const next = bfsNext(dungeon.map, dungeon.monsters || [], monster.x, monster.y, goal.x, goal.y, monster,
      100, dungeon.pentacles, flockFloat,
      (x, y) => tileCanEnter(x, y) && flockDistance(x, y, player.x, player.y) >= minStepDist,
      false, dungeon.rooms, dungeon);
    if (!next || !tileCanEnter(next.x, next.y) || (next.x === player.x && next.y === player.y) ||
        dungeon.monsters?.some(other => other !== monster && monsterOccupiesCell(other, next.x, next.y))) continue;
    monster.dir = { x: next.x - monster.x, y: next.y - monster.y };
    monster.x = next.x;
    monster.y = next.y;
    monster._movedThisTurn = true;
    return true;
  }
  return false;
}

/* プレイヤーを見失った／未視認のフロック系が歩いて探すための共通移動処理 */
function moveFlockExplore(monster, dungeon, player) {
  if (!dungeon?.map) return false;
  const map = dungeon.map;
  const rooms = dungeon.rooms || [];
  const flockFloat = monEffectiveFloat(monster) &&
    (monEffectiveMagicImmune(monster) || !hasGravityPentacle(dungeon, monster.x, monster.y));
  const tileCanEnter = (x, y) => canEnter(map, x, y, flockFloat, dungeon, monEffectiveWaterWalker(monster));

  const tryStepTo = (tx, ty) => {
    const next = bfsNext(map, [], monster.x, monster.y, tx, ty, monster,
      100, dungeon.pentacles, flockFloat, tileCanEnter, false, rooms, dungeon);
    if (!next || (next.x === player.x && next.y === player.y)) return false;
    if (!inMagicSealRoom(monster.x, monster.y, dungeon) &&
        dungeon.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === next.x && pc.y === next.y)) return false;
    if (!dungeon.monsters?.some(o => o !== monster && monsterOccupiesCell(o, next.x, next.y))) {
      monster.dir = { x: next.x - monster.x, y: next.y - monster.y };
      monster.x = next.x;
      monster.y = next.y;
      monster._movedThisTurn = true;
      return true;
    }
    return false;
  };

  if (monster.aware && Number.isFinite(monster.lastPx) && Number.isFinite(monster.lastPy)) {
    if (monster.x === monster.lastPx && monster.y === monster.lastPy) {
      monster.aware = false;
    } else {
      if (tryStepTo(monster.lastPx, monster.lastPy)) return true;
      for (const [adx, ady] of shuffle([[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]])) {
        const ax = monster.x + adx, ay = monster.y + ady;
        if (!tileCanEnter(ax, ay) || (ax === player.x && ay === player.y)) continue;
        if (dungeon.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === ax && pc.y === ay)) continue;
        if (dungeon.monsters?.some(o => o !== monster && monsterOccupiesCell(o, ax, ay))) continue;
        if (flockDistance(ax, ay, monster.lastPx, monster.lastPy) <= flockDistance(monster.x, monster.y, monster.lastPx, monster.lastPy)) {
          monster.dir = { x: adx, y: ady };
          monster.x = ax;
          monster.y = ay;
          monster._movedThisTurn = true;
          return true;
        }
      }
      return false;
    }
  }

  if (isStationaryMonster(monster)) return false;
  const room = findRoom(rooms, monster.x, monster.y);
  const arrived = monster.patrolTarget && monster.x === monster.patrolTarget.x && monster.y === monster.patrolTarget.y;
  if (arrived || !monster.patrolTarget || Math.random() < 0.02) {
    if (arrived) monster.lastPatrolTarget = { x: monster.patrolTarget.x, y: monster.patrolTarget.y };
    monster.patrolTarget = null;
    if (room) {
      const otherRooms = rooms.filter(r => r !== room);
      if (otherRooms.length > 0) {
        const prev = monster.lastPatrolTarget;
        const destCands = prev
          ? otherRooms.filter(r => !(r.x <= prev.x && prev.x < r.x + r.w && r.y <= prev.y && prev.y < r.y + r.h))
          : otherRooms;
        const destRoom = pick(destCands.length > 0 ? destCands : otherRooms);
        for (let a = 0; a < 30; a++) {
          const tx = rng(destRoom.x, destRoom.x + destRoom.w - 1);
          const ty = rng(destRoom.y, destRoom.y + destRoom.h - 1);
          if (tileCanEnter(tx, ty)) { monster.patrolTarget = { x: tx, y: ty }; break; }
        }
      }
    } else {
      const dirs4 = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      const open = dirs4.filter(([dx, dy]) => tileCanEnter(monster.x + dx, monster.y + dy));
      const notRev = monster.dir ? open.filter(([dx, dy]) => !(dx === -monster.dir.x && dy === -monster.dir.y)) : open;
      const chosen = pick(notRev.length > 0 ? notRev : open);
      if (chosen) {
        let ptx = monster.x, pty = monster.y;
        for (let s = 1; s <= 16; s++) {
          const nx = monster.x + chosen[0] * s, ny = monster.y + chosen[1] * s;
          if (!tileCanEnter(nx, ny)) break;
          ptx = nx; pty = ny;
        }
        monster.patrolTarget = { x: ptx, y: pty };
      }
    }
  }
  if (monster.patrolTarget && tryStepTo(monster.patrolTarget.x, monster.patrolTarget.y)) return true;
  monster.patrolTarget = null;
  return false;
}

function teleportFlockAway(monster, dungeon, player, messages) {
  if (!monster || monster.sealed) return false;
  const cost = FLOCK_MAGIC_MP_COSTS.teleport_magic;
  if (ensureFlockMp(monster) < cost) return false;
  const destination = randomTeleportDest(dungeon, monster.x, monster.y, (x, y) =>
    flockDistance(x, y, player.x, player.y) >= 4 &&
    !dungeon.monsters?.some(other => other !== monster && monsterOccupiesCell(other, x, y))
  );
  if (!destination) return false;
  monster.mp -= cost;
  const fromX = monster.x, fromY = monster.y;
  monster.x = destination.x;
  monster.y = destination.y;
  monster.lastPx = player.x;
  monster.lastPy = player.y;
  monster._movedThisTurn = true;
  pushAnim({ type: "flash", x: fromX, y: fromY, color: "#bd72ff" });
  pushAnim({ type: "flash", x: destination.x, y: destination.y, color: "#bd72ff" });
  messages.push(`${monster.name}は『${pick(FLOCK_TELEPORT_LINES)}』と唱え、紫の閃光とともに消えた！(MP-${cost})`);
  return true;
}

function pickFlockSummonPlacement(monster, dungeon, player) {
  if (!dungeon?.map || !player || !Array.isArray(dungeon.monsters)) return null;
  const floor = Math.max(1, Math.floor(Number(player.depth) || 1));
  const dungeonType = dungeon.dungeonType ?? "legend";
  const { base, spawnLevel } = pickMonsterDef(floor - 1, dungeonType, true, {
    excludeLarge: true,
    poolFloor: floor,
    existingMonsters: dungeon.monsters,
  });
  if (!base || !legendMonsterAllowed(base.baseKind, floor)) return null;

  const occupiedObjects = [
    dungeon.items, dungeon.traps, dungeon.springs, dungeon.bigboxes, dungeon.pentacles,
    dungeon.statues, dungeon.vents, dungeon.oilyTiles, dungeon.gachaMachines,
    dungeon.altars, dungeon.dimensionalVaults,
  ];
  const offsets = shuffle([[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]);
  for (const [dx, dy] of offsets) {
    const x = monster.x + dx, y = monster.y + dy;
    const cells = monsterBodyCells(base, x, y);
    if (cells.some(cell => dungeon.map[cell.y]?.[cell.x] !== T.FLOOR ||
        occupiedObjects.some(list => list?.some(object => object.x === cell.x && object.y === cell.y)))) continue;
    if (!canPlaceMonsterBody(dungeon, base, x, y, player)) continue;
    return { base, spawnLevel, x, y };
  }
  return null;
}

function summonFlockMonster(monster, dungeon, player, messages) {
  const cost = FLOCK_MAGIC_MP_COSTS.summon_monster;
  if (ensureFlockMp(monster) < cost) return false;
  const placement = pickFlockSummonPlacement(monster, dungeon, player);
  if (!placement) {
    messages.push(`${monster.name}は召喚しようとしたが、隣接する空き床がない！魔力は消費しなかった。`);
    return false;
  }

  monster.mp -= cost;
  const spellLines = monster.baseKind === "boss_flock_revenge"
    ? FLOCK_REVENGE_SPELL_LINES.summon_monster
    : FLOCK_SPELL_LINES.summon_monster;
  messages.push(`${monster.name}は『${pick(spellLines)}』と唱えた！(MP-${cost})`);
  const summoned = makeMonsterFromBase(placement.base, placement.spawnLevel, placement.x, placement.y, {
    aware: true, lastPx: player.x, lastPy: player.y,
  });
  summoned.actionTime = Number.isFinite(player.actionTime) ? player.actionTime : 0;
  summoned._summonedAtActionTime = summoned.actionTime;
  dungeon.monsters.push(summoned);
  messages.push(`${monster.name}の召喚魔法で${summoned.name}が現れた！`);
  return true;
}

function ensureFlockMp(monster) {
  const isRevenge = monster.baseKind === "boss_flock_revenge";
  const legacyMax = isRevenge ? 180 : 72;
  const previousMax = isRevenge ? 1800 : 720;
  const defaultMax = isRevenge ? 1300 : 400;
  if (monster.maxMp === legacyMax || monster.maxMp === previousMax) {
    const previousCap = monster.maxMp;
    const previousMp = Number.isFinite(monster.mp) ? monster.mp : previousCap;
    monster.maxMp = defaultMax;
    monster.mp = Math.round(previousMp / previousCap * defaultMax);
  }
  if (!Number.isFinite(monster.maxMp)) monster.maxMp = defaultMax;
  if (!Number.isFinite(monster.mp)) monster.mp = monster.maxMp;
  monster.maxMp = Math.max(0, Math.floor(monster.maxMp));
  monster.mp = clamp(Math.floor(monster.mp), 0, monster.maxMp);
  return monster.mp;
}

function flockHasNoManaTurn(monster, dungeon, messages, attackOnly = false) {
  if (ensureFlockMp(monster) > 0) {
    delete monster._flockOutOfMpDialogueShown;
    return false;
  }
  const visible = !!dungeon?.visible?.[monster.y]?.[monster.x];
  if (!attackOnly && visible) {
    const lines = monster.baseKind === "boss_flock_revenge" ? FLOCK_REVENGE_EMPTY_MP_LINES : FLOCK_EMPTY_MP_LINES;
    const firstEmptyTurn = !monster._flockOutOfMpDialogueShown;
    if (firstEmptyTurn || Math.random() < 0.30) {
      messages.push(`${monster.name}は魔力切れで震えている……「${pick(lines)}」`);
      monster._flockOutOfMpDialogueShown = true;
    }
  }
  if (!attackOnly) {
    monster._movedThisTurn = true;
  }
  return true;
}

function flockSealedDialogue(monster, dungeon, messages, attackOnly = false) {
  if (!monster.sealed) {
    delete monster._flockSealedDialogueShown;
    return false;
  }
  const visible = !!dungeon?.visible?.[monster.y]?.[monster.x];
  if (!attackOnly && visible) {
    const lines = (monster.baseKind === "boss_flock_revenge" || monster.baseKind === "boss_flock_stalker")
      ? FLOCK_REVENGE_SEALED_LINES
      : FLOCK_SEALED_LINES;
    const firstSealedTurn = !monster._flockSealedDialogueShown;
    if (firstSealedTurn || Math.random() < 0.40) {
      messages.push(`${monster.name}「${pick(lines)}」`);
      monster._flockSealedDialogueShown = true;
    }
  }
  return true;
}

function flockHpChangeDialogue(monster, dungeon, messages, attackOnly = false) {
  if (attackOnly || !dungeon?.visible?.[monster.y]?.[monster.x]) return;
  const previousHp = Number.isFinite(monster._flockHpDialogueSnapshot)
    ? monster._flockHpDialogueSnapshot
    : (monster.maxHp || monster.hp);
  monster._flockHpDialogueSnapshot = monster.hp;
  if (monster.hp >= previousHp) return;
  const critical = monster.hp <= (monster.maxHp || monster.hp) * 0.25;
  const isStalker = monster.baseKind === "boss_flock_stalker";
  const isRevenge = monster.baseKind === "boss_flock_revenge";
  let lines;
  if (monster.sealed) {
    lines = isStalker || isRevenge
      ? (critical ? FLOCK_REVENGE_SEALED_CRITICAL_LINES : FLOCK_REVENGE_SEALED_HURT_LINES)
      : (critical ? FLOCK_SEALED_CRITICAL_LINES : FLOCK_SEALED_HURT_LINES);
  } else if (isStalker) {
    lines = critical ? FLOCK_STALKER_CRITICAL_LINES : FLOCK_STALKER_HURT_LINES;
  } else if (isRevenge) {
    lines = critical ? FLOCK_REVENGE_CRITICAL_LINES : FLOCK_REVENGE_HURT_LINES;
  } else {
    lines = critical ? FLOCK_CRITICAL_LINES : FLOCK_HURT_LINES;
  }
  if (Math.random() < (critical ? 0.50 : 0.35)) messages.push(`${monster.name}「${pick(lines)}」`);
}


export function isIgnoringBossForGoalItem(dg, pl) {
  if (!pl || !dg) return false;
  const hasGoal = pl.inventory?.some(i => i.type === "goal");
  if (hasGoal) return true;
  const goalOnFloor = dg.items?.find(i => i.type === "goal");
  if (goalOnFloor && Math.max(Math.abs(goalOnFloor.x - pl.x), Math.abs(goalOnFloor.y - pl.y)) <= 1) {
    return true;
  }
  return false;
}

function sionDialogue(m, dg, pl, ml, { isFiring = false, attackOnly = false } = {}) {
  if (attackOnly) return false;
  if (!dg?.visible?.[m.y]?.[m.x]) return false;
  const isTheft = isIgnoringBossForGoalItem(dg, pl);
  if (isTheft) {
    const firstTheft = !m._goalTheftWarned;
    m._goalTheftWarned = true;
    if (firstTheft || Math.random() < 0.60) {
      const pool = isFiring ? SION_GOAL_THEFT_FIRE_LINES : SION_GOAL_THEFT_LINES;
      ml.push(`${m.name}「${pick(pool)}」`);
      return true;
    }
  } else {
    delete m._goalTheftWarned;
    const chance = isFiring ? 0.35 : 0.25;
    if (Math.random() < chance) {
      const pool = isFiring ? SION_FIRE_LINES : SION_IDLE_LINES;
      ml.push(`${m.name}「${pick(pool)}」`);
      return true;
    }
  }
  return false;
}

function sionHpChangeDialogue(monster, dungeon, messages, attackOnly = false) {
  if (attackOnly || !dungeon?.visible?.[monster.y]?.[monster.x]) return;
  const previousHp = Number.isFinite(monster._sionHpDialogueSnapshot)
    ? monster._sionHpDialogueSnapshot
    : (monster.maxHp || monster.hp);
  monster._sionHpDialogueSnapshot = monster.hp;
  if (monster.hp >= previousHp) return;
  const critical = monster.hp <= (monster.maxHp || monster.hp) * 0.25;
  const lines = critical ? SION_CRITICAL_LINES : SION_HURT_LINES;
  if (Math.random() < (critical ? 0.50 : 0.35)) {
    messages.push(`${monster.name}「${pick(lines)}」`);
  }
}
function castFlockSpell(monster, opts, dx, dy, effect, messages, { invoke = true } = {}) {
  const cost = FLOCK_MAGIC_MP_COSTS[effect] ?? 10;
  if (ensureFlockMp(monster) < cost || (invoke && !opts.monsterWandFn)) return false;
  monster.mp -= cost;
  const quotePool = monster.baseKind === "boss_flock_revenge"
    ? FLOCK_REVENGE_SPELL_LINES[effect] || FLOCK_SPELL_LINES[effect]
    : FLOCK_SPELL_LINES[effect];
  const quote = quotePool?.length ? pick(quotePool) : "詠唱成功！効果の説明は台本に書き忘れた！";
  messages.push(`${monster.name}は『${quote}』と唱えた！(MP-${cost})`);
  if (!invoke) return true;
  const previousEffect = monster.wandEffect;
  monster.wandEffect = effect;
  try {
    opts.monsterWandFn(monster, dx, dy);
  } finally {
    if (previousEffect === undefined) delete monster.wandEffect;
    else monster.wandEffect = previousEffect;
  }
  return true;
}

function hasFlockPurgeableStatus(monster) {
  return !!(
    (monster.poisonedTurns || 0) > 0 || monster.poisoned || monster.poisonHalfAtk || (monster.poisonArrowDamageHalves || 0) > 0 ||
    (monster.slowTurns || 0) > 0 || (monster.bossSlowTurns || 0) > 0 || monster._preSlowSpeed !== undefined ||
    (monster.confusedTurns || 0) > 0 || (monster.drunkTurns || 0) > 0 || (monster.drunkenTurns || 0) > 0 ||
    (monster.darknessTurns || 0) > 0 || (monster.fleeingTurns || 0) > 0 ||
    monster.blind || (monster.blindTurns || 0) > 0 || monster.bewitched || (monster.bewitchedTurns || 0) > 0 ||
    (monster.immobileTurns || 0) > 0 || (monster.pacifistTurns || 0) > 0 ||
    (monster.attackSealTurns || 0) > 0 || (monster.oilyTurns || 0) > 0 || (monster.soakedTurns || 0) > 0 ||
    (monster.caswackTurns || 0) > 0 || (monster.debuffAtkHalfTurns || 0) > 0 || (monster.debuffDefHalfTurns || 0) > 0
  );
}

function purifyFlockStatus(monster, messages) {
  const cures = [
    {
      label: "毒",
      active: () => (monster.poisonedTurns || 0) > 0 || monster.poisoned || monster.poisonHalfAtk || (monster.poisonArrowDamageHalves || 0) > 0,
      clear: () => {
        if (monster.poisonHalfAtk) monster.atk = monster.poisonOrigAtk ?? monster.atk;
        for (const key of ["poisoned", "poisonedTurns", "poisonHalfAtk", "poisonOrigAtk", "sporePoisonKillerId", "sporePoisonKillerName"]) delete monster[key];
        delete monster.poisonArrowDamageHalves;
        delete monster.poisonArrowDamageTurns;
      },
    },
    {
      label: "鈍足",
      active: () => (monster.slowTurns || 0) > 0 || (monster.bossSlowTurns || 0) > 0 || monster._preSlowSpeed !== undefined,
      clear: () => {
        if (monster._preSlowSpeed !== undefined) monster.speed = monster._preSlowSpeed;
        for (const key of ["slowTurns", "bossSlowTurns", "_preSlowSpeed"]) delete monster[key];
      },
    },
    { label: "混乱", active: () => (monster.confusedTurns || 0) > 0, clear: () => { delete monster.confusedTurns; } },
    {
      label: "酩酊",
      active: () => (monster.drunkTurns || 0) > 0 || (monster.drunkenTurns || 0) > 0,
      clear: () => { delete monster.drunkTurns; delete monster.drunkenTurns; },
    },
    { label: "暗闇", active: () => (monster.darknessTurns || 0) > 0, clear: () => { delete monster.darknessTurns; delete monster.darkDir; } },
    {
      label: "幻惑",
      active: () => (monster.fleeingTurns || 0) > 0 || monster.bewitched || (monster.bewitchedTurns || 0) > 0,
      clear: () => { delete monster.fleeingTurns; delete monster.bewitched; delete monster.bewitchedTurns; },
    },
    { label: "盲目", active: () => monster.blind || (monster.blindTurns || 0) > 0, clear: () => { delete monster.blind; delete monster.blindTurns; } },
    { label: "移動封じ", active: () => (monster.immobileTurns || 0) > 0, clear: () => { delete monster.immobileTurns; } },
    { label: "平和主義", active: () => (monster.pacifistTurns || 0) > 0, clear: () => { delete monster.pacifistTurns; } },
    { label: "攻撃封印", active: () => (monster.attackSealTurns || 0) > 0, clear: () => { delete monster.attackSealTurns; } },
    { label: "油まみれ", active: () => (monster.oilyTurns || 0) > 0, clear: () => { delete monster.oilyTurns; } },
    { label: "ずぶ濡れ", active: () => (monster.soakedTurns || 0) > 0, clear: () => { delete monster.soakedTurns; } },
    { label: "カスワック", active: () => (monster.caswackTurns || 0) > 0, clear: () => { delete monster.caswackTurns; } },
    {
      label: "攻撃力低下",
      active: () => (monster.debuffAtkHalfTurns || 0) > 0,
      clear: () => {
        if (monster._debuffOrigAtk !== undefined) monster.atk = monster._debuffOrigAtk;
        delete monster.debuffAtkHalfTurns;
        delete monster._debuffOrigAtk;
      },
    },
    {
      label: "防御力低下",
      active: () => (monster.debuffDefHalfTurns || 0) > 0,
      clear: () => {
        if (monster._debuffOrigDef !== undefined) monster.def = monster._debuffOrigDef;
        delete monster.debuffDefHalfTurns;
        delete monster._debuffOrigDef;
      },
    },
  ];
  const cure = cures.find((entry) => entry.active());
  if (!cure) return false;
  cure.clear();
  messages.push(`${monster.name}は浄化の魔法で${cure.label}を1つ解除した！`);
  return true;
}

function hasFreeFlockCloneCell(monster, dungeon, player) {
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]];
  return dirs.some(([dx, dy]) => {
    const x = monster.x + dx, y = monster.y + dy;
    return dungeon.map?.[y]?.[x] === T.FLOOR && !(x === player.x && y === player.y) &&
      !dungeon.monsters?.some(other => monsterOccupiesCell(other, x, y)) &&
      !dungeon.items?.some(item => item.x === x && item.y === y) &&
      !dungeon.traps?.some(trap => trap.x === x && trap.y === y) &&
      !dungeon.springs?.some(spring => spring.x === x && spring.y === y) &&
      !dungeon.bigboxes?.some(box => box.x === x && box.y === y) &&
      !dungeon.pentacles?.some(pc => pc.x === x && pc.y === y) &&
      !dungeon.gachaMachines?.some(machine => machine.x === x && machine.y === y) &&
      !dungeon.altars?.some(altar => altar.x === x && altar.y === y) &&
      !dungeon.dimensionalVaults?.some(vault => vault.x === x && vault.y === y) &&
      !dungeon.statues?.some(statue => statue.x === x && statue.y === y);
  });
}

function _monsterAIBody(m, dg, pl, ml, opts = {}) {
  installShinryuMightyGuardHpHook(m);
  const _isFlockBoss = m.baseKind === "boss_flock";
  const _isFlockRevenge = m.baseKind === "boss_flock_revenge";
  const _isFlockStalker = m.baseKind === "boss_flock_stalker";
  const _isFlockVariant = _isFlockBoss || _isFlockRevenge || _isFlockStalker;
  const _isGwen = m.baseKind === "boss_gwen";
  const _isGwenVeteran = m.baseKind === "boss_gwen_veteran";
  const _isGwenVariant = _isGwen || _isGwenVeteran;
  const _isAbsoluteVirtue = m.baseKind === "boss_absolute_virtue";
  if (_isFlockVariant && m.hp <= 0) return;
  if (_isGwenVariant && m.hp <= 0) return;
  if (_isGwen && opts.attackOnly) return;
  /* ボス階のまとめて行動する経路でも、グウェンは移動と召喚だけを行う。 */
  if (_isGwen && !opts.moveOnly) opts = { ...opts, moveOnly: true };
  if (m.isPlayerClone && m.hp <= 0) return;
  m.turnAttacks = m.turnAttacks || 0;
  if (_isFlockVariant) ensureFlockMp(m);
  const _moveOnly = opts.moveOnly || false;
  let _attackOnly = opts.attackOnly || false;
  let _movementLocked = false;
  let _flockMovementLocked = false;
  if (_isAbsoluteVirtue && m.hp > 0 && !m._absoluteVirtuePhaseTwo &&
      Number.isFinite(m.maxHp) && m.hp < m.maxHp * 0.25) {
    m._absoluteVirtuePhaseTwo = true;
    m.maxAttacks = 2;
    ml.push(`${m.name}が真の力を解放した！2回行動になった！`);
    pushSplashAnim(m.x, m.y, "#fff1a6");
  }
  if (_isAbsoluteVirtue && m.hp > 0 && !_attackOnly) {
    for (const [key, label] of [
      ["absoluteEvasionTurns", "絶対回避"],
      ["mightyStrikeTurns", "マイティストライク"],
      ["chainspellTurns", "連続魔"],
    ]) {
      if ((m[key] || 0) <= 0) continue;
      m[key] = Math.max(0, m[key] - 1);
      if (m[key] <= 0) ml.push(`${m.name}の${label}が切れた！`);
    }
    if (!m.sealed) {
      const heal = Math.min(20, Math.max(0, (m.maxHp || m.hp) - m.hp));
      if (heal > 0) {
        m.hp += heal;
        ml.push(`${m.name}は自然回復した！(+${heal}HP)`);
      }
    }
  }
  if (m.baseKind === "boss_hexachromatic") {
    const playerHiddenFromHex = (pl.invisibleTurns || 0) > 0 || (pl.potConfinedTurns || 0) > 0;
    const playerOnBlessedSanctuary = !inMagicSealRoom(pl.x, pl.y, dg) && !!dg.pentacles?.some(pentacle =>
      pentacle.kind === "sanctuary" && pentacle.blessed && pentacle.x === pl.x && pentacle.y === pl.y);
    const canContinueVicolo = canUseMireuSpecial(m) && !isAttackSealed(m) &&
      !playerHiddenFromHex && !playerOnBlessedSanctuary;
    if (_moveOnly && m._hexLiberatioCharging) {
      const movedWhileCharging = m.x !== m._hexLiberatioChargeX || m.y !== m._hexLiberatioChargeY;
      delete m._hexLiberatioCharging;
      delete m._hexLiberatioChargeX;
      delete m._hexLiberatioChargeY;
      if (movedWhileCharging || !canContinueVicolo) {
        delete m._hexLiberatioReady;
        ml.push(`${m.name}のヴィコロール・リベラティオは中断された！`);
      } else {
        m._hexLiberatioReady = true;
      }
    }
    if (_attackOnly && m._hexLiberatioCharging) return;
    if (m._hexLiberatioReady && !canContinueVicolo) {
      delete m._hexLiberatioReady;
      ml.push(`${m.name}のヴィコロール・リベラティオは中断された！`);
    }
    if (_attackOnly && m._hexAttackReady && !canContinueVicolo) {
      delete m._hexAttackReady;
      delete m._hexAttackLine;
    }
  }
  if (m.baseKind === "boss_ohplenty") {
    const playerHiddenFromOhplenty = (pl.invisibleTurns || 0) > 0 || (pl.potConfinedTurns || 0) > 0;
    if (!canUseOhplentySpecial(m) || playerHiddenFromOhplenty) {
      delete m._pullPlayerReady;
      delete m._caswackReady;
      delete m._deathTrapReady;
    }
  }
  if (_isFlockVariant) flockHpChangeDialogue(m, dg, ml, _attackOnly);
  if (m.baseKind === "boss_darkbullet") sionHpChangeDialogue(m, dg, ml, _attackOnly);
  if (_isFlockRevenge && _attackOnly && m._flockEarlySpellPending) {
    const effect = m._flockEarlySpellPending;
    delete m._flockEarlySpellPending;
    delete m._rangedAttackThisTurn;
    m.turnAttacks++;
    if (castFlockSpell(m, opts, 0, 0, effect, ml, { invoke: false })) purifyFlockStatus(m, ml);
    return;
  }
  if (_isGwenVariant && !_attackOnly && dg.visible?.[m.y]?.[m.x]) {
    m.gwenVisibleTurns = Math.min(4, (m.gwenVisibleTurns || 0) + 1);
  }
  let _rangedAttackReady = false;
  const _luFn = opts.luFn || (() => {});
  const _canMoveTo = (x, y) => (monsterBodySize(m) === 1 || canPlaceMonsterBody(dg, m, x, y, pl)) && (m.waterOnly
    ? inBounds(x, y) && (dg.map[y]?.[x] === T.WATER || dg.springs?.some(s => s.x === x && s.y === y))
    : canEnter(dg.map, x, y, _effFloat, dg, monEffectiveWaterWalker(m)));
  const _onHit = opts.onPlayerHit;
  const _onMiss = opts.onPlayerMiss;
  const _plPotHidden = (pl.potConfinedTurns || 0) > 0;
  /* 聖域チェック（魔封じの魔方陣が同部屋にあれば聖域効果は無効） */
  const _sanctSuppressed = inMagicSealRoom(pl.x, pl.y, dg);
  const _plOnSanc = !_sanctSuppressed && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === pl.x && pc.y === pl.y);
  const _plOnBlessedSanc = !_sanctSuppressed && _plOnSanc && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.blessed && pc.x === pl.x && pc.y === pl.y);
  const _plInvis = (pl.invisibleTurns || 0) > 0 || _plPotHidden;
  /* プレイヤー認識（canSee）。関数後半の特技ブロックより前でも使えるよう、
   * 宣言前参照（TDZ）にならない関数として定義する。呼び出し時点の座標で評価する。 */
  const _monsterCanSeePlayer = () => {
    const _monRoomNow = findRoom(dg.rooms, m.x, m.y);
    const _plRoomNow = findRoom(dg.rooms, pl.x, pl.y);
    const _sameRoomNow = _monRoomNow !== null && _plRoomNow !== null &&
      _monRoomNow.x === _plRoomNow.x && _monRoomNow.y === _plRoomNow.y;
    const _isGiantNow = monsterBodySize(m) > 1;
    const _giantSightlineNow = !_isGiantNow || monsterBodyHasLineOfSight(m, dg, pl.x, pl.y);
    const _inPlayerFovNow = monsterBodyCells(m).some(cell =>
      dg.visible?.[cell.y]?.[cell.x] && (!_isGiantNow || !isOpaqueMonsterSightTile(dg, cell.x, cell.y))
    );
    const _adjPlNow = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1);
    const _cloneCandidateNow = recognizedDecoyForMonster(m, dg, pl);
    const _cloneDecoyNow = _cloneCandidateNow && (!_isGiantNow || monsterBodyHasLineOfSight(m, dg, _cloneCandidateNow.x, _cloneCandidateNow.y))
      ? _cloneCandidateNow
      : null;
    const _cloneTargetedNow = !!_cloneDecoyNow?.isPlayerClone;
    return (!_plInvis && (_sameRoomNow || (_giantSightlineNow && (_adjPlNow || _inPlayerFovNow)))) || _cloneTargetedNow;
  };
  /* 重力の魔方陣：浮遊系モンスターの実効float（魔法無効モンスターは重力の影響を受けない）
   * floatTurns: 浮遊の罠など一時浮遊。封印中は固有float無効 */
  const _hasFloatFlag = monEffectiveFloat(m);
  const _effFloat = _hasFloatFlag && (monEffectiveMagicImmune(m) || !hasGravityPentacle(dg, m.x, m.y));
  /* 呪い重力の魔方陣：ゾーン内モンスターは浮遊状態扱い（魔法無効・封印中・通常重力下は無効） */
  const _isCursedGravFloat = !_hasFloatFlag && !monEffectiveMagicImmune(m) && !hasGravityPentacle(dg, m.x, m.y) && hasCursedGravityPentacle(dg, m.x, m.y);
  /* モンスターハウス仮眠：triggerMonsterHouseで解除されるまで動かない */
  if (m.dormantHouse) return;
  /* アイテムモドキ：拾われた直後の反撃は、このターンの敵フェーズでは重ねて行わない。
   * 移動フェーズでフラグを消すと、その直後の攻撃フェーズで二重攻撃になるため、
   * 攻撃フェーズまで保持してから消費する。 */
  if (m._itemMimicRevealed) {
    if (_attackOnly) delete m._itemMimicRevealed;
    return;
  }
  /* 目覚めたターンは行動しない（袋叩き防止） */
  if (m._justWoke) { m._justWoke = false; return; }
  /* 眠れる獅子は視界や隣接では起きず、攻撃など何かを受けるまで眠り続ける。 */
  if (m.subtype === "sleepingLion" && m.dormant) {
    const _lionWasHit = m.hp < (m._dormantHp ?? m.maxHp ?? m.hp);
    if (_lionWasHit || m._dormantTouched) {
      wakeIfDormant(m, ml);
      delete m._justWoke; // 起床判定自体がこの行動を消費する。次ターンは通常行動できる。
    } else {
      m._dormantHp = m.hp;
    }
    return;
  }
  /* 囮のペン（祝福）: 仮眠中でも起こして誘導（dormant チェックより先に処理）（魔封じで無効） */
  if (m.dormant && !m.dormantHouse && !inMagicSealRoom(m.x, m.y, dg) &&
      dg.pentacles?.some(pc => pc.kind === "decoy" && pc.blessed && !(pl.x === pc.x && pl.y === pc.y))) {
    m.dormant = false;
    m.aware = true;
    delete m._dormantHp;
    m._dormantTouched = false;
  }
  /* 通常仮眠：視界に入るか、何らかのアクションを受けたら即覚醒 */
  /* ボスは同じ部屋にプレイヤーが踏み込んだ瞬間に目覚める */
  /* ニーベルングの指輪：装備中はフロア中の全モンスターが目覚める */
  if (hasRingEffect(pl, "niebelung_ring") && m.dormant) {
    wakeIfDormant(m, ml);
  }
  if (m.dormant) {
    const _wasHit = m.hp < (m._dormantHp ?? m.hp);
    const _bossRoomEntry = m.isBoss && (() => {
      const _br = findRoom(dg.rooms, m.x, m.y);
      return _br !== null && findRoom(dg.rooms, pl.x, pl.y) === _br;
    })();
    if (dg.visible?.[m.y]?.[m.x] || _wasHit || m._dormantTouched || _bossRoomEntry) {
      wakeIfDormant(m, ml);
    } else {
      m._dormantHp = m.hp;
      return;
    }
  }
  /* 状態異常防止：毎ターンカウントダウン */
  if ((m.statusImmune || 0) > 0 && !_attackOnly) {
    m.statusImmune = Math.max(0, m.statusImmune - 1);
    if (m.statusImmune <= 0) ml.push(`${m.name}の状態防止が切れた！`);
  }
  /* バーサーク状態：カウントダウン */
  if ((m.berserkerTurns || 0) > 0) {
    if (!_attackOnly) m.berserkerTurns = Math.max(0, m.berserkerTurns - 1);
    if (m.berserkerTurns <= 0) ml.push(`${m.name}のバーサーク状態が解けた！`);
  }
  /* ずぶ濡れ状態：水の飛沫などで付与され、敵ターンごとに減少 */
  if ((m.soakedTurns || 0) > 0 && !_attackOnly) {
    m.soakedTurns = Math.max(0, m.soakedTurns - 1);
    if (m.soakedTurns <= 0) {
      ml.push(`${m.name}のずぶ濡れが解けた！`);
      if (m.baseKind === "firedemon" && !m.sealed) ml.push(`${m.name}の炎が戻った！`);
    }
  }
  if ((m.flameMantleTurns || 0) > 0 && !_attackOnly) {
    m.flameMantleTurns = Math.max(0, m.flameMantleTurns - 1);
    if (m.flameMantleTurns <= 0) ml.push(`${m.name}を包んでいた炎が消えた！`);
  }
  if ((m.flockReflectTurns || 0) > 0 && !_attackOnly) {
    m.flockReflectTurns = Math.max(0, m.flockReflectTurns - 1);
    if (m.flockReflectTurns <= 0) ml.push(`${m.name}の魔法反射結界が消えた！`);
  }
  if ((m.flockGuardTurns || 0) > 0 && !_attackOnly) {
    m.flockGuardTurns = Math.max(0, m.flockGuardTurns - 1);
    if (m.flockGuardTurns <= 0) {
      const bonus = Math.max(0, Number(m.flockGuardDefBonus) || 0);
      m.def = Math.max(0, m.def - bonus);
      if (m._debuffOrigDef !== undefined) m._debuffOrigDef = Math.max(0, m._debuffOrigDef - bonus);
      delete m.flockGuardDefBonus;
      ml.push(`${m.name}の守護結界が消えた！`);
    }
  }
  if ((m.mightyGuardTurns || 0) > 0 && !_attackOnly) {
    m.mightyGuardTurns = Math.max(0, m.mightyGuardTurns - 1);
    if (m.mightyGuardTurns <= 0) ml.push(`${m.name}のマイティガードが切れた！`);
  }
  /* 平和主義状態：攻撃できず、ランダムに1歩移動して終了 */
  if ((m.pacifistTurns || 0) > 0) {
    if (!_attackOnly) m.pacifistTurns = Math.max(0, m.pacifistTurns - 1);
    if (m.pacifistTurns <= 0) { ml.push(`${m.name}の平和主義状態が解けた！`); m.turnAccum = 0; }
    else if (_isFlockVariant && flockHasNoManaTurn(m, dg, ml, _attackOnly)) return;
    else if (_attackOnly || isStationaryMonster(m)) return;
    else if (!_attackOnly) {
      const _pdirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
      const _pshuf = [..._pdirs].sort(() => Math.random() - 0.5);
      for (const [_pdx, _pdy] of _pshuf) {
        const _pnx = m.x + _pdx, _pny = m.y + _pdy;
        if (!_canMoveTo(_pnx, _pny)) continue;
        if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _pnx, _pny))) continue;
        if (_pnx === pl.x && _pny === pl.y) continue;
        if (!inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _pnx && pc.y === _pny)) continue;
        m.dir = { x: _pdx, y: _pdy }; m.x = _pnx; m.y = _pny; m._movedThisTurn = true; break;
      }
      return;
    }
  }
  /* 毒状態：毎行動、現HP×6%+6ダメージ */
  if ((m.poisonedTurns || 0) > 0 && !_attackOnly) {
    m.poisonedTurns = Math.max(0, m.poisonedTurns - 1);
    const _pdmg = Math.floor(m.hp * 0.06) + 6;
    m.hp -= _pdmg;
    ml.push(`毒に侵された${m.name}は${_pdmg}ダメージ！`);
    resolveParalysisHit(m, ml);
    if (m.hp <= 0) {
      const _sporeKiller = m.sporePoisonKillerId
        ? (dg.monsters.find(other => other.id === m.sporePoisonKillerId) || {
            id: m.sporePoisonKillerId, name: m.sporePoisonKillerName || "毒キノコ", hp: 0,
          })
        : null;
      killMonster(m, dg, pl, ml, _luFn, false, _sporeKiller);
      return;
    }
    if (m.poisonedTurns <= 0) {
      ml.push(`${m.name}の毒が切れた。`);
      if (m.poisonHalfAtk) { m.atk = m.poisonOrigAtk ?? m.atk; delete m.poisonHalfAtk; delete m.poisonOrigAtk; }
      m.poisoned = false;
      delete m.sporePoisonKillerId;
      delete m.sporePoisonKillerName;
    }
  }
  /* 逆襲のフロックは、毒の継続ダメージを受けてから行動可能な異常を浄化する。 */
  if ((_isFlockRevenge || _isFlockStalker) && hasFlockPurgeableStatus(m) &&
      !(m.sleepTurns > 0 || m.paralyzed || (m.petrifiedTurns || 0) > 0 || (m.knockdownTurns || 0) > 0 || (m.frozenTurns || 0) > 0) &&
      !!opts.monsterWandFn && !m.sealed && !isMonsterBerserk(m) &&
      !inMagicSealRoom(m.x, m.y, dg) &&
      ensureFlockMp(m) >= FLOCK_MAGIC_MP_COSTS.purify_magic) {
    if (_moveOnly && !_attackOnly) {
      m._flockEarlySpellPending = "purify_magic";
      m._rangedAttackThisTurn = true;
      return;
    }
    if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
      delete m._flockPendingSpell;
      delete m._flockPendingCorneredSpell;
      delete m._rangedAttackThisTurn;
      m.turnAttacks++;
      if (castFlockSpell(m, opts, 0, 0, "purify_magic", ml, { invoke: false })) purifyFlockStatus(m, ml);
    }
    return;
  }
  /* 盲目状態（ボスのみターン経過で解除） */
  if (m.blind && m.isBoss && !_attackOnly) {
    m.blindTurns = Math.max(0, ((m.blindTurns || 0) - 1));
    if (m.blindTurns <= 0) { m.blind = false; ml.push(`${m.name}の盲目が解けた！`); m.turnAccum = 0; m._movedThisTurn = true; return; }
  }
  /* 幻惑状態（ボスのみターン経過で解除） */
  if (m.bewitched && m.isBoss && !_attackOnly) {
    m.bewitchedTurns = Math.max(0, ((m.bewitchedTurns || 0) - 1));
    if (m.bewitchedTurns <= 0) { m.bewitched = false; ml.push(`${m.name}の幻惑が解けた！`); m.turnAccum = 0; m._movedThisTurn = true; return; }
  }
  if ((m.attackSealTurns || 0) > 0 && !_attackOnly) {
    m.attackSealTurns = Math.max(0, m.attackSealTurns - 1);
    if (m.attackSealTurns <= 0) ml.push(`${m.name}の攻撃封印が解けた！`);
  }
  /* ちらにくつんのく：シャープストライク（攻撃力1.5倍バフ）持続カウントダウン */
  if ((m.sharpStrikeTurns || 0) > 0 && !_attackOnly) {
    m.sharpStrikeTurns = Math.max(0, m.sharpStrikeTurns - 1);
    if (m.sharpStrikeTurns <= 0) {
      ml.push(`${m.name}の毒針の鋭い輝きが収まった。（攻撃力上昇終了）`);
    }
  }
  /* タイサイジン：リフレシュ（HP持続回復：20ターン毎ターン5回復） */
  if ((m.refreshTurns || 0) > 0 && !_attackOnly) {
    m.refreshTurns--;
    if (!m.sealed) {
      const _rHeal = Math.min(5, m.maxHp - m.hp);
      if (_rHeal > 0) {
        m.hp += _rHeal;
        ml.push(`${m.name}はリフレシュの力で回復した！(+${_rHeal}HP)`);
      }
    }
    if (m.refreshTurns <= 0) {
      ml.push(`${m.name}のリフレシュの効果が切れた。`);
    }
  }
  /* カスワック状態カウントダウン（モンスター） */
  if ((m.caswackTurns || 0) > 0 && !_attackOnly) {
    m.caswackTurns--;
    if (m.caswackTurns <= 0) {
      ml.push(`${m.name}のカスワックの呪いが解けた！`);
    }
  }
  /* 封印状態（ボスのみターン経過で解除） */
  if (m.sealed && m.isBoss && !_attackOnly) {
    if ((m.sealedTurns || 0) > 0) {
      m.sealedTurns = Math.max(0, m.sealedTurns - 1);
      /* 封印は解除されたターンから通常行動できる。睡眠・金縛りとは異なり、ここでreturnしない。 */
      if (m.sealedTurns <= 0) { m.sealed = false; delete m._flockSealedDialogueShown; ml.push(`${m.name}の封印が解けた！`); }
    }
  }
  /* ── 拘束解除チェック：プレイヤーが1マス超離れた or 捕獲者が状態異常 ── */
  if ((m.subtype === "grabber" || m.subtype === "giantEel") && pl.capturedBy === m.id) {
    releaseInvalidCapture(pl, dg, ml);
  }

  /* 石化状態：4ターンの間、攻撃・移動ともにできない。 */
  if ((m.petrifiedTurns || 0) > 0) {
    if (!_attackOnly) m.petrifiedTurns = Math.max(0, m.petrifiedTurns - 1);
    if (m.petrifiedTurns <= 0) {
      ml.push(`${m.name}の石化が解けた！`);
      m.turnAccum = 0;
      m._movedThisTurn = true;
    }
    return;
  }

  if (m.sleepTurns > 0) {
    if (!_attackOnly) m.sleepTurns = Math.max(0, m.sleepTurns - 1);
    if (m.sleepTurns <= 0) { ml.push(`${m.name}の睡眠が解けた！`); m.turnAccum = 0; m._movedThisTurn = true; }
    return;
  }
  /* 転倒状態：罠で転んだ敵は2ターン、攻撃・移動ともにできない。 */
  if ((m.knockdownTurns || 0) > 0) {
    if (!_attackOnly) m.knockdownTurns = Math.max(0, m.knockdownTurns - 1);
    if (m.knockdownTurns <= 0) {
      ml.push(`${m.name}が起き上がった！`);
      m.turnAccum = 0;
      m._movedThisTurn = true;
    }
    return;
  }
  /* 金縛り: 被ダメで解除。通常敵は時間制限なし。ボスのみ付与時に半分の paralyzeTurns で時間解除 */
  if (m._pendingParalysisOutcome) {
    const outcome = m._pendingParalysisOutcome.type;
    delete m._pendingParalysisOutcome;
    if (outcome === "weakened") {
      ml.push(`${m.name ? `${m.name}の` : ""}強い金縛りが弱まった！(あと1回で解除)`);
    } else if (!m.paralyzed) {
      ml.push(`${m.name}はダメージで金縛りが解けた！`);
      m.turnAccum = 0; m._movedThisTurn = true; return;
    }
  }
  if (m.paralyzed) {
    if (m._paralyzeHp != null && m.hp < m._paralyzeHp) {
      weakenOrClearParalysis(m, ml);
      if (!m.paralyzed) ml[ml.length - 1] = `${m.name}はダメージで金縛りが解けた！`;
      m.turnAccum = 0; m._movedThisTurn = true; return;
    }
    if (m.isBoss && (m.paralyzeTurns || 0) > 0 && !_attackOnly) {
      m.paralyzeTurns = Math.max(0, m.paralyzeTurns - 1);
      if (m.paralyzeTurns <= 0) {
        m.paralyzed = false; m._paralyzeHp = null; m.paralyzeHits = 0;
        ml.push(`${m.name}の金縛りが解けた！`);
        m.turnAccum = 0; m._movedThisTurn = true; return;
      }
    }
    if (m.paralyzed) return;
  }

  /* ── berserker（バーサーカー等）：敵味方区別なく攻撃、店主除く ── */
  /* バーサーク状態の敵は特技を使用せず、通常攻撃と接近移動のみを行う（受動特性は封印されない） */
  if (isMonsterBerserk(m)) {
    delete m._rangedAttackThisTurn;
    delete m._defHalfMagicReady;
    delete m._pentacleDrawReady;
    delete m._mimicReady;
    delete m._mimicSourceId;
    delete m._potionHealerTarget;
    delete m._potionHealerAttempted;
    delete m._willowAttackType;
    delete m._ramChargeReady;
    delete m._petroBreathReady;
    delete m._pullPlayerReady;
    delete m._caswackReady;
    delete m._deathTrapReady;
    delete m._hexLiberatioCharging;
    delete m._hexLiberatioReady;
    delete m._hexAttackReady;
    delete m._flockPendingSpell;
    delete m._flockEarlySpellPending;

    m.aware = true;
    /* 隣接ターゲット（店主除く、生存中、擬態中モドキ除く）を探す */
    const _bcAdj = (dg.monsters || []).filter(o =>
      o !== m && o.type !== "shopkeeper" && (o.hp || 0) > 0 &&
      !(o.subtype === "itemMimic" && o.disguisedAsItem !== false) &&
      Math.abs(o.x - m.x) <= 1 && Math.abs(o.y - m.y) <= 1
    );
    const _bcAdjPl = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && !_plOnSanc;
    const _strifeRingPlayerPriority = strifeRingTarget(m, dg, pl) === pl;
    /* 攻撃フェーズ：隣接ターゲットを攻撃 */
    if (!_moveOnly && (_bcAdj.length > 0 || _bcAdjPl) && m.turnAttacks < monEffectiveMaxAttacks(m)) {
      if (isAttackSealed(m)) {
        ml.push(`${m.name}は攻撃が封印されていて攻撃できない！`);
        return;
      }
      m.turnAttacks++;
      if (_strifeRingPlayerPriority || (_bcAdjPl && (_bcAdj.length === 0 || Math.random() < 0.5))) {
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      } else {
        const _bTarget = pick(_bcAdj);
        m.dir = { x: Math.sign(_bTarget.x - m.x), y: Math.sign(_bTarget.y - m.y) };
        const rawDmg = monScaleOutgoingDamage(m, Math.max(1, calcAtkDefDmg(m.atk || 1, _bTarget.def || 0, { defWeight: 1 }) + rng(-1, 1)));
        const res = applyDamageToMonster(_bTarget, rawDmg, {
          isPhysical: true,
          skipBarrier: true,
          attacker: m,
          dungeon: dg,
          player: pl,
          messages: ml,
          killIfDead: true,
          luFn: _luFn || null,
        });
        if (!res.blocked) {
          ml.push(`${m.name}が${_bTarget.name}に攻撃！${res.damage}ダメージ！`);
        }
      }
      return;
    }
    /* 移動フェーズ：最も近いターゲット（店主除く、生存中）に向かう */
    if (!_attackOnly) {
      if (_strifeRingPlayerPriority) return;
      let _bTx = pl.x, _bTy = pl.y;
      let _bNearDist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
      for (const _bm of (dg.monsters || [])) {
        if (_bm === m || _bm.type === "shopkeeper" || (_bm.hp || 0) <= 0) continue;
        if (_bm.subtype === "itemMimic" && _bm.disguisedAsItem !== false) continue;
        const _bd = Math.max(Math.abs(_bm.x - m.x), Math.abs(_bm.y - m.y));
        if (_bd < _bNearDist) { _bNearDist = _bd; _bTx = _bm.x; _bTy = _bm.y; }
      }
      const _bNext = bfsNext(dg.map, [], m.x, m.y, _bTx, _bTy, m, 40, dg.pentacles, _effFloat, (x, y) => canEnter(dg.map, x, y, _effFloat, dg, monEffectiveWaterWalker(m)), false, dg.rooms, dg);
      if (_bNext &&
          !dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _bNext.x && pc.y === _bNext.y) &&
          !dg.monsters?.some(o => o !== m && monsterOccupiesCell(o, _bNext.x, _bNext.y)) &&
          !(_bNext.x === pl.x && _bNext.y === pl.y)) {
        m.dir = { x: _bNext.x - m.x, y: _bNext.y - m.y };
        m.x = _bNext.x; m.y = _bNext.y;
        m._movedThisTurn = true;
      }
    }
    return;
  }

  /* 封印中のピュロボロスは特技や骨への移動・蘇生を試みず、通常の封印された敵と同じAI（接近・殴り）へ落とす。 */
  if (m.baseKind === "boss_pyrobolos" && m.sealed) {
    delete m._pyrobolosPursuingBone;
    delete m._pyrobolosSanctuaryBlocked;
    delete m._pyrobolosSelfDestructReady;
    delete m._pyrobolosBeamReady;
    delete m._pyrobolosMeleeReady;
    delete m._pyrobolosReviveBoneId;
    delete m._rangedAttackThisTurn;
  }

  /* ピュロボロス：同群の骨への復帰を優先し、隣接自爆・歩数光線を予約して行動する。 */
  if (m.baseKind === "boss_pyrobolos" && !m.sealed) {
    const _pyroAdjPlayer = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1);
    const _pyroBones = () => (dg.traps || []).filter(trap =>
      trap.effect === "bone" && trap.pyrobolosGroupId === m.pyrobolosGroupId,
    );
    const _pyroBoneAdjacent = (bone) => Math.max(Math.abs(m.x - bone.x), Math.abs(m.y - bone.y)) <= 1;
    const _pyroLine = () => {
      const dx = pl.x - m.x, dy = pl.y - m.y;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      const inLine = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
      const visible = !_plPotHidden && (pl.invisibleTurns || 0) <= 0 &&
        !!dg.visible?.[m.y]?.[m.x] && hasLOS(dg.map, m.x, m.y, pl.x, pl.y);
      return visible && inLine && distance >= 2 && distance <= 10;
    };
    const _pyroFireBeam = () => {
      const damage = Math.floor(Math.max(0, Number(dg.floorTurns) || 0) / 2);
      m.turnAttacks++;
      _resolveBolt(m, dg, pl, ml, _luFn, {
        dx: Math.sign(pl.x - m.x), dy: Math.sign(pl.y - m.y),
        baseRange: 10, wind: false, animColor: "#ff642d",
        fireMsg: `${m.name}が歩数光線を放った！`, boltName: "歩数光線",
        deathCause: `${m.name}の歩数光線で`,
        calcPlDmg: () => damage,
        calcMonDmg: () => damage,
        ignorePoisonScale: true,
      });
    };
    const _pyroSelfDestruct = () => {
      if (isFireExplosionNullified(dg, pl)) {
        ml.push(`呪われた爆発の魔方陣が${m.name}の自爆を打ち消した！`);
        m.turnAttacks++;
        return;
      }
      const x = m.x, y = m.y, name = m.name;
      m.turnAttacks++;
      m.hp = 0;
      killMonster(m, dg, pl, ml, _luFn, true, m);
      if (m.hp > 0 || (dg.monsters || []).includes(m)) return;
      doExplosion(x, y, dg, pl, ml, null, `${name}の自爆`, null, _luFn, false, true, true, true);
    };
    const _pyroTryRevive = (bone) => {
      if (!bone || !(dg.traps || []).includes(bone)) return false;
      m.turnAttacks++;
      if (isRevivalSuppressedAt(dg, bone.x, bone.y)) {
        removeTrap(dg, bone, ml, {
          skipLoot: true, p: pl,
          message: `${REVIVAL_SUPPRESS_MSG}骨からの復活は失敗した。`,
        });
        return true;
      }
      if (isAttackSealed(m)) {
        const turn = Number(dg.floorTurns) || 0;
        if (bone._pyrobolosSealMessageTurn !== turn) {
          bone._pyrobolosSealMessageTurn = turn;
          ml.push(`${m.name}は攻撃が封印されていて復活魔法を使えない！`);
        }
        return true;
      }
      const _pyroMagicSealBlocked = inMagicSealRoom(m.x, m.y, dg) || inMagicSealRoom(bone.x, bone.y, dg);
      if (_pyroMagicSealBlocked) {
        const turn = Number(dg.floorTurns) || 0;
        if (bone._pyrobolosSealMessageTurn !== turn) {
          bone._pyrobolosSealMessageTurn = turn;
          ml.push(`魔封じの魔方陣が${m.name}の復活魔法を封じた！`);
        }
        return true;
      }
      const dirs = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
      let spawn = null;
      for (const [dx, dy] of dirs) {
        const x = bone.x + dx, y = bone.y + dy;
        if (dg.map[y]?.[x] !== T.FLOOR || (x === pl.x && y === pl.y)) continue;
        if ((dg.monsters || []).some(other => monsterOccupiesCell(other, x, y))) continue;
        if (dg.items?.some(item => item.x === x && item.y === y) ||
            dg.traps?.some(trap => trap !== bone && trap.x === x && trap.y === y) ||
            dg.springs?.some(spring => spring.x === x && spring.y === y) ||
            dg.bigboxes?.some(box => box.x === x && box.y === y) ||
            dg.pentacles?.some(pentacle => pentacle.x === x && pentacle.y === y) ||
            dg.statues?.some(statue => statue.x === x && statue.y === y) ||
            dg.altars?.some(altar => altar.x === x && altar.y === y) ||
            dg.gachaMachines?.some(machine => machine.x === x && machine.y === y) ||
            dg.dimensionalVaults?.some(vault => vault.x === x && vault.y === y) ||
            (dg.stairUp?.x === x && dg.stairUp?.y === y) || (dg.stairDown?.x === x && dg.stairDown?.y === y)) continue;
        spawn = { x, y };
        break;
      }
      if (!spawn) {
        ml.push(`${bone.name}の周囲に復活できる空き場所がない！`);
        return true;
      }
      if (inMagicSealRoom(spawn.x, spawn.y, dg)) {
        const turn = Number(dg.floorTurns) || 0;
        if (bone._pyrobolosSealMessageTurn !== turn) {
          bone._pyrobolosSealMessageTurn = turn;
          ml.push(`魔封じの魔方陣が${m.name}の復活魔法を封じた！`);
        }
        return true;
      }
      const data = bone.monData || {};
      removeTrap(dg, bone, ml, { skipLoot: true, p: pl });
      const revived = {
        ...data, id: uid(), x: spawn.x, y: spawn.y,
        hp: data.maxHp ?? data.hp, maxHp: data.maxHp ?? data.hp,
        baseSpeed: data.speed ?? 1, turnAccum: 0, turnAttacks: 0,
        aware: true, dormant: false,
        dir: { x: 0, y: 0 }, lastPx: pl.x, lastPy: pl.y, patrolTarget: null,
        _summonedAtActionTime: pl.actionTime || 0,
      };
      delete revived._dormantHp;
      dg.monsters.push(revived);
      ml.push(`${bone.name}から${revived.name}が蘇った！`);
      return true;
    };
    const _pyroMoveToBone = (bone) => {
      const targets = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const x = bone.x + dx, y = bone.y + dy;
        if ((x === pl.x && y === pl.y) || !_canMoveTo(x, y)) continue;
        if ((dg.monsters || []).some(other => other !== m && monsterOccupiesCell(other, x, y))) continue;
        targets.push({ x, y, distance: Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) });
      }
      targets.sort((a, b) => a.distance - b.distance);
      const tileFilter = (x, y) => !(x === pl.x && y === pl.y) && _canMoveTo(x, y);
      for (const target of targets) {
        const next = bfsNext(dg.map, dg.monsters || [], m.x, m.y, target.x, target.y, m,
          40, dg.pentacles, _effFloat, tileFilter, false, dg.rooms, dg);
        if (!next || (next.x === pl.x && next.y === pl.y) ||
            (dg.monsters || []).some(other => other !== m && monsterOccupiesCell(other, next.x, next.y))) continue;
        m.dir = { x: next.x - m.x, y: next.y - m.y };
        m.x = next.x;
        m.y = next.y;
        m._movedThisTurn = true;
        return true;
      }
      return false;
    };
    const _pyroAct = () => {
      if (m._pyrobolosSanctuaryBlocked) {
        delete m._pyrobolosSanctuaryBlocked;
        m.turnAttacks++;
        return true;
      }
      if (m._pyrobolosSelfDestructReady) {
        delete m._pyrobolosSelfDestructReady;
        _pyroSelfDestruct();
        return true;
      }
      if (m._pyrobolosBeamReady) {
        delete m._pyrobolosBeamReady;
        if (!m.sealed) _pyroFireBeam();
        return true;
      }
      if (m._pyrobolosMeleeReady) {
        delete m._pyrobolosMeleeReady;
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, damage => `${m.name}の攻撃！${damage}ダメージ！`, {
          onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn,
        });
        return true;
      }
      return false;
    };

    const bones = _pyroBones();
    const _pyroRoom = findRoom(dg.rooms, m.x, m.y);
    const _pyroSameRoom = !!_pyroRoom && findRoom(dg.rooms, pl.x, pl.y) === _pyroRoom;
    const _pyroHiddenPlayer = _plPotHidden || (pl.invisibleTurns || 0) > 0;
    const _pyroCanSee = !_pyroHiddenPlayer && (_pyroSameRoom ||
      (!!dg.visible?.[m.y]?.[m.x] && hasLOS(dg.map, m.x, m.y, pl.x, pl.y)));
    const _pyroStrifeTarget = strifeRingTarget(m, dg, pl);
    const _pyroStrifeThreat = strifeRingPlayerThreat(m, dg, pl, opts, {
      canSee: _pyroCanSee,
      sameRoom: _pyroSameRoom,
      plOnSanc: _plOnSanc,
      plOnBlessedSanc: _plOnBlessedSanc,
    });
    if (_pyroStrifeTarget && !_pyroStrifeThreat) {
      m.aware = true;
      m.lastPx = _pyroStrifeTarget.x;
      m.lastPy = _pyroStrifeTarget.y;
      if (_moveOnly) return;
      performStrifeRingAttack(m, _pyroStrifeTarget, dg, pl, ml, opts);
      return;
    }
    if (_moveOnly) {
      delete m._pyrobolosPursuingBone;
      delete m._pyrobolosSanctuaryBlocked;
      delete m._pyrobolosSelfDestructReady;
      delete m._pyrobolosBeamReady;
      delete m._pyrobolosMeleeReady;
      if (_pyroAdjPlayer) {
        if (_plOnSanc) {
          m._pyrobolosSanctuaryBlocked = true;
          return;
        }
        if (monCanUseExplosiveAbility(m) && !isAttackSealed(m) &&
            m.turnAttacks < monEffectiveMaxAttacks(m) && Math.random() < 0.20) {
          m._pyrobolosSelfDestructReady = true;
          return;
        }
        const bone = bones.find(_pyroBoneAdjacent);
        if (bone) {
          m._pyrobolosReviveBoneId = bone.id;
          return;
        }
        m._pyrobolosMeleeReady = true;
        return;
      }
      if (bones.length > 0) {
        m._pyrobolosPursuingBone = true;
        const bone = [...bones].sort((a, b) =>
          Math.max(Math.abs(m.x - a.x), Math.abs(m.y - a.y)) - Math.max(Math.abs(m.x - b.x), Math.abs(m.y - b.y)),
        )[0];
        if (_pyroBoneAdjacent(bone)) {
          m._pyrobolosReviveBoneId = bone.id;
          return;
        }
        m._pyrobolosPursuingBone = true;
        _pyroMoveToBone(bone);
        return;
      }
      if (!m.sealed && !isAttackSealed(m) && m.turnAttacks < monEffectiveMaxAttacks(m) && _pyroLine() && Math.random() < 0.25) {
        m._pyrobolosBeamReady = true;
        return;
      }
    } else if (_attackOnly) {
      if (_pyroAct()) return;
      const pendingBone = bones.find(bone => bone.id === m._pyrobolosReviveBoneId);
      delete m._pyrobolosReviveBoneId;
      if (pendingBone) { _pyroTryRevive(pendingBone); return; }
      if (_pyroAdjPlayer) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, damage => `${m.name}の攻撃！${damage}ダメージ！`, {
          onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn,
        });
        return;
      }
      if (bones.length > 0) {
        const bone = bones.find(_pyroBoneAdjacent);
        if (bone) _pyroTryRevive(bone);
        return;
      }
      return;
    } else {
      if (_pyroAdjPlayer) {
        if (_plOnSanc) { m.turnAttacks++; return; }
        if (monCanUseExplosiveAbility(m) && !isAttackSealed(m) &&
            m.turnAttacks < monEffectiveMaxAttacks(m) && Math.random() < 0.20) {
          _pyroSelfDestruct();
          return;
        }
        const bone = bones.find(_pyroBoneAdjacent);
        if (bone) { _pyroTryRevive(bone); return; }
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, damage => `${m.name}の攻撃！${damage}ダメージ！`, {
          onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn,
        });
        return;
      }
      if (bones.length > 0) {
        m._pyrobolosPursuingBone = true;
        const bone = [...bones].sort((a, b) =>
          Math.max(Math.abs(m.x - a.x), Math.abs(m.y - a.y)) - Math.max(Math.abs(m.x - b.x), Math.abs(m.y - b.y)),
        )[0];
        if (_pyroBoneAdjacent(bone)) _pyroTryRevive(bone);
        else _pyroMoveToBone(bone);
        return;
      }
      if (!m.sealed && !isAttackSealed(m) && m.turnAttacks < monEffectiveMaxAttacks(m) && _pyroLine() && Math.random() < 0.25) {
        _pyroFireBeam();
        return;
      }
    }
  }

  /* バタリングラムのブレス予約中：状態異常や強制移動を受けない限り、移動・別攻撃を行わず次ターンのブレス発射に専念する */
  if (m.baseKind === "boss_batteringram" && (m._isPetroBreathing || dg.pendingPetroBreaths?.some(b => b.sourceId === m.id))) {
    m._movedThisTurn = true;
    m.turnAttacks = monEffectiveMaxAttacks(m);
    return;
  }
  /* オープレンティのカスワック予約中：状態異常や強制移動を受けない限り、移動・別攻撃を行わず次ターンの発動に専念する */
  if (m.baseKind === "boss_ohplenty" && (m._isCaswackCasting || dg.pendingCaswacks?.some(c => c.sourceId === m.id))) {
    m._movedThisTurn = true;
    m.turnAttacks = monEffectiveMaxAttacks(m);
    return;
  }
  /* ===== 特殊AI ===== */
  /* ボスの毎ターン処理（回復・クールダウン進行）は、移動したターンでも止まらないよう
     フロアターン単位で1回だけ進める。攻撃の代わりになる発動部分は従来どおり攻撃フェーズ側に残す。
     floorTurns が無い呼び出し（テスト等）では毎回進める従来動作にする */
  const _bossTickDue = () => {
    const _ft = dg.floorTurns;
    if (typeof _ft !== "number") return true;
    if (m._bossTickTurn === _ft) return false;
    m._bossTickTurn = _ft;
    return true;
  };
  /* 遺物の番人：7ターンごとにプレイヤーの隣に瞬間移動（逃げ場なし）
     HP50%以下で激昂：毎ターン5HP回復 + 次ワープまでの間隔が4ターンに縮む */
  if (m.baseKind === "pursuer" && !m.sealed && _bossTickDue()) {
    const _enraged = m.hp <= m.maxHp * 0.5;
    if (_enraged && !m._enragedPursuer) {
      m._enragedPursuer = true;
      ml.push(`${m.name}が怒りに燃えた！その目が赤く輝く…！`);
    }
    /* HP回復（激昂後のみ） */
    if (_enraged) {
      const _rh = Math.min(5, m.maxHp - m.hp);
      if (_rh > 0) { m.hp += _rh; }
    }
    /* ワープカウントダウン */
    const _warpInterval = _enraged ? 4 : 7;
    m._warpCooldown = (m._warpCooldown === undefined ? _warpInterval : m._warpCooldown) - 1;
  }
  if (m.baseKind === "pursuer" && !m.sealed && !_moveOnly) {
    const _warpInterval = (m.hp <= m.maxHp * 0.5) ? 4 : 7;
    if ((m._warpCooldown || 0) <= 0) {
      m._warpCooldown = _warpInterval;
      const _warpDirs = shuffle([[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]);
      let _warped = false;
      for (const [_wdx, _wdy] of _warpDirs) {
        const _wx = pl.x + _wdx, _wy = pl.y + _wdy;
        if (dg.map[_wy]?.[_wx] !== T.FLOOR) continue;
        if (dg.monsters.some(mn => mn !== m && monsterOccupiesCell(mn, _wx, _wy))) continue;
        m.x = _wx; m.y = _wy;
        ml.push(`${m.name}が閃光とともに${plName(pl)}の目前に降り立った！`);
        _warped = true;
        break;
      }
      if (!_warped) m._warpCooldown = 1; /* 失敗したらすぐ再試行 */
    }
  }
  /* シオン・ザ・ダークブレット：射程内の一直線上なら必ず銃撃 */
  /* 専用の先行分岐は囮誘導より前に実行されるため、ここでも囮の経路を確認する。 */
  const _earlyDecoy = recognizedDecoyForMonster(m, dg, pl);
  const _earlyDecoyPathOpen = _earlyDecoy && hasOpenDecoyPath(m, dg, pl, _earlyDecoy, _effFloat);
  if (_earlyDecoyPathOpen) delete m._rangedAttackThisTurn;
  if (m.baseKind === "boss_darkbullet" && !m.sealed && !_moveOnly && !_earlyDecoyPathOpen) {
    delete m._rangedAttackThisTurn;
    const _dbAdx = pl.x - m.x, _dbAdy = pl.y - m.y;
    const _dbLen = Math.max(Math.abs(_dbAdx), Math.abs(_dbAdy));
    const _dbInLine = _dbAdx === 0 || _dbAdy === 0 || Math.abs(_dbAdx) === Math.abs(_dbAdy);
    const _dbLOS = (dg.visible?.[m.y]?.[m.x] ?? false) && hasLOS(dg.map, m.x, m.y, pl.x, pl.y);
    if (_dbLOS && _dbInLine && _dbLen >= 2 && _dbLen <= 10 && m.turnAttacks < monEffectiveMaxAttacks(m)) {
      sionDialogue(m, dg, pl, ml, { isFiring: true, attackOnly: _attackOnly });
      _resolveBolt(m, dg, pl, ml, _luFn, {
        dx: Math.sign(pl.x - m.x), dy: Math.sign(pl.y - m.y),
        baseRange: 10, animColor: "#111111",
        fireMsg: `${m.name}が銃撃した！`, boltName: "銃弾",
        deathCause: `${m.name}の銃撃で`,
        calcPlDmg: () => calcAtkDefDmg(m.atk + 6, calcPlayerDef(pl), { defWeight: 1.5 }),
        calcMonDmg: (mon) => Math.max(1, m.atk - Math.floor((mon.def || 0) / 2) + rng(-2, 2)),
      });
      if (m.hp > 0) m.turnAttacks++;
      return;
    }
  }

  /* 深淵の番人：毎ターン8HP回復（最大HPを超えない） */
  if (m.baseKind === "boss_guardian" && !m.sealed && _bossTickDue()) {
    const _heal = Math.min(8, m.maxHp - m.hp);
    if (_heal > 0) { m.hp += _heal; ml.push(`${m.name}は傷を再生した！(+${_heal}HP)`); }
  }
  /* 魔神王：5ターンごとに周囲に取り巻きを1体召喚（召喚したターンは攻撃しない） */
  if (m.baseKind === "boss_demonking" && !m.sealed && _bossTickDue()) {
    m._summonCooldown = (m._summonCooldown || 0) - 1;
  }
  if (m.baseKind === "boss_demonking" && !m.sealed && !_moveOnly) {
    if ((m._summonCooldown || 0) <= 0) {
      m._summonCooldown = 5;
      const _bDirs = shuffle([[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]);
      const _shuffled = _bDirs;
      let _summoned = false;
      for (const [_sdx, _sdy] of _shuffled) {
        const _sx = m.x + _sdx, _sy = m.y + _sdy;
        if (dg.map[_sy]?.[_sx] !== T.FLOOR) continue;
        if (dg.monsters.some(mn => monsterOccupiesCell(mn, _sx, _sy))) continue;
        if (pl.x === _sx && pl.y === _sy) continue;
        const _depth = Math.max(0, pl.depth ?? (m.bossTier || 4) * 4);
        dg.monsters.push(makeMonster(_depth, _sx, _sy, { aware: true, lastPx: m.x, lastPy: m.y, dungeonType: dg.dungeonType ?? null, excludeLarge: true }));
        ml.push(`${m.name}が魔力で手下を召喚した！`);
        _summoned = true;
        break;
      }
      if (_summoned) return; /* 召喚したターンは行動消費 */
      m._summonCooldown = 1; /* 召喚できなければすぐ再試行 */
    }
  }

  /* 骸骨王：3ターンごとに周囲に手下を2体召喚（最大8体）（召喚したターンは攻撃しない） */
  if (m.baseKind === "boss_skullking" && !m.sealed && _bossTickDue()) {
    m._summonCooldown = (m._summonCooldown || 0) - 1;
  }
  if (m.baseKind === "boss_skullking" && !m.sealed && !_moveOnly) {
    if ((m._summonCooldown || 0) <= 0) {
      m._summonCooldown = 3;
      const _bDirs = shuffle([[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]);
      const _nearMons = dg.monsters.filter(mn => Math.abs(mn.x - m.x) <= 3 && Math.abs(mn.y - m.y) <= 3 && mn !== m);
      if (_nearMons.length < 8) {
        let _summoned = 0;
        for (const [_sdx, _sdy] of _bDirs) {
          if (_summoned >= 2) break;
          const _sx = m.x + _sdx, _sy = m.y + _sdy;
          if (dg.map[_sy]?.[_sx] !== T.FLOOR) continue;
          if (dg.monsters.some(mn => monsterOccupiesCell(mn, _sx, _sy))) continue;
          if (pl.x === _sx && pl.y === _sy) continue;
          const _depth = Math.max(0, pl.depth ?? (m.bossTier || 6) * 4);
          dg.monsters.push(makeMonster(_depth, _sx, _sy, { aware: true, lastPx: m.x, lastPy: m.y, dungeonType: dg.dungeonType ?? null, excludeLarge: true }));
          _summoned++;
        }
        if (_summoned > 0) { ml.push(`${m.name}が骨の手下を呼び寄せた！`); return; } /* 召喚行動消費 */
        else m._summonCooldown = 1;
      }
    }
  }
  /* 炎帝竜：毎ターン25%でプレイヤーに油まみれ付与（視界内時）（付与したターンは攻撃しない） */
  if (m.baseKind === "boss_flamedragon" && !m.sealed && !_moveOnly) {
    const _fdVisible = (dg.visible?.[m.y]?.[m.x] ?? false) && hasLOS(dg.map, m.x, m.y, pl.x, pl.y);
    if (_fdVisible && Math.random() < MONSTER_SPECIAL_RATE.status) {
      if (_plOnBlessedSanc) {
        ml.push(`祝福された聖域の加護が${m.name}の炎の息を防いだ！`);
        return;
      }
      if (!consumeBarrier(pl, ml) && !isStatusImmune(pl, ml)) {
        const _oilT = statusTurns("oily", { kind: "player" });
        pl.oilyTurns = (pl.oilyTurns || 0) + _oilT;
        ml.push(`${m.name}が炎の息を吐き散らした！油まみれになった！(${_oilT}ターン)`);
      }
      return; /* ブレス行動消費 */
    }
  }
  /* 虚無の僧侶：毎ターン12HP回復（行動消費なし）+ 5ターンごとにランダム状態異常付与（付与したターンは攻撃しない） */
  if (m.baseKind === "boss_voidmonk" && !m.sealed && _bossTickDue()) {
    const _vh = Math.min(12, m.maxHp - m.hp);
    if (_vh > 0) { m.hp += _vh; ml.push(`${m.name}は虚無の力で回復した！(+${_vh}HP)`); }
    m._statusCooldown = (m._statusCooldown || 0) - 1;
  }
  if (m.baseKind === "boss_voidmonk" && !m.sealed && !_moveOnly) {
    if ((m._statusCooldown || 0) <= 0 && _monsterCanSeePlayer() && !_plInvis && !_plPotHidden) {
      m._statusCooldown = 5;
      if (_plOnBlessedSanc) {
        ml.push(`祝福された聖域の加護が${m.name}の呪いを防いだ！`);
        return;
      }
      if (consumeBarrier(pl, ml) || isStatusImmune(pl, ml)) return;
      const _r = Math.random();
      if (_r < 0.33) {
        if (!blockPlayerStatus(pl, ml, { proofAbility: "slow_proof", proofMsg: "しかし防具が鈍足を防いだ！(耐鈍足)" })) {
          weakenOrClearParalysis(pl, ml);
          const _st = statusTurns("slow", { kind: "player" });
          pl.slowTurns = (pl.slowTurns || 0) + _st;
          ml.push(`${m.name}の呪いで足が重くなった！(${_st}ターン)`);
        }
      } else if (_r < 0.66) {
        if (blockPlayerStatus(pl, ml, { proofAbility: "confuse_proof", proofMsg: "しかし防具が混乱を防いだ！(耐混乱)" })) {
          // 防具または状態防止で防いだ。
        } else {
          weakenOrClearParalysis(pl, ml);
          if ((pl.yogurtImmuneTurns || 0) > 0) {
            ml.push(`${m.name}の幻術！しかし乳酸菌が混乱を防いだ！`);
          } else {
            const _ct = statusTurns("confuse", { kind: "player" });
            if (applyPlayerConfusion(pl, _ct, ml)) ml.push(`${m.name}の幻術で混乱した！(${_ct}ターン)`);
          }
        }
      } else if (!blockPlayerStatus(pl, ml, { proofAbility: "seal_proof", proofMsg: "しかし防具が魔法封印を防いだ！(耐封印)" })) {
        weakenOrClearParalysis(pl, ml);
        const _st = statusTurns("seal", { kind: "player" });
        pl.sealedTurns = (pl.sealedTurns || 0) + _st;
        ml.push(`${m.name}の空間歪曲で魔法が封印された！(${_st}ターン)`);
      }
      return; /* 状態異常付与行動消費 */
    }
  }
  /* 煉獄公：周囲4マスを油まみれタイルに（行動消費なし） + HP50%以下で激昂（speed+1、行動消費なし） */
  if (m.baseKind === "boss_infernoking" && !m.sealed && _bossTickDue()) {
    dg.oilyTiles = dg.oilyTiles || [];
    for (const [_dx, _dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const _tx = m.x + _dx, _ty = m.y + _dy;
      if (dg.map[_ty]?.[_tx] === T.FLOOR &&
          !dg.statues?.some(s => s.x === _tx && s.y === _ty) &&
          !dg.oilyTiles.some(t => t.x === _tx && t.y === _ty))
        dg.oilyTiles.push({ x: _tx, y: _ty });
      const _ikTrap = dg.traps?.find(t => t.x === _tx && t.y === _ty && !t.permanent);
      if (_ikTrap) removeTrap(dg, _ikTrap, ml, { message: `油で${_ikTrap.name}が消えた！`, p: pl });
    }
    if (!m._enraged && !m._enragedDispelled && m.hp <= m.maxHp * 0.5) {
      m._enraged = true;
      if (m._preEnrageMaxAttacks === undefined) m._preEnrageMaxAttacks = m.maxAttacks ?? 1;
      m.speed = 3;        /* speed=2 → 3：3アクション/ターンで手がつけられない */
      m.maxAttacks = 3;   /* 攻撃回数上限も解放 */
      ml.push(`${m.name}が激昂した！速度が跳ね上がった！`);
    }
  }
  /* 深淵神：毎ターン20HP回復（行動消費なし）+ 4ターンごとに周囲に2体召喚（召喚したターンは攻撃しない） */
  if (m.baseKind === "boss_abyssgod" && !m.sealed && _bossTickDue()) {
    const _ah = Math.min(20, m.maxHp - m.hp);
    if (_ah > 0) { m.hp += _ah; ml.push(`${m.name}は深淵の力で回復した！(+${_ah}HP)`); }
    m._summonCooldown = (m._summonCooldown || 0) - 1;
  }
  if (m.baseKind === "boss_abyssgod" && !m.sealed && !_moveOnly) {
    if ((m._summonCooldown || 0) <= 0) {
      m._summonCooldown = 4;
      const _agDirs = shuffle([[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]);
      let _summoned = 0;
      for (const [_sdx, _sdy] of _agDirs) {
        if (_summoned >= 2) break;
        const _sx = m.x + _sdx, _sy = m.y + _sdy;
        if (dg.map[_sy]?.[_sx] !== T.FLOOR) continue;
        if (dg.monsters.some(mn => monsterOccupiesCell(mn, _sx, _sy))) continue;
        if (pl.x === _sx && pl.y === _sy) continue;
        const _depth = Math.max(0, pl.depth ?? (m.bossTier || 10) * 5);
        dg.monsters.push(makeMonster(_depth, _sx, _sy, { aware: true, lastPx: m.x, lastPy: m.y, dungeonType: dg.dungeonType ?? null, excludeLarge: true }));
        _summoned++;
      }
      if (_summoned > 0) { ml.push(`${m.name}が深淵から手下を招いた！`); return; } /* 召喚行動消費 */
      else m._summonCooldown = 1;
    }
  }

  /* クラーケン：逃走AI＋墨吐き（二フェーズシステム対応） ※HP回復はGame.jsx側で実施 */
  /* 暗闇・混乱・幻惑の間は専用行動をせず、後段の汎用状態異常処理に任せる */
  const _krakenStatusBlocked = (m.darknessTurns || 0) > 0 || (m.confusedTurns || 0) > 0 || (m.fleeingTurns || 0) > 0;
  if (m.sealed || _krakenStatusBlocked) {
    delete m._krakInkReady;
    delete m._krakenBioWaterGunReady;
    delete m._krakenBioTornadoReady;
  }
  if (!m.sealed && !_krakenStatusBlocked && (m.baseKind === "im_boss_kraken" || m.baseKind === "boss_krakenbio")) {
    const _krakenBio = m.baseKind === "boss_krakenbio";
    if (_moveOnly) {
      if (!m._krakFleeing && (_krakenBio ? m.hp <= m.maxHp * 0.5 : m.hp < m.maxHp * 0.5)) {
        m._krakFleeing = true;
        ml.push(`${m.name}はHPが半分以下になり、水の奥へ逃げ出した！`);
      } else if (m._krakFleeing && m.hp >= m.maxHp * 0.8) {
        m._krakFleeing = false;
        ml.push(`${m.name}は体力を回復し、再び向かってきた！`);
      }
    }
    /* 逃走移動：moveOnlyフェーズで最近傍の水タイルにBFS移動 */
    if (m._krakFleeing && _moveOnly) {
      /* 最もスコアの高い水タイル（最深部）を目標に */
      let _target = null, _bestWaterScore = -1;
      for (let _wy = 0; _wy < MH; _wy++) {
        for (let _wx = 0; _wx < MW; _wx++) {
          if (dg.map[_wy]?.[_wx] !== T.WATER || !_canMoveTo(_wx, _wy)) continue;
          let _ws = 0;
          for (const [_dx2, _dy2] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]])
            if (dg.map[_wy + _dy2]?.[_wx + _dx2] === T.WATER) _ws++;
          if (_ws > _bestWaterScore) { _bestWaterScore = _ws; _target = { x: _wx, y: _wy }; }
        }
      }
      if (_target) {
        const _krakenWaterStep = (x, y) => _canMoveTo(x, y);
        const _next = bfsNext(dg.map, dg.monsters, m.x, m.y, _target.x, _target.y, m, 40, dg.pentacles, true, _krakenWaterStep, false, dg.rooms, dg);
        if (_next && !(_next.x === pl.x && _next.y === pl.y) && _canMoveTo(_next.x, _next.y)) {
          m.dir = { x: _next.x - m.x, y: _next.y - m.y };
          m.x = _next.x; m.y = _next.y; m._movedThisTurn = true;
        }
      }
      return;
    }
    /* 逃走中はattackOnlyで何もしない（水中で同室・直線攻撃の範囲外なら竜巻のみ撃つ） */
    if (m._krakFleeing) {
      if (_krakenBio && !_moveOnly && !isAttackSealed(m) && !m.blind && !_plOnBlessedSanc &&
          m.turnAttacks < monEffectiveMaxAttacks(m) && dg.map[m.y]?.[m.x] === T.WATER) {
        const _kfAdx = pl.x - m.x, _kfAdy = pl.y - m.y;
        const _kfDist = Math.max(Math.abs(_kfAdx), Math.abs(_kfAdy));
        const _kfInLine = _kfAdx === 0 || _kfAdy === 0 || Math.abs(_kfAdx) === Math.abs(_kfAdy);
        const _kfLOS = hasLOS(dg.map, m.x, m.y, pl.x, pl.y);
        const _kfInkRange = _kfDist >= 2 && _kfDist <= 19 && _kfInLine && _kfLOS;
        const _kfGunRange = _kfInLine && _kfDist >= 1 && _kfDist <= 8;
        const _kfRoom = findRoom(dg.rooms, m.x, m.y);
        const _kfSameRoom = !!_kfRoom && findRoom(dg.rooms, pl.x, pl.y) === _kfRoom;
        if (_kfSameRoom && !_kfInkRange && !_kfGunRange && Math.random() < 0.5) {
          m.turnAttacks++;
          launchMonsterHomingProjectile(m, dg, pl, ml, { name: "竜巻" });
        }
      }
      return;
    }
    if (_krakenBio && _moveOnly && (m._krakInkReady || m._krakenBioWaterGunReady || m._krakenBioTornadoReady)) return;
    /* 墨吐き：moveOnlyで25%予約→attackOnlyで実行 */
    if (_moveOnly) {
      const _kiAdx = pl.x - m.x, _kiAdy = pl.y - m.y;
      const _kiDist = Math.max(Math.abs(_kiAdx), Math.abs(_kiAdy));
      const _kiInLine = _kiAdx === 0 || _kiAdy === 0 || Math.abs(_kiAdx) === Math.abs(_kiAdy);
      const _kiLOS = hasLOS(dg.map, m.x, m.y, pl.x, pl.y);
      if (_kiDist >= 2 && _kiInLine && _kiLOS && _monsterCanSeePlayer() && !_plInvis && !_plPotHidden && !isAttackSealed(m) && !m.blind &&
          m.turnAttacks < Math.max(monEffectiveMaxAttacks(m), m.sealed ? 1 : 2) && Math.random() < MONSTER_SPECIAL_RATE.status) {
        if (_plOnBlessedSanc) return;
        m._krakInkReady = true;
        return; /* 移動しない→attackOnlyで墨発動 */
      }
      if (_krakenBio && !m.sealed && !_plOnBlessedSanc && !isAttackSealed(m) && !m.blind && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        const _bioWaterGunRange = _kiInLine && _kiDist >= 1 && _kiDist <= 8;
        if (_bioWaterGunRange && Math.random() < 0.25) {
          m._krakenBioWaterGunReady = true;
          return;
        }
        const _bioWaterTile = dg.map[m.y]?.[m.x] === T.WATER;
        const _krakenRoom = findRoom(dg.rooms, m.x, m.y);
        const _sameKrakenRoom = !!_krakenRoom && findRoom(dg.rooms, pl.x, pl.y) === _krakenRoom;
        const _inkInRange = _kiDist >= 2 && _kiDist <= 19 && _kiInLine && _kiLOS;
        if (_bioWaterTile && _sameKrakenRoom && !_inkInRange && !_bioWaterGunRange && Math.random() < 0.5) {
          m._krakenBioTornadoReady = true;
          return;
        }
      }
      /* 予約なし：通常BFS移動に委ねる */
    } else if (m._krakInkReady) {
      /* attackOnlyフェーズ：予約済み墨吐きを実行 */
      delete m._krakInkReady;
      if (!_monsterCanSeePlayer() || _plInvis || _plPotHidden || isAttackSealed(m) || m.blind) return;
      if (_krakenBio && m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
      if (_plOnBlessedSanc) {
        m.turnAttacks++;
        ml.push(`祝福された聖域の加護が${m.name}の墨を防いだ！`);
        return;
      }
      const _kidx = Math.sign(pl.x - m.x), _kidy = Math.sign(pl.y - m.y);
      for (let _ki2 = 1; _ki2 < 20; _ki2++) {
        const _ktx = m.x + _kidx * _ki2, _kty = m.y + _kidy * _ki2;
        if (_ktx < 0 || _ktx >= MW || _kty < 0 || _kty >= MH) break;
        if (dg.map[_kty]?.[_ktx] === T.WALL || dg.map[_kty]?.[_ktx] === T.BWALL) break;
        if (statueAt(dg, _ktx, _kty)) {
          ml.push(`${m.name}の墨が石像に命中！`);
          hitStatueWithAction(dg, _ktx, _kty, pl, ml, null, pl?.depth, {
            breaks: true,
            itemDeps: getFixtureItemDeps(),
          });
          break;
        }
        if (_ktx === pl.x && _kty === pl.y) {
          if (consumeBarrier(pl, ml)) {
            return;
          }
          const _kiDmg = monScaleOutgoingDamage(m, Math.max(1, Math.floor(m.atk * 0.6) - Math.floor(calcPlayerDef(pl) / 3)));
          pl.hp -= _kiDmg;
          pl.deathCause = `${m.name}の墨で`;
          weakenOrClearParalysis(pl, ml);
          ml.push(`${m.name}が墨を吐いた！${playerHpEffectLabel(pl, _kiDmg)}！`);
          if (!blockPlayerStatus(pl, ml, {
            proofAbility: "darkness_proof",
            proofMsg: "しかし防具が暗闇を防いだ！(耐暗闇)",
          })) {
            const _darkT = statusTurns("darkness", { kind: "player" });
            pl.darknessTurns = (pl.darknessTurns || 0) + _darkT;
            ml.push(`暗闇状態になった！(${_darkT}ターン)`);
          }
          _onHit?.(_kiDmg, m);
          break;
        }
        if (dg.monsters.find(mn => monsterOccupiesCell(mn, _ktx, _kty) && mn !== m)) break;
      }
      m.turnAttacks++;
      return;
    }
    if (_krakenBio && !_moveOnly && m._krakenBioWaterGunReady) {
      delete m._krakenBioWaterGunReady;
      if (m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
      if (!_plOnBlessedSanc && !m.sealed && !isAttackSealed(m) && !m.blind) {
        m.turnAttacks++;
        monsterShootWaterGun(m, dg, pl, ml, _luFn);
      }
      return;
    }
    if (_krakenBio && !_moveOnly && m._krakenBioTornadoReady) {
      delete m._krakenBioTornadoReady;
      if (m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
      if (!m.sealed && !isAttackSealed(m) && !m.blind) {
        m.turnAttacks++;
        launchMonsterHomingProjectile(m, dg, pl, ml, { name: "竜巻" });
      }
      return;
    }
  }

  /* ===== 混乱状態：ランダム方向に移動・攻撃 ===== */
  /* 鈍足（ボスのみターン経過で元の速度に戻る） */
  if (m.isBoss && (m.bossSlowTurns || 0) > 0 && !_attackOnly) {
    m.bossSlowTurns = Math.max(0, m.bossSlowTurns - 1);
    if (m.bossSlowTurns <= 0 && m._preSlowSpeed !== undefined) {
      m.speed = m._preSlowSpeed;
      delete m._preSlowSpeed;
      ml.push(`${m.name}の鈍足が解けた！`);
      m.turnAccum = 0; m._movedThisTurn = true; return;
    }
  }
  /* 毒矢攻撃力半減（ボス：10ターンで回復） */
  if (m.isBoss && m.bossPoisonHalfAtk && !_attackOnly) {
    m.bossPoisonHalfAtkTurns = Math.max(0, (m.bossPoisonHalfAtkTurns || 0) - 1);
    if (m.bossPoisonHalfAtkTurns <= 0) {
      m.atk = m.bossPoisonOrigAtk ?? m.atk;
      m.bossPoisonHalfAtk = false;
      delete m.bossPoisonOrigAtk;
      ml.push(`${m.name}の攻撃力が戻った！`);
    }
  }
  if (m.isBoss && (m.poisonArrowDamageTurns || 0) > 0 && !_attackOnly) {
    m.poisonArrowDamageTurns = Math.max(0, m.poisonArrowDamageTurns - 1);
    if (m.poisonArrowDamageTurns <= 0) {
      delete m.poisonArrowDamageHalves;
      delete m.poisonArrowDamageTurns;
      ml.push(`${m.name}の毒矢による与ダメージ低下が解けた！`);
    }
  }
  /* 一時的なATK/DEF半減：祝福強化解除の巻物、ボスへの軟化の杖 */
  if ((m.debuffAtkHalfTurns || 0) > 0 && !_attackOnly) {
    m.debuffAtkHalfTurns = Math.max(0, m.debuffAtkHalfTurns - 1);
    if (m.debuffAtkHalfTurns <= 0) {
      if (m._debuffOrigAtk !== undefined) { m.atk = m._debuffOrigAtk; delete m._debuffOrigAtk; }
      ml.push(`${m.name}の攻撃力デバフが解けた！`);
    }
  }
  if ((m.debuffDefHalfTurns || 0) > 0 && !_attackOnly) {
    m.debuffDefHalfTurns = Math.max(0, m.debuffDefHalfTurns - 1);
    if (m.debuffDefHalfTurns <= 0) {
      if (m._debuffOrigDef !== undefined) { m.def = m._debuffOrigDef; delete m._debuffOrigDef; }
      ml.push(`${m.name}の防御力半減が解けた！`);
    }
  }
  /* 移動封じ（氷の杖・影ぬいなど）：移動はできないが攻撃・特技は可能 */
  if ((m.immobileTurns||0) > 0) {
    if (!_attackOnly) m.immobileTurns = Math.max(0, m.immobileTurns - 1);
    if (m.immobileTurns <= 0) { ml.push(`${m.name}の移動封じが解けた！`); m.turnAccum = 0; m._movedThisTurn = true; return; }
    if (_isFlockVariant) {
      if (flockHasNoManaTurn(m, dg, ml, _attackOnly)) return;
      _flockMovementLocked = true;
      if (_attackOnly && !m._flockPendingSpell) _attackOnly = false;
    } else {
      _movementLocked = true;
    }
  }
  /* ===== 混乱・酩酊・酔い：ランダム方向に移動・攻撃 ===== */
  const _isConfused = (m.confusedTurns || 0) > 0;
  const _alcoholDirectionRandomized = !_isConfused && isAlcoholDirectionRandomized(m);
  if (_isConfused || _alcoholDirectionRandomized) {
    const _disorientedLabel = _isConfused ? "混乱した" : (m.drunkenTurns || 0) > 0 ? "酩酊した" : "酔った";
    if (_isConfused && !_attackOnly) m.confusedTurns = Math.max(0, m.confusedTurns - 1);
    if (_isFlockVariant && flockHasNoManaTurn(m, dg, ml, _attackOnly)) return;
    if (isStationaryGrabber(m)) { if (_isConfused && m.confusedTurns <= 0) ml.push(`${m.name}の混乱が解けた！`); return; }
    if (isStationaryMonster(m)) { if (_isConfused && m.confusedTurns <= 0) ml.push(`${m.name}の混乱が解けた！`); return; }
    const _cdirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    const _rd = pick(_cdirs);
    const _cnx = m.x + _rd[0], _cny = m.y + _rd[1];
    if (inBounds(_cnx, _cny)) {
      const _cCells = monsterBodyCells(m, _cnx, _cny);
      const _cHitsPlayer = !_plPotHidden && _cCells.some(c => c.x === pl.x && c.y === pl.y) &&
        (monsterBodySize(m) <= 1 || monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1));
      if (_cHitsPlayer) {
        if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) { m.turnAttacks++; monsterAttackPlayer(m, dg, pl, ml, d => `${_disorientedLabel}${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn }); }
      } else {
        const _other = dg.monsters.find(o => o !== m && !o.disguisedAsItem &&
          _cCells.some(c => monsterOccupiesCell(o, c.x, c.y)));
        if (_other) {
          if (!_moveOnly && !isAttackSealed(m) && m.turnAttacks < monEffectiveMaxAttacks(m)) {
            m.turnAttacks++;
            const rawDmg = monScaleOutgoingDamage(m, Math.max(1, calcAtkDefDmg(m.atk, _other.def || 0, { defWeight: 1, variance: false }) + rng(-1, 1)));
            const res = applyDamageToMonster(_other, rawDmg, {
              isPhysical: true,
              skipBarrier: true,
              attacker: m,
              dungeon: dg,
              player: pl,
              messages: ml,
              killIfDead: true,
              luFn: _luFn || null,
            });
            ml.push(`${_disorientedLabel}${m.name}が${_other.name}を攻撃！${res.damage}ダメージ！`);
          }
        } else if (!_attackOnly && !_movementLocked && _canMoveTo(_cnx, _cny) && isWalkable(dg.map, _cnx, _cny, dg)) {
          m.x = _cnx; m.y = _cny;
        }
      }
    }
    if (_isConfused && m.confusedTurns <= 0) { ml.push(`${m.name}の混乱が解けた！`); m.turnAccum = 0; m._movedThisTurn = true; }
    return;
  }

  /* ===== 暗闇状態：まっすぐ進み途中の者を攻撃 ===== */
  if ((m.darknessTurns || 0) > 0) {
    const _isPerm = m.darknessTurns >= 9999;
    if (!_isPerm && !_attackOnly) m.darknessTurns = Math.max(0, m.darknessTurns - 1);
    if (_isFlockVariant && flockHasNoManaTurn(m, dg, ml, _attackOnly)) return;
    if (isStationaryGrabber(m)) { if (!_isPerm && m.darknessTurns <= 0) ml.push(`${m.name}の暗闇が晴れた！`); return; }
    if (isStationaryMonster(m)) { if (!_isPerm && m.darknessTurns <= 0) ml.push(`${m.name}の暗闇が晴れた！`); return; }
    if (!m.darkDir) {
      const _ddirs = [[-1,0],[1,0],[0,-1],[0,1]];
      m.darkDir = pick(_ddirs);
    }
    const _dnx = m.x + m.darkDir[0], _dny = m.y + m.darkDir[1];
    const _dCells = monsterBodyCells(m, _dnx, _dny);
    const _dCanStepTile = m.waterOnly
      ? (inBounds(_dnx, _dny) && (dg.map[_dny][_dnx] === T.WATER || dg.springs?.some(s => s.x === _dnx && s.y === _dny)))
      : canEnter(dg.map, _dnx, _dny, _effFloat, dg, monEffectiveWaterWalker(m));
    const _dHitsPlayer = _dCanStepTile && !_plPotHidden && _dCells.some(c => c.x === pl.x && c.y === pl.y) &&
      (monsterBodySize(m) <= 1 || monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1));
    const _dother = (!_dHitsPlayer && _dCanStepTile)
      ? dg.monsters.find(o => o !== m && !o.disguisedAsItem && _dCells.some(c => monsterOccupiesCell(o, c.x, c.y)))
      : null;
    if (_dHitsPlayer) {
      if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) { m.turnAttacks++; monsterAttackPlayer(m, dg, pl, ml, d => `暗闇の${m.name}が突進して攻撃！${d}ダメージ！`, { skipVuln: true, skipThorn: true, onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn }); }
    } else if (_dother) {
      if (!_moveOnly && !isAttackSealed(m) && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        const rawDmg = monScaleOutgoingDamage(m, Math.max(1, calcAtkDefDmg(m.atk, _dother.def || 0, { defWeight: 1, variance: false }) + rng(-1, 1)));
        const res = applyDamageToMonster(_dother, rawDmg, {
          isPhysical: true,
          skipBarrier: true,
          attacker: m,
          dungeon: dg,
          player: pl,
          messages: ml,
          killIfDead: true,
          luFn: _luFn || null,
        });
        ml.push(`暗闇の${m.name}が${_dother.name}に突進！${res.damage}ダメージ！`);
      }
    } else if (_canMoveTo(_dnx, _dny)) {
      if (!_attackOnly && !_movementLocked) {
        m.x = _dnx; m.y = _dny;
      }
    } else {
      m.darkDir = null; // 壁に当たったら方向リセット
    }
    if (!_isPerm && m.darknessTurns <= 0) { ml.push(`${m.name}の暗闇が晴れた！`); m.turnAccum = 0; m._movedThisTurn = true; }
    return;
  }

  /* ===== 幻惑状態：プレイヤーから逃げ回る ===== */
  if ((m.fleeingTurns || 0) > 0) {
    const _isPerm = m.fleeingTurns >= 9999;
    if (!_isPerm && !_attackOnly) m.fleeingTurns = Math.max(0, m.fleeingTurns - 1);
    if (_isFlockVariant && flockHasNoManaTurn(m, dg, ml, _attackOnly)) return;
    if (isStationaryGrabber(m)) { if (!_isPerm && m.fleeingTurns <= 0) ml.push(`${m.name}の幻惑が解けた！`); return; }
    if (isStationaryMonster(m)) { if (!_isPerm && m.fleeingTurns <= 0) ml.push(`${m.name}の幻惑が解けた！`); return; }
    if (!_attackOnly && !_movementLocked) {
      const _fleeStep = fleeFromPlayerStep(m, dg, pl, _effFloat, monEffectiveWaterWalker(m));
      if (_fleeStep && _canMoveTo(_fleeStep.x, _fleeStep.y)) {
        m.dir = { x: _fleeStep.x - m.x, y: _fleeStep.y - m.y };
        m.x = _fleeStep.x; m.y = _fleeStep.y;
      }
    }
    if (!_isPerm && m.fleeingTurns <= 0) { ml.push(`${m.name}の幻惑が解けた！`); m.turnAccum = 0; m._movedThisTurn = true; }
    return;
  }

  const _strifeTargetBeforeAI = strifeRingTarget(m, dg, pl);
  if (_strifeTargetBeforeAI) {
    const _strifePlayerRoom = findRoom(dg.rooms, pl.x, pl.y);
    const _strifeMonsterRoom = findRoom(dg.rooms, m.x, m.y);
    const _strifeSameRoom = !!_strifePlayerRoom && !!_strifeMonsterRoom &&
      _strifePlayerRoom.x === _strifeMonsterRoom.x && _strifePlayerRoom.y === _strifeMonsterRoom.y;
    const _strifeHidden = _plPotHidden || (pl.invisibleTurns || 0) > 0;
    const _strifeGiant = monsterBodySize(m) > 1;
    const _strifeSightline = !_strifeGiant || monsterBodyHasLineOfSight(m, dg, pl.x, pl.y);
    const _strifeInFov = monsterBodyCells(m).some((cell) => dg.visible?.[cell.y]?.[cell.x]);
    const _strifeCanSee = !_strifeHidden && (_strifeSameRoom ||
      (_strifeSightline && (monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1) || _strifeInFov)));
    const _strifePlayerRoomSeal = inMagicSealRoom(pl.x, pl.y, dg);
    const _strifePlayerSanc = !_strifePlayerRoomSeal && dg.pentacles?.some((pentacle) =>
      pentacle.kind === "sanctuary" && pentacle.x === pl.x && pentacle.y === pl.y
    );
    const _strifePlayerBlessedSanc = _strifePlayerSanc && dg.pentacles?.some((pentacle) =>
      pentacle.kind === "sanctuary" && pentacle.blessed && pentacle.x === pl.x && pentacle.y === pl.y
    );
    const _strifeCanAttackPlayer = strifeRingPlayerThreat(m, dg, pl, opts, {
      canSee: _strifeCanSee,
      sameRoom: _strifeSameRoom,
      plOnSanc: _strifePlayerSanc,
      plOnBlessedSanc: _strifePlayerBlessedSanc,
    });
    if (!_strifeCanAttackPlayer) {
      m.aware = true;
      m.lastPx = _strifeTargetBeforeAI.x;
      m.lastPy = _strifeTargetBeforeAI.y;
      if (_moveOnly) return;
      performStrifeRingAttack(m, _strifeTargetBeforeAI, dg, pl, ml, opts);
      return;
    }
  }

  if (_isFlockVariant) {
    ensureFlockMp(m);
    const dx = pl.x - m.x, dy = pl.y - m.y;
    const distance = flockDistance(m.x, m.y, pl.x, pl.y);
    const inLine = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
    const room = findRoom(dg.rooms, m.x, m.y);
    const plRoom = findRoom(dg.rooms, pl.x, pl.y);
    const sameRoom = !!room && !!plRoom && room.x === plRoom.x && room.y === plRoom.y;
    const playerHidden = _plPotHidden || (pl.invisibleTurns || 0) > 0;
    const canSeePlayer = !playerHidden && hasLOS(dg.map, m.x, m.y, pl.x, pl.y) &&
      (sameRoom || !!dg.visible?.[m.y]?.[m.x]);
    if (canSeePlayer) {
      m.aware = true;
      m.lastPx = pl.x;
      m.lastPy = pl.y;
      m.patrolTarget = null;
    } else if (_plPotHidden) {
      m.aware = false;
    }
    const canUseMagic = !!opts.monsterWandFn && !m.sealed && !isAttackSealed(m) &&
      !inMagicSealRoom(m.x, m.y, dg) && !_plOnBlessedSanc;
    const availableAttacks = (_isFlockRevenge || _isFlockStalker ? FLOCK_REVENGE_ATTACK_EFFECTS : FLOCK_MAGIC_EFFECTS)
      .filter(effect => m.mp >= (FLOCK_MAGIC_MP_COSTS[effect] ?? 10));
    const canCast = canSeePlayer && canUseMagic && inLine && distance >= (_isFlockRevenge || _isFlockStalker ? 2 : 3) && distance <= 10 &&
      availableAttacks.length > 0;
    const reserveOrCastSpell = (spell, cornered = false) => {
      if (_moveOnly) {
        m._flockPendingSpell = spell;
        m._flockPendingCorneredSpell = cornered;
        m._rangedAttackThisTurn = true;
      } else {
        m.turnAttacks++;
        if (spell === "summon_monster") summonFlockMonster(m, dg, pl, ml);
        else castFlockSpell(m, opts, Math.sign(dx), Math.sign(dy), spell, ml);
      }
    };

    if (_attackOnly) {
      const escaped = !!m._flockEscapedThisTurn;
      const pendingSpell = m._flockPendingSpell;
      const pendingCorneredSpell = !!m._flockPendingCorneredSpell;
      delete m._flockEscapedThisTurn;
      delete m._flockPendingSpell;
      delete m._flockPendingCorneredSpell;
      delete m._rangedAttackThisTurn;
      if (escaped && pendingSpell !== "self_destruct_magic") return;
      if (pendingSpell === "summon_monster") {
        if (canSeePlayer && canUseMagic && m.mp >= FLOCK_MAGIC_MP_COSTS.summon_monster &&
            m.turnAttacks < monEffectiveMaxAttacks(m)) {
          m.turnAttacks++;
          summonFlockMonster(m, dg, pl, ml);
        }
        return;
      }
      const canUseCorneredSpell = pendingCorneredSpell && canSeePlayer && canUseMagic && inLine && distance >= 1 && distance <= 3;
      if (pendingSpell && m.turnAttacks < monEffectiveMaxAttacks(m) && (canCast || canUseCorneredSpell ||
          pendingSpell === "clone_magic" || pendingSpell === "lightning_magic" || pendingSpell === "reflect_magic" ||
          pendingSpell === "guard_magic" || pendingSpell === "flame_mantle" || pendingSpell === "self_destruct_magic")) {
        m.turnAttacks++;
        castFlockSpell(m, opts, Math.sign(dx), Math.sign(dy), pendingSpell, ml);
        return;
      }
      if (!_flockMovementLocked && !_isFlockRevenge && distance <= 1 && canSeePlayer && canUseMagic) {
        if (teleportFlockAway(m, dg, pl, ml)) m._flockEscapedThisTurn = true;
      }
      return;
    }

    delete m._flockPendingSpell;
    delete m._flockPendingCorneredSpell;
    delete m._flockEscapedThisTurn;
    if (m.mp <= 0) {
      flockHasNoManaTurn(m, dg, ml, false);
      return;
    }

    if (_isFlockRevenge && m.hp < m.maxHp / 2 && !m._flockCloneSummoned && canUseMagic &&
        m.mp >= FLOCK_MAGIC_MP_COSTS.clone_magic && hasFreeFlockCloneCell(m, dg, pl)) {
      reserveOrCastSpell("clone_magic");
      if (!_moveOnly) m._flockCloneSummoned = true;
      return;
    }

    /* ── 執念のフロック：床の禁書拾得 ── */
    const _floorGoalItem = dg.items?.find(i => i.name === "深淵の禁書" || i.type === "goal");
    if (_isFlockStalker && !m.sealed && !m._hasStolenBook && _floorGoalItem) {
      const _fgDist = Math.max(Math.abs(m.x - _floorGoalItem.x), Math.abs(m.y - _floorGoalItem.y));
      if (_fgDist <= 1) {
        if (_moveOnly) return;
        removeFloorItem(dg, _floorGoalItem);
        m.stolenGoalItem = _floorGoalItem;
        m._hasStolenBook = true;
        ml.push(`${m.name}は床の【${_floorGoalItem.name}】を素早く拾い上げた！`);
        ml.push(`${m.name}「${pick(FLOCK_STALKER_PICKUP_FLOOR_LINES)}」`);
        teleportFlockAway(m, dg, pl, ml);
        return;
      }
      const _ffFloat = monEffectiveFloat(m) && (monEffectiveMagicImmune(m) || !hasGravityPentacle(dg, m.x, m.y));
      const _nextToGoal = bfsNext(dg.map, dg.monsters || [], m.x, m.y, _floorGoalItem.x, _floorGoalItem.y, m,
        60, dg.pentacles, _ffFloat, (x, y) => canEnter(dg.map, x, y, _ffFloat, dg, monEffectiveWaterWalker(m)),
        false, dg.rooms, dg);
      if (_nextToGoal && canEnter(dg.map, _nextToGoal.x, _nextToGoal.y, _ffFloat, dg, monEffectiveWaterWalker(m)) &&
          !dg.monsters?.some(o => o !== m && monsterOccupiesCell(o, _nextToGoal.x, _nextToGoal.y))) {
        m.dir = { x: _nextToGoal.x - m.x, y: _nextToGoal.y - m.y };
        m.x = _nextToGoal.x;
        m.y = _nextToGoal.y;
        m._movedThisTurn = true;
        if (Math.max(Math.abs(m.x - _floorGoalItem.x), Math.abs(m.y - _floorGoalItem.y)) <= 1 && !_moveOnly) {
          removeFloorItem(dg, _floorGoalItem);
          m.stolenGoalItem = _floorGoalItem;
          m._hasStolenBook = true;
          ml.push(`${m.name}は床の【${_floorGoalItem.name}】を素早く拾い上げた！`);
          ml.push(`${m.name}「${pick(FLOCK_STALKER_PICKUP_FLOOR_LINES)}」`);
          teleportFlockAway(m, dg, pl, ml);
        }
      }
      return;
    }

    /* ── 執念のフロック：隣接時に深淵の禁書を盗む（護盗で防げる） ── */
    if (_isFlockStalker && !m.sealed && !m._hasStolenBook && distance <= 1) {
      if (_moveOnly) return;
      if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        const _hasAntiSteal = rollAntiSteal(pl);
        if (_hasAntiSteal) {
          ml.push(`護盗の鎧が${m.name}の盗みを防いだ！`);
          ml.push(`${m.name}「${pick(FLOCK_STALKER_ANTI_STEAL_LINES)}」`);
          return;
        }
        const _goalIdx = pl.inventory?.findIndex(i => i.name === "深淵の禁書" || i.type === "goal");
        if (_goalIdx >= 0) {
          const _stolen = pl.inventory[_goalIdx];
          detachPlayerEquipment(pl, _stolen);
          pl.inventory.splice(_goalIdx, 1);
          m.stolenGoalItem = _stolen;
          m._hasStolenBook = true;
          ml.push(`${m.name}が素早い手つきで【${_stolen.name}】を奪い去った！`);
          ml.push(`${m.name}「${pick(FLOCK_STALKER_STEAL_SUCCESS_LINES)}」`);
          teleportFlockAway(m, dg, pl, ml);
          return;
        }
      }
      return;
    }

    if (distance <= 1 && canSeePlayer && canUseMagic) {
      if (_isFlockRevenge && m.mp >= FLOCK_MAGIC_MP_COSTS.self_destruct_magic && Math.random() < 0.10) {
        reserveOrCastSpell("self_destruct_magic");
        m._flockEscapedThisTurn = true;
        return;
      }
      if (!_flockMovementLocked && teleportFlockAway(m, dg, pl, ml)) {
        m._flockEscapedThisTurn = true;
        return;
      }
    }

    /* ── 逆襲のフロック／盗み済み執念のフロック：距離3・一直線を維持しつつ、一定確率で使える魔法（雷・召喚・バフ・直線6種）を使い、見失えば歩いて探す ── */
    if (_isFlockRevenge || (_isFlockStalker && m._hasStolenBook)) {
      if (!canSeePlayer) {
        if (!_flockMovementLocked && !m._movedThisTurn) moveFlockExplore(m, dg, pl);
        return;
      }
      const roomBuffEffects = sameRoom && canUseMagic ? FLOCK_REVENGE_ROOM_EFFECTS.filter(effect => effect !== "lightning_magic").filter(effect => {
        if (effect === "reflect_magic" && (m.flockReflectTurns || 0) > 0) return false;
        if (effect === "guard_magic" && (m.flockGuardTurns || 0) > 0) return false;
        if (effect === "flame_mantle" && (m.flameMantleTurns || 0) > 0) return false;
        return m.mp >= (FLOCK_MAGIC_MP_COSTS[effect] ?? 10);
      }) : [];
      const roomSpecials = sameRoom && canUseMagic ? [
        ...(m.mp >= FLOCK_MAGIC_MP_COSTS.lightning_magic ? ["lightning_magic"] : []),
        ...(m.mp >= FLOCK_MAGIC_MP_COSTS.summon_monster && pickFlockSummonPlacement(m, dg, pl) ? ["summon_monster"] : []),
      ] : [];
      const roomOnlyActions = [...roomBuffEffects, ...roomSpecials];
      const hasAttackSlot = m.turnAttacks < monEffectiveMaxAttacks(m);
      const lineAttacks = canCast ? availableAttacks : [];
      const pickRevengeSpell = () => {
        if (lineAttacks.length > 0 && roomOnlyActions.length > 0) {
          return Math.random() < 0.60 ? pick(lineAttacks) : pick(roomOnlyActions);
        }
        if (lineAttacks.length > 0) return pick(lineAttacks);
        if (roomOnlyActions.length > 0) return pick(roomOnlyActions);
        return null;
      };
      const spellChance = (distance === 3 && inLine) ? 0.75
        : (distance > 10) ? 0.30
          : 0.55;
      const chosenSpell = hasAttackSlot ? pickRevengeSpell() : null;
      if (chosenSpell && Math.random() < spellChance) {
        reserveOrCastSpell(chosenSpell);
        return;
      }
      const needsReposition = distance !== 3 || !inLine;
      const repositioned = (needsReposition && !_flockMovementLocked && !m._movedThisTurn)
        ? moveFlockToFiringLine(m, dg, pl, { preferRange: 3 })
        : false;
      if (!repositioned && hasAttackSlot) {
        const corneredLineSpell = (inLine && distance >= 1 && distance <= 3 && canUseMagic && availableAttacks.length > 0)
          ? pick(availableAttacks) : null;
        const fallbackSpell = chosenSpell || corneredLineSpell;
        if (fallbackSpell) {
          reserveOrCastSpell(fallbackSpell, !chosenSpell && !!corneredLineSpell);
          return;
        }
      }
      if (m.sealed) {
        flockSealedDialogue(m, dg, ml, _attackOnly);
      } else if (Math.random() < 0.30) {
        ml.push(`${m.name}「${pick(FLOCK_IDLE_LINES)}」`);
      }
      return;
    }

    const ordinaryMagicInRange = canSeePlayer && inLine && distance >= 3 && distance <= 10;
    if (_isFlockBoss && canSeePlayer && canUseMagic && !ordinaryMagicInRange &&
        m.mp >= FLOCK_MAGIC_MP_COSTS.summon_monster &&
        m.turnAttacks < monEffectiveMaxAttacks(m) && Math.random() < 0.20) {
      reserveOrCastSpell("summon_monster");
      return;
    }

    if (canCast && m.turnAttacks < monEffectiveMaxAttacks(m)) {
      reserveOrCastSpell(pick(availableAttacks));
      return;
    }
    /* 執念のフロック（禁書未所持）は距離をとるのではなくプレイヤーへ接近する */
    if (_isFlockStalker && !m.sealed && !m._hasStolenBook) {
      if (!_flockMovementLocked && !m._movedThisTurn) {
        const _ffFloat = monEffectiveFloat(m) && (monEffectiveMagicImmune(m) || !hasGravityPentacle(dg, m.x, m.y));
        const _nextToPl = bfsNext(dg.map, dg.monsters || [], m.x, m.y, pl.x, pl.y, m,
          60, dg.pentacles, _ffFloat, (x, y) => canEnter(dg.map, x, y, _ffFloat, dg, monEffectiveWaterWalker(m)),
          false, dg.rooms, dg);
        if (_nextToPl && canEnter(dg.map, _nextToPl.x, _nextToPl.y, _ffFloat, dg, monEffectiveWaterWalker(m)) &&
            !dg.monsters?.some(o => o !== m && monsterOccupiesCell(o, _nextToPl.x, _nextToPl.y)) &&
            !(_nextToPl.x === pl.x && _nextToPl.y === pl.y)) {
          m.dir = { x: _nextToPl.x - m.x, y: _nextToPl.y - m.y };
          m.x = _nextToPl.x;
          m.y = _nextToPl.y;
          m._movedThisTurn = true;
        }
      }
      if (canSeePlayer && Math.random() < 0.25) {
        ml.push(`${m.name}「${pick(FLOCK_STALKER_CHASE_LINES)}」`);
      }
      return;
    }

    if (canSeePlayer) {
      const repositioned = _flockMovementLocked ? false : moveFlockToFiringLine(m, dg, pl);
      const canCastWhileCornered = !repositioned && inLine && distance >= 1 && distance <= 3 &&
        canUseMagic && availableAttacks.length > 0 && m.turnAttacks < monEffectiveMaxAttacks(m);
      if (canCastWhileCornered) {
        reserveOrCastSpell(pick(availableAttacks), true);
        return;
      }
    } else if (!_flockMovementLocked && !m._movedThisTurn) {
      moveFlockExplore(m, dg, pl);
      return;
    }
    if (canSeePlayer) {
      if (m.sealed) {
        flockSealedDialogue(m, dg, ml, _attackOnly);
      } else if (Math.random() < 0.30) {
        ml.push(`${m.name}「${pick(FLOCK_IDLE_LINES)}」`);
      }
    }
    return;
  }

  if (_isGwenVeteran) {
    try {
      if (m.gwenWandCharges == null) m.gwenWandCharges = 6;
      const dx = pl.x - m.x, dy = pl.y - m.y;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      const inLine = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
      const playerHidden = _plPotHidden || (pl.invisibleTurns || 0) > 0;
      const canSeePlayer = !!dg.visible?.[m.y]?.[m.x] && !playerHidden;
      const adjacent = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1);
      const canUseWand = !!opts.monsterWandFn && m.gwenWandCharges > 0 && !m.sealed &&
        !isAttackSealed(m) && !inMagicSealRoom(m.x, m.y, dg) && !_plOnBlessedSanc;
      const canUseArrow = !m.sealed && !isAttackSealed(m) && !_plOnBlessedSanc && hasMonsterProjectileAmmo(m);
      const useArrow = () => {
        if (!canUseArrow || m.turnAttacks >= monEffectiveMaxAttacks(m)) return false;
        m.turnAttacks++;
        monsterShootArrow(m, dg, pl, ml, opts);
        return true;
      };
      const useWand = (effect) => {
        if (!canUseWand || m.turnAttacks >= monEffectiveMaxAttacks(m)) return false;
        return useGwenVeteranWand(m, pl, opts, Math.sign(dx), Math.sign(dy), effect);
      };
      const chooseRangedAction = () => {
        if (canUseArrow && canUseWand) return Math.random() < 0.5 ? "arrow" : "wand";
        if (canUseArrow) return "arrow";
        if (canUseWand) return "wand";
        return null;
      };
      const reserveOrUse = (action) => {
        if (_moveOnly) {
          m._gwenPendingAction = action;
          if (action === "wand") m._gwenPendingWandEffect = pick(GWEN_VETERAN_WAND_EFFECTS);
          m._rangedAttackThisTurn = true;
          return true;
        }
        if (action === "arrow") return useArrow();
        return useWand(pick(GWEN_VETERAN_WAND_EFFECTS));
      };

      if (_attackOnly) {
        const pendingAction = m._gwenPendingAction;
        const pendingWandEffect = m._gwenPendingWandEffect;
        delete m._gwenPendingAction;
        delete m._gwenPendingWandEffect;
        delete m._rangedAttackThisTurn;
        if (pendingAction === "arrow") {
          useArrow();
          return;
        }
        if (pendingAction === "wand") {
          const effect = pendingWandEffect || pick(GWEN_VETERAN_WAND_EFFECTS);
          useWand(effect);
          return;
        }
        if (adjacent && !playerHidden && !_plOnSanc && !isAttackSealed(m) &&
            m.turnAttacks < monEffectiveMaxAttacks(m)) {
          m.turnAttacks++;
          monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, {
            onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn,
          });
        }
        return;
      }

      delete m._gwenPendingAction;
      delete m._gwenPendingWandEffect;
      const rangedAction = canSeePlayer && inLine && distance >= 2 && distance <= 10
        ? chooseRangedAction()
        : null;
      if (rangedAction) {
        reserveOrUse(rangedAction);
        return;
      }
      if (adjacent) {
        if (canSeePlayer && canUseWand && !_plOnSanc && Math.random() < 0.20) {
          reserveOrUse("wand");
          return;
        }
        if (_moveOnly || playerHidden || _plOnSanc || isAttackSealed(m) ||
            m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, {
          onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn,
        });
        return;
      }
      if (!_movementLocked && chebyshevDistance(m, pl) > 1) {
        const next = bfsNext(dg.map, dg.monsters || [], m.x, m.y, pl.x, pl.y, m,
          60, dg.pentacles, false, null, true, dg.rooms, dg);
        if (next && (next.x !== pl.x || next.y !== pl.y) &&
            !dg.monsters.some(other => other !== m && monsterOccupiesCell(other, next.x, next.y))) {
          m.dir = { x: next.x - m.x, y: next.y - m.y };
          m.x = next.x;
          m.y = next.y;
          m._movedThisTurn = true;
        }
      }
      return;
    } finally {
      if (!_attackOnly && m.gwenVisibleTurns >= 4 && dg.visible?.[m.y]?.[m.x] && !m.sealed && summonGwenMonster(m, dg, pl, ml)) {
        m.gwenVisibleTurns = 0;
      }
      if (!_attackOnly && dg.visible?.[m.y]?.[m.x] && Math.random() < GWEN_DIALOGUE_CHANCE) {
        ml.push(`${m.name}「${pick(m.dialogueLines || GWEN_VETERAN_IDLE_DIALOGUE_LINES)}」`);
      }
    }
  }

  if (_isGwen) {
    if (!_attackOnly && !_movementLocked && chebyshevDistance(m, pl) > 1) {
      const next = bfsNext(dg.map, dg.monsters || [], m.x, m.y, pl.x, pl.y, m,
        60, dg.pentacles, false, null, true, dg.rooms, dg);
      if (next && (next.x !== pl.x || next.y !== pl.y) &&
          !dg.monsters.some(other => other !== m && monsterOccupiesCell(other, next.x, next.y))) {
        m.dir = { x: next.x - m.x, y: next.y - m.y };
        m.x = next.x;
        m.y = next.y;
        m._movedThisTurn = true;
      }
    }
    if (!_attackOnly && m.gwenVisibleTurns >= 4 && dg.visible?.[m.y]?.[m.x] &&
        !m.sealed && summonGwenWave(m, dg, pl, ml)) {
      m.gwenVisibleTurns = 0;
    }
    if (!_attackOnly && dg.visible?.[m.y]?.[m.x] && Math.random() < GWEN_DIALOGUE_CHANCE) {
      ml.push(`${m.name}「${pick(m.dialogueLines || GWEN_IDLE_DIALOGUE_LINES)}」`);
    }
    return;
  }

  /* 分身も共通の状態処理を通す。通常行動だけを味方AIへ切り替える。 */
  if (m.isPlayerClone) {
    playerCloneAI(m, dg, pl, ml, { ...opts, attackOnly: _attackOnly });
    return;
  }

  /* ===== 分裂スライム：ダメージを受けたターンに25%で分裂（体力全快の個体を生成） ===== */
  if (m.subtype === "splitter" && !m.isBoss && m.hp > 0) {
    const _prevHp = m._lastHp;
    m._lastHp = m.hp;
    if (_prevHp !== undefined && m.hp < _prevHp && !m.sealed && Math.random() < 0.25) {
      const _splitDirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
      for (const [_sdx, _sdy] of _splitDirs) {
        const _snx = m.x + _sdx, _sny = m.y + _sdy;
        if (!canEnter(dg.map, _snx, _sny, false, dg)) continue;
        if (_snx === pl.x && _sny === pl.y) continue;
        if (dg.monsters.some(o => monsterOccupiesCell(o, _snx, _sny))) continue;
        const _child = { ...m, id: uid(), x: _snx, y: _sny,
          hp: m.maxHp, maxHp: m.maxHp,
          posHistory: [], turnAccum: 0, patrolTarget: null, _lastHp: m.maxHp };
        delete _child.hasSplit;
        dg.monsters.push(_child);
        ml.push(`${m.name}が分裂した！`);
        break;
      }
    }
  }

  /* ===== ボムスライム：低HPで行動停止して点滅し3ターン後に自爆、HPが一桁になると即自爆 ===== */
  if (m.subtype === "deathbomb" && !m.deathBombExploded) {
    const _dbWarnHp = (m.monLevel || 1) >= 3 ? 45 : (m.monLevel || 1) === 2 ? 30 : 20;
    if (m.hp > _dbWarnHp) {
      m.deathBombReady = false;
      delete m.deathBombCountdown;
    } else if (monCanUseExplosiveAbility(m)) {
      if (m.hp > 0 && m.hp <= 9) {
        if (_moveOnly) return;
        if (isFireExplosionNullified(dg, pl)) {
          m.deathBombReady = false;
          delete m.deathBombCountdown;
          return;
        }
        m.deathBombExploded = true;
        const _dbX = m.x, _dbY = m.y, _dbName = m.name;
        killMonster(m, dg, pl, ml, _luFn, true); // 自爆→経験値なし
        doExplosion(_dbX, _dbY, dg, pl, ml, null, `${_dbName}の爆発`, null, _luFn, false, true, true, true);
        return;
      } else if (m.hp >= 10) {
        if (_moveOnly) return;
        if (m.deathBombCountdown == null) {
          m.deathBombReady = true;
          m.deathBombCountdown = 3;
          ml.push(`${m.name}が点滅し始めた！爆発寸前だ！(あと3ターン)`);
          return;
        }
        m.deathBombCountdown -= 1;
        if (m.deathBombCountdown <= 0) {
          if (isFireExplosionNullified(dg, pl)) {
            m.deathBombReady = false;
            delete m.deathBombCountdown;
            return;
          }
          m.deathBombExploded = true;
          const _dbX = m.x, _dbY = m.y, _dbName = m.name;
          killMonster(m, dg, pl, ml, _luFn, true); // 自爆→経験値なし
          doExplosion(_dbX, _dbY, dg, pl, ml, null, `${_dbName}の爆発`, null, _luFn, false, true, true, true);
          return;
        }
        ml.push(`${m.name}が激しく点滅している…(あと${m.deathBombCountdown}ターン)`);
        return;
      }
    }
  }

  /* ===== 爆弾ゴブリン：プレイヤーに隣接すると確率で自爆、失敗時は通常攻撃 ===== */
  if (m.subtype === "kamikaze" && monCanUseExplosiveAbility(m) && !_moveOnly) {
    if (Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1) {
      if (_plOnSanc) {
        if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
        return;
      }
      const _kzChance = (m.monLevel || 1) >= 2 ? MONSTER_SPECIAL_RATE.selfDestruct : MONSTER_SPECIAL_RATE.status;
      if (m.turnAttacks < monEffectiveMaxAttacks(m) && Math.random() < _kzChance) {
        m.turnAttacks++;
        if (isFireExplosionNullified(dg, pl)) return;
        const _kzX = m.x, _kzY = m.y, _kzName = m.name;
        m.hp = 0;
        killMonster(m, dg, pl, ml, _luFn, true);
        doExplosion(_kzX, _kzY, dg, pl, ml, null, `${_kzName}の自爆`, null, _luFn, false, true, true, true);
        return;
      }
      if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      }
      return;
    }
  }

  /* ===== 罠師：部屋内（Lv3は廊下も可）で足元にランダムな罠を仕掛ける（在庫制） ===== */
  if (m.subtype === "trapmaster" && !m.sealed && !_attackOnly && trapmasterStockLeft(m) > 0) {
    const _tmLvl = m.monLevel || 1;
    /* Lv3は廊下も可、Lv1/2は部屋内のみ */
    const _tmRoom = findRoom(dg.rooms, m.x, m.y);
    const _tmCanPlace = _tmLvl >= 3 ? isWalkable(dg.map, m.x, m.y, dg) : _tmRoom !== null;
    if (_tmCanPlace) {
      /* Lv1は12.5%、Lv2以上は25% */
      const _tmChance = _tmLvl >= 2 ? 0.25 : 0.125;
      /* 足元に罠以外のものがあれば設置不可 */
      const _tmBlocked =
        dg.items?.some(it => it.x === m.x && it.y === m.y) ||
        dg.springs?.some(s => s.x === m.x && s.y === m.y) ||
        dg.bigboxes?.some(b => b.x === m.x && b.y === m.y) ||
        dg.pentacles?.some(pc => pc.x === m.x && pc.y === m.y) ||
        dg.oilyTiles?.some(t => t.x === m.x && t.y === m.y) ||
        dg.map[m.y]?.[m.x] === T.SD || dg.map[m.y]?.[m.x] === T.SU;
      if (Math.random() < _tmChance) {
        if (_tmBlocked) {
          ml.push(`${m.name}が罠を仕掛けようとしたが失敗した！`);
          return;
        }
        /* 足元にすでに罠があれば別の種類を選ぶ（候補はダンジョンの出現制限に従う） */
        const _existTrap = dg.traps?.find(t => t.x === m.x && t.y === m.y);
        const _trapPool = trapPoolForDungeon(dg.dungeonType ?? null, Math.max(1, Math.floor(Number(pl?.depth) || 1)));
        let _candidates = _trapPool;
        if (_existTrap) {
          _candidates = _trapPool.filter(t => t.effect !== _existTrap.effect);
          /* 全部同じ種類（理論上ありえないが安全策）なら先頭を除く */
          if (_candidates.length === 0) _candidates = _trapPool.slice(1);
          /* 既存の罠を除去して新しい罠に置き換える（仕掛け直しなのでアイテムは出さない） */
          removeTrap(dg, _existTrap, ml, { skipLoot: true, p: pl });
        }
        const _newTrap = buildTrapmasterTrap(pickTrap(_candidates), m.x, m.y, dg, pl);
        dg.traps = dg.traps || [];
        dg.traps.push(_newTrap);
        consumeTrapmasterStock(m);
        ml.push(`${m.name}が罠を仕掛けた！`);
        return;
      }
    }
  }

  /* ===== バリア術師：非隣接時にバリアを張り直す／レベル2以上は隣接モンスターにも付与 ===== */
  if (!_moveOnly && m.baseKind === "barriermage" && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
    const _adjPl = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
    if (!_adjPl) {
      /* 自分のバリアが優先：なければ50%で張り直す */
      if (!m.barrier && (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.barrier)) {
        m.turnAttacks++;
        m.barrier = 1;
        ml.push(`${m.name}がバリアを張り直した！（残り1回）`);
        return;
      }
      /* レベル2以上かつ自分のバリアあり：バリアのない隣接モンスターに付与 */
      if (m.monLevel >= 2 && m.barrier) {
        const _adjTargets = dg.monsters.filter(o =>
          o !== m && !o.disguisedAsItem && !o.isPlayerClone && o.state !== "friendly" &&
          Math.abs(o.x - m.x) <= 1 && Math.abs(o.y - m.y) <= 1 && !o.barrier && !o.sealed
        );
        if (_adjTargets.length > 0 && (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.barrier)) {
          m.turnAttacks++;
          const _bt = _adjTargets[rng(0, _adjTargets.length - 1)];
          _bt.barrier = 1;
          ml.push(`${m.name}が${_bt.name}にバリアを付与した！`);
          return;
        }
      }
    }
  }

  /* ===== ゼラチンキューブ Lv2以上：最近アイテムを積極的に追う ===== */
  if (m.baseKind === "gelcube" && m.monLevel >= 2 && m.aware && !m.sealed) {
    const _gcAdjPl = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
    if (_gcAdjPl) {
      if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      }
      return;
    }
    const _gcTargets = !_attackOnly && !_movementLocked ? dg.items.filter(_canGelCubeAbsorbItem) : [];
    if (_gcTargets.length > 0) {
      const _gcTarget = _gcTargets.reduce((best, it) =>
        Math.hypot(it.x - m.x, it.y - m.y) < Math.hypot(best.x - m.x, best.y - m.y) ? it : best
      );
      const _gcNext = bfsNext(dg.map, dg.monsters, m.x, m.y, _gcTarget.x, _gcTarget.y, m, 30, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
      if (_gcNext && !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _gcNext.x, _gcNext.y))) {
        if (_gcNext.x === pl.x && _gcNext.y === pl.y) {
          if (!_plOnSanc &&
              !_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
            m.dir = { x: _gcNext.x - m.x, y: _gcNext.y - m.y };
            m.turnAttacks++;
            monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
          }
          return;
        }
        m.dir = { x: _gcNext.x - m.x, y: _gcNext.y - m.y };
        m.x = _gcNext.x;
        m.y = _gcNext.y;
        _gelCubeAbsorbItems(m, dg, ml);
        return;
      }
    }
    /* アイテムなし or 経路なし → 通常AIへフォールスルー */
  }

  /* ===== 詰まり検出（位置履歴で停滞・往復を判定） ===== */
  if (!_attackOnly && !_movementLocked) {
    m.posHistory = m.posHistory || [];
    m.posHistory.push({ x: m.x, y: m.y });
    if (m.posHistory.length > 6) m.posHistory.shift();
  }
  let _forceAlt = false;
  if ((m.posHistory?.length ?? 0) >= 6) {
    const _ph = m.posHistory;
    /* パターン1: 6ターン全く同じ位置（完全停止） */
    const _allSame = _ph.every(p => p.x === _ph[0].x && p.y === _ph[0].y);
    /* パターン2: A↔B を交互に往復（A,B,A,B,...） */
    const _isOsc = (_ph[0].x !== _ph[1].x || _ph[0].y !== _ph[1].y) &&
      _ph.every((p, i) => i % 2 === 0
        ? (p.x === _ph[0].x && p.y === _ph[0].y)
        : (p.x === _ph[1].x && p.y === _ph[1].y));
    _forceAlt = _allSame || _isOsc;
  }
  /* プレイヤーに隣接していれば詰まり扱いしない（攻撃ターンは正常） */
  if (_forceAlt && Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1) _forceAlt = false;

  if (tryStrifeRingNpcAction(m, dg, pl, ml, opts)) return;
  if (npcRetaliationAI(m, dg, pl, ml, opts, _effFloat)) return;

  /* 通常店主は固定。行商人・冒険者は友好的な間も巡回する。 */
  if (m.type === "shopkeeper" && !isWanderingNpc(m)) {
    if (m.state === "friendly") {
      /* 聖域の魔法陣の上にいる場合は隣接フロアタイルに退く（魔封じで無効） */
      const _skSanctSupp = inMagicSealRoom(m.x, m.y, dg);
      if (!_skSanctSupp && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === m.x && pc.y === m.y)) {
        const _dirs4 = [[0,1],[0,-1],[1,0],[-1,0]];
        for (const [_dx, _dy] of _dirs4) {
          const _nx = m.x + _dx, _ny = m.y + _dy;
          if (dg.map[_ny]?.[_nx] === T.FLOOR &&
              !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _nx, _ny)) &&
              !dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _nx && pc.y === _ny)) {
            m.x = _nx; m.y = _ny; break;
          }
        }
      }
      return;
    }
    if (m.state === "blocking") {
      const _bp = m.blockPos;
      const _skSanctSupp = inMagicSealRoom(_bp.x, _bp.y, dg);
      const _bpSanc = !_skSanctSupp && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _bp.x && pc.y === _bp.y);
      if (_bpSanc) {
        /* 聖域なら隣接の別タイルに立つ */
        const _dirs4 = [[0,1],[0,-1],[1,0],[-1,0]];
        for (const [_dx, _dy] of _dirs4) {
          const _nx = _bp.x + _dx, _ny = _bp.y + _dy;
          if (dg.map[_ny]?.[_nx] === T.FLOOR &&
              !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _nx, _ny)) &&
              !dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _nx && pc.y === _ny)) {
            m.x = _nx; m.y = _ny; return;
          }
        }
      } else {
        if (m.x !== _bp.x || m.y !== _bp.y) {
          /* プレイヤーや他のモンスターが既に同マスにいる場合は近傍の空きタイルへ */
          const _bpFree = (_bp.x !== pl.x || _bp.y !== pl.y) &&
            !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _bp.x, _bp.y)) &&
            (dg.map[_bp.y]?.[_bp.x] === T.FLOOR || dg.map[_bp.y]?.[_bp.x] === T.SD || dg.map[_bp.y]?.[_bp.x] === T.SU);
          if (_bpFree) {
            m.x = _bp.x; m.y = _bp.y;
          } else {
            /* blockPos が塞がれていたらBFSで1歩近づく */
            const _bn = bfsNext(dg.map, dg.monsters, m.x, m.y, _bp.x, _bp.y, m, 10, null, _effFloat, null, false, dg.rooms, dg);
            if (_bn && (_bn.x !== pl.x || _bn.y !== pl.y) &&
                !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _bn.x, _bn.y))) {
              m.x = _bn.x; m.y = _bn.y;
            }
          }
        }
      }
      return;
    }
  }

  /* 友好的な巡回者はプレイヤーを攻撃せず、部屋を順番に巡回する。 */
  if (isWanderingNpc(m) && m.state === "friendly") {
    if (opts.attackOnly) return;
    const _arrived = m.patrolTarget && m.x === m.patrolTarget.x && m.y === m.patrolTarget.y;
    if (_arrived) {
      m.lastPatrolTarget = { x: m.patrolTarget.x, y: m.patrolTarget.y };
      if (Number.isInteger(m.patrolTarget.roomIndex)) m.merchantPatrolRoomIndex = m.patrolTarget.roomIndex;
      m.patrolTarget = null;
    }
    if (!m.patrolTarget) m.patrolTarget = chooseMerchantPatrolTarget(m, dg, pl);
    const _next = merchantBfsNext(m, dg, pl, m.patrolTarget);
    if (_next && merchantTargetIsFree(_next.x, _next.y, m, dg, pl)) {
      m.dir = { x: _next.x - m.x, y: _next.y - m.y };
      m.x = _next.x;
      m.y = _next.y;
      return;
    }
    /* プレイヤーや他の敵に道を塞がれた場合は、次のAIターンで別の部屋を選び直す。 */
    m.lastPatrolTarget = m.patrolTarget ? { x: m.patrolTarget.x, y: m.patrolTarget.y } : null;
    m.patrolTarget = null;
    return;
  }

  const map = dg.map,
    rooms = dg.rooms;
  const dist = Math.abs(pl.x - m.x) + Math.abs(pl.y - m.y);
  /* 同室内の認識は維持する。巨大敵の攻撃可能な接触・視線は別に壁を確認する。 */
  const _monRoom = findRoom(rooms, m.x, m.y);
  const _plRoom  = findRoom(rooms, pl.x, pl.y);
  const _sameRoom = _monRoom !== null && _plRoom !== null &&
    _monRoom.x === _plRoom.x && _monRoom.y === _plRoom.y;
  /*
   * 視認（相互認識）:
   * - 同部屋
   * - 隣接
   * - プレイヤーの視界内にいる（FOV 対称：見える敵はこちらも認識する）
   * 巨大敵は同室なら追跡を保つ。別室で隣接・視界認識するには壁のない体マスから視線が必要。
   * 実際の近接攻撃・隣接特技は、同室でも壁のない接触経路を必須とする。
   *
   * 旧実装は「FOV内 かつ hasLOS」で、廊下2マス視界内でも Bresenham が角壁で
   * hasLOS を落とすと canSee=false → 古い lastPx（画面右など）へ歩き続けた。
   * 遠くの暗闇の敵は FOV 外のままなので、認識しない挙動は維持される。
   */
  const _isGiant = monsterBodySize(m) > 1;
  const _giantSightline = !_isGiant || monsterBodyHasLineOfSight(m, dg, pl.x, pl.y);
  const _inPlayerFov = monsterBodyCells(m).some(cell =>
    dg.visible?.[cell.y]?.[cell.x] && (!_isGiant || !isOpaqueMonsterSightTile(dg, cell.x, cell.y))
  );
  const _adjPl = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1);
  const _cloneCandidate = recognizedDecoyForMonster(m, dg, pl);
  const _cloneDecoy = _cloneCandidate && (!_isGiant || monsterBodyHasLineOfSight(m, dg, _cloneCandidate.x, _cloneCandidate.y))
    ? _cloneCandidate
    : null;
  const _cloneTargeted = !!_cloneDecoy?.isPlayerClone;
  const canSee = (!_plInvis && (_sameRoom || (_giantSightline && (_adjPl || _inPlayerFov)))) || _cloneTargeted;
  const _strifeTarget = strifeRingTarget(m, dg, pl);
  const _strifePlayerThreat = strifeRingPlayerThreat(m, dg, pl, opts, {
    canSee,
    sameRoom: _sameRoom,
    plOnSanc: _plOnSanc,
    plOnBlessedSanc: _plOnBlessedSanc,
  });
  if (_strifeTarget) {
    m.aware = true;
    m.lastPx = _strifeTarget.x;
    m.lastPy = _strifeTarget.y;
  }
  if (_strifeTarget && !_strifePlayerThreat) {
    if (_moveOnly) return;
    performStrifeRingAttack(m, _strifeTarget, dg, pl, ml, opts);
    return;
  }
  if (_isGiant && !_sameRoom && !_giantSightline && !_cloneTargeted && !_strifeTarget) {
    /* 別室の壁越しに見失った巨大敵は、古い認識位置を追い続けない。 */
    m.aware = false;
    m.lastPx = m.x;
    m.lastPy = m.y;
    delete m._rangedAttackThisTurn;
    delete m._willowAttackType;
  }
  if (_plPotHidden && !_cloneTargeted && !_strifeTarget) {
    m.aware = false;
    m.lastPx = m.x;
    m.lastPy = m.y;
  }
  /* 通常聖域上の相手には隣接1マス特技を試行しない。
   * 防御メッセージも出さず、通常攻撃も聖域で届かない。バーサーカーは他敵攻撃のため除外。 */
  if (_plOnSanc && _adjPl && isAdjacentPlayerSpecial(m) && m.subtype !== "berserker") {
    delete m._rangedAttackThisTurn;
    delete m._defHalfMagicReady;
    delete m._pentacleDrawReady;
    delete m._mimicReady;
    delete m._mimicSourceId;
    return;
  }

  if (canSee || hasRingEffect(pl, "niebelung_ring")) {
    m.aware = true;
    m.lastPx = _cloneTargeted ? _cloneDecoy.x : pl.x;
    m.lastPy = _cloneTargeted ? _cloneDecoy.y : pl.y;
  } else if (m.aware && m.x === m.lastPx && m.y === m.lastPy) {
    m.aware = false;
  }

  if (m.baseKind === "boss_batteringram" && (m._isPetroBreathing || dg.pendingPetroBreaths?.some(b => b.sourceId === m.id))) {
    // ブレスを吐くターンは移動も別攻撃も行わずブレス発射に専念する
    m._movedThisTurn = true;
    m.turnAttacks = monEffectiveMaxAttacks(m);
    return;
  }

  const _batteringramCanUseSpecial = m.baseKind === "boss_batteringram" && !m.sealed &&
    !(m.attackSealTurns > 0) && !m.blind && !(m.confusedTurns > 0) && !m.bewitched &&
    !_plInvis && !_plPotHidden && m.turnAttacks < monEffectiveMaxAttacks(m);
  if (m.baseKind === "boss_batteringram" && _moveOnly) {
    if (_batteringramCanUseSpecial && (m._ramChargeReady || m._petroBreathReady)) return;
    delete m._ramChargeReady;
    delete m._petroBreathReady;
  }
  if (_batteringramCanUseSpecial) {
    const _adjPl1 = _adjPl;
    const _adjPl2 = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 2);

    if (_moveOnly) {
      if (_adjPl1) {
        const roll = Math.random();
        if (m.alwaysUseSpecial || roll < 0.25) {
          m._ramChargeReady = true;
          return;
        } else if (roll < 0.50 && canCastPetroBreath(m, dg)) {
          m._petroBreathReady = true;
          return;
        }
      } else if (_adjPl2 && canCastPetroBreath(m, dg)) {
        // 1マス離れていてもペトロブレス予兆を放つ（隣接時はラムチャージと25%ずつ、1マス離れている時は25%で予兆）
        if (m.alwaysUseSpecial || Math.random() < 0.25) {
          m._petroBreathReady = true;
          return;
        }
      }
    }
    if (m._ramChargeReady) {
      delete m._ramChargeReady;
      m.turnAttacks++;
      ramCharge(m, dg, pl, ml, opts, _onHit, _onMiss, _luFn);
      return;
    }
    if (m._petroBreathReady) {
      delete m._petroBreathReady;
      m.turnAttacks++;
      castPetroBreath(m, dg, pl, ml);
      return;
    }
  } else if (m.baseKind === "boss_batteringram" && _attackOnly) {
    delete m._ramChargeReady;
    delete m._petroBreathReady;
  }

  const _chiranikuCanUseSpecial = m.baseKind === "boss_chiranikuttsunnoku" && canUseChiranikuttsunnokuSpecial(m) &&
    !_plInvis && !_plPotHidden && m.turnAttacks < monEffectiveMaxAttacks(m);
  if (m.baseKind === "boss_chiranikuttsunnoku" && _moveOnly) {
    if (_chiranikuCanUseSpecial && (m._sharpStrikeReady || m._deathScissorsReady || m._earthbreakerReady || m._venomStingReady)) return;
    delete m._sharpStrikeReady;
    delete m._deathScissorsReady;
    delete m._earthbreakerReady;
    delete m._venomStingReady;
  }
  if (_chiranikuCanUseSpecial) {
    if (_moveOnly) {
      // 1. シャープストライク（視界内10% & 未発動中）
      if (canSee && (m.sharpStrikeTurns || 0) <= 0 && !m.alwaysUseDeathScissors && !m.alwaysUseEarthbreaker && (m.alwaysUseSpecial || Math.random() < 0.10)) {
        m._sharpStrikeReady = true;
        return;
      }
      // 2. 隣接時: デスシザース(10%) / アースブレイカー(10%)
      if (_adjPl) {
        if (m.alwaysUseDeathScissors) {
          m._deathScissorsReady = true;
          return;
        }
        if (m.alwaysUseEarthbreaker) {
          m._earthbreakerReady = true;
          return;
        }
        if (m.alwaysUseSpecial) {
          m._earthbreakerReady = true;
          return;
        }
        const roll = Math.random();
        if (roll < 0.10) {
          m._deathScissorsReady = true;
          return;
        } else if (roll < 0.20) {
          m._earthbreakerReady = true;
          return;
        }
      } else {
        // 3. 遠距離直線上にいるときベノムスティング（50%）
        const stingAim = getVenomStingOriginAndDir(m, dg, pl);
        if (stingAim) {
          if (m.alwaysUseSpecial || Math.random() < 0.50) {
            m._venomStingReady = stingAim;
            return;
          }
        }
      }
    }
    if (m._sharpStrikeReady) {
      delete m._sharpStrikeReady;
      m.turnAttacks++;
      chiranikuttsunnokuSharpStrike(m, ml);
      return;
    }
    if (m._deathScissorsReady) {
      delete m._deathScissorsReady;
      m.turnAttacks++;
      chiranikuttsunnokuDeathScissors(m, dg, pl, ml, opts, _onHit, _onMiss, _luFn);
      return;
    }
    if (m._earthbreakerReady) {
      delete m._earthbreakerReady;
      m.turnAttacks++;
      chiranikuttsunnokuEarthbreaker(m, dg, pl, ml, {
        luFn: _luFn,
        onPlayerHit: _onHit,
        onPlayerMiss: _onMiss,
      });
      return;
    }
    if (m._venomStingReady) {
      const aim = m._venomStingReady;
      delete m._venomStingReady;
      m.turnAttacks++;
      chiranikuttsunnokuVenomSting(m, dg, pl, ml, _luFn, aim);
      return;
    }
  } else if (m.baseKind === "boss_chiranikuttsunnoku" && _attackOnly) {
    delete m._sharpStrikeReady;
    delete m._deathScissorsReady;
    delete m._earthbreakerReady;
    delete m._venomStingReady;
  }

  const _taisaijinCanUseSpecial = m.baseKind === "boss_taisaijin" && canUseTaisaijinSpecial(m) &&
    !_plInvis && !_plPotHidden && m.turnAttacks < monEffectiveMaxAttacks(m);
  if (m.baseKind === "boss_taisaijin" && _moveOnly) {
    if (_taisaijinCanUseSpecial && (m._blazeSpikeReady || m._refreshReady || m._hypnosisReady)) return;
    delete m._blazeSpikeReady;
    delete m._refreshReady;
    delete m._hypnosisReady;
  }
  if (_taisaijinCanUseSpecial) {
    if (_moveOnly) {
      // 1. ブレイズスパイク（視界内10% & 未発動中）
      if (canSee && (m.soakedTurns || 0) <= 0 && (m.flameMantleTurns || 0) <= 0 && (m.alwaysUseSpecial || Math.random() < 0.10)) {
        m._blazeSpikeReady = true;
        return;
      }
      // 2. リフレシュ（視界内10% & 未発動中）
      if (canSee && (m.refreshTurns || 0) <= 0 && (m.alwaysUseSpecial || Math.random() < 0.10)) {
        m._refreshReady = true;
        return;
      }
      // 3. 催眠（遠距離直線上に25%）
      if (isTaisaijinFarLine(m, dg, pl)) {
        if (m.alwaysUseSpecial || Math.random() < 0.25) {
          m._hypnosisReady = true;
          return;
        }
      }
    }
    if (m._blazeSpikeReady) {
      delete m._blazeSpikeReady;
      taisaijinBlazeSpike(m, dg, ml);
      return;
    }
    if (m._refreshReady) {
      delete m._refreshReady;
      taisaijinRefresh(m, dg, ml);
      return;
    }
    if (m._hypnosisReady) {
      delete m._hypnosisReady;
      taisaijinHypnosis(m, dg, pl, ml);
      return;
    }
  } else if (m.baseKind === "boss_taisaijin" && _attackOnly) {
    delete m._blazeSpikeReady;
    delete m._refreshReady;
    delete m._hypnosisReady;
  }

  if (m.baseKind === "boss_ohplenty" && (m._isCaswackCasting || dg.pendingCaswacks?.some(c => c.sourceId === m.id))) {
    // カスワック詠唱ターンは移動・別攻撃を行わず詠唱に専念する
    m._movedThisTurn = true;
    m.turnAttacks = monEffectiveMaxAttacks(m);
    return;
  }

  const _ohplentyCanSpecial = m.baseKind === "boss_ohplenty" && canUseOhplentySpecial(m) &&
    !_plInvis && !_plPotHidden && m.turnAttacks < monEffectiveMaxAttacks(m);
  if (m.baseKind === "boss_ohplenty" && _moveOnly) {
    if (_ohplentyCanSpecial && (m._caswackReady || m._deathTrapReady || m._pullPlayerReady)) {
      return;
    }
    delete m._pullPlayerReady;
    delete m._caswackReady;
    delete m._deathTrapReady;
  }
  if (m.baseKind === "boss_ohplenty" && !_moveOnly && !_ohplentyCanSpecial) {
    delete m._pullPlayerReady;
    delete m._caswackReady;
    delete m._deathTrapReady;
  }
  if (_ohplentyCanSpecial) {
    if (_moveOnly) {
      if (_adjPl) {
        const roll = Math.random();
        if (m.alwaysUseSpecial || roll < 0.25) {
          m._caswackReady = true;
          return;
        } else if (roll < 0.50) {
          m._deathTrapReady = true;
          return;
        }
      } else if (isOhplentyFarLine(m, dg, pl)) {
        if (m.alwaysUseSpecial || Math.random() < 0.50) {
          m._pullPlayerReady = true;
          return;
        }
      }
    }
    if (m._caswackReady) {
      delete m._caswackReady;
      castCaswack(m, dg, pl, ml);
      return;
    }
    if (m._deathTrapReady) {
      delete m._deathTrapReady;
      ohplentyDeathTrap(m, dg, pl, ml, opts, _onHit, _onMiss, _luFn);
      return;
    }
    if (m._pullPlayerReady) {
      delete m._pullPlayerReady;
      ohplentyPullPlayer(m, dg, pl, ml, _luFn);
      return;
    }
  }

  /* ===== 超上級B45Fボス オメガ／神竜 特技AIと3×3近接範囲 ===== */
  const isOmega = m.baseKind === "boss_omega";
  const isShinryu = m.baseKind === "boss_shinryu";
  if ((isOmega || isShinryu) && hasPendingOmegaShinryuCharge(m, dg)) {
    m._movedThisTurn = true;
    m.turnAttacks = monEffectiveMaxAttacks(m);
    return;
  }
  if ((isOmega || isShinryu) && _moveOnly) {
    delete m._omegaShinryuAttackReady;
    delete m._omegaShinryuAttackLine;
  }
  const _omegaShinryuMagicSealed = inMagicSealRoom(m.x, m.y, dg);
  if ((isOmega || isShinryu) && !m.sealed && !isAttackSealed(m) && !m.blind &&
      !(m.confusedTurns > 0) && !m.bewitched && !_plInvis && !_plPotHidden &&
      !_plOnBlessedSanc && (!_omegaShinryuMagicSealed || isShinryu) &&
      m.turnAttacks < monEffectiveMaxAttacks(m)) {
    if (_moveOnly) {
      const line = canSee ? getOmegaShinryuLine(m, dg, pl, 1) : null;
      const adjacent = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1);
      const attack = isOmega
        ? chooseOmegaAttack(line, adjacent, canSee)
        : chooseShinryuAttack(line, adjacent, canSee, Math.random, m);
      if (attack && (!_omegaShinryuMagicSealed || attack === "lightning")) {
        m._omegaShinryuAttackReady = attack;
        if (line) m._omegaShinryuAttackLine = { origin: line.origin, dx: line.dx, dy: line.dy, distance: line.distance };
        return;
      }
    } else if (_attackOnly && m._omegaShinryuAttackReady) {
      const attack = m._omegaShinryuAttackReady;
      const line = m._omegaShinryuAttackLine;
      delete m._omegaShinryuAttackReady;
      delete m._omegaShinryuAttackLine;
      if (m.sealed || isAttackSealed(m) || (_omegaShinryuMagicSealed && attack !== "lightning") ||
          m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
      m.turnAttacks++;
      if (attack === "waveCannon" || attack === "tidalWave" || attack === "evilEye") {
        queueOmegaShinryuAttack(m, dg, attack, line, pl, ml);
      } else if (attack === "atomicRay") {
        if (line?.distance >= 2) {
          if (isOmega) castOmegaAtomicRay(m, dg, pl, line, ml, { luFn: _luFn, onPlayerHit: _onHit });
          else castShinryuAtomicRay(m, dg, pl, line, ml, { luFn: _luFn, onPlayerHit: _onHit });
        }
      } else if (attack === "blaster" || attack === "rainbowWind") {
        if (line) castOmegaStatusRay(m, dg, pl, line, attack, ml, { luFn: _luFn });
      } else if (attack === "mustardBomb") {
        if (canSee) castOmegaMustardBomb(m, dg, pl, ml);
      } else if (attack === "lightning") {
        castShinryuLightning(m, dg, pl, findRoom(dg.rooms, pl.x, pl.y), ml, _luFn);
      } else if (attack === "mightyGuard") {
        castShinryuMightyGuard(m, dg, pl, ml, _luFn);
      }
      return;
    }
  }
  if ((isOmega || isShinryu) && _attackOnly && _adjPl &&
      m.turnAttacks < monEffectiveMaxAttacks(m) && !isAttackSealed(m) && !_plOnSanc) {
    m.turnAttacks++;
    attackOmegaShinryuAdjacentCells(m, dg, pl, ml, {
      onPlayerHit: _onHit,
      onPlayerMiss: _onMiss,
      luFn: _luFn,
      canHitPlayer: !_plOnSanc,
    });
    return;
  }

  /* ===== 超上級B50Fボス Absolute Virtue ===== */
  if (_isAbsoluteVirtue && _moveOnly && m._absoluteVirtueReady) return;
  const _avCanUseSpecial = _isAbsoluteVirtue && !m.sealed && !isAttackSealed(m) && !m.blind &&
    !(m.confusedTurns > 0) && !m.bewitched && (m.sleepTurns || 0) <= 0 && !m.paralyzed &&
    (m.petrifiedTurns || 0) <= 0 && (m.frozenTurns || 0) <= 0 && (m.knockdownTurns || 0) <= 0 &&
    !inMagicSealRoom(m.x, m.y, dg) && m.turnAttacks < monEffectiveMaxAttacks(m);
  const _avVisible = canSee && !_plInvis && !_plPotHidden;
  const _avSpellBlocked = inMagicSealRoom(pl.x, pl.y, dg) || !!_plOnBlessedSanc;
  const _avLine = _avVisible ? getAbsoluteVirtueLine(m, dg, pl) : null;
  const _chooseAbsoluteVirtueAttack = () => {
    const roll = Math.random();
    if (_avVisible) {
      if (roll < 0.05) return (m.absoluteEvasionTurns || 0) > 0 ? null : "absoluteEvasion";
      if (roll < 0.10) return (m.mightyStrikeTurns || 0) > 0 ? null : "mightyStrike";
      if (roll < 0.15) return "goddessBlessing";
      if (roll < 0.20) return (m.chainspellTurns || 0) > 0 ? null : "chainspell";
      if (roll < 0.40) return !_avSpellBlocked && canCastMeteor(m, dg) ? "meteor" : null;
      if (roll < 0.60) return _avLine && !_avSpellBlocked ? "aeroga" : null;
      if (roll < 0.80) return _avLine && !_avSpellBlocked ? "pull" : null;
    }
    return null;
  };
  const _performAbsoluteVirtueAttack = (attack, line) => {
    if (attack === "absoluteEvasion") {
      m.absoluteEvasionTurns = 10;
      pushSplashAnim(m.x, m.y, "#b9f6ff");
      ml.push(`${m.name}が絶対回避を発動した！10ターンの間、必中でない攻撃をすべて回避する！`);
    } else if (attack === "mightyStrike") {
      m.mightyStrikeTurns = 10;
      pushSplashAnim(m.x, m.y, "#ffb94e");
      ml.push(`${m.name}がマイティストライクを発動した！10ターンの間、攻撃力が2倍になった！`);
    } else if (attack === "goddessBlessing") {
      castAbsoluteVirtueGoddessBlessing(m, dg, pl, ml);
    } else if (attack === "chainspell") {
      m.chainspellTurns = 10;
      pushSplashAnim(m.x, m.y, "#dc8cff");
      ml.push(`${m.name}が連続魔を発動した！10ターンの間、メテオが1ターンで着弾し、エアロガが2ヒットする！`);
    } else if (attack === "meteor") {
      castMeteor(m, dg, pl, ml, { turnsLeft: (m.chainspellTurns || 0) > 0 ? 1 : undefined });
    } else if (attack === "aeroga") {
      castAbsoluteVirtueAeroga(m, dg, pl, line, ml, {
        luFn: _luFn, onPlayerHit: _onHit, beginNpcRetaliation,
      });
    } else if (attack === "pull") {
      castAbsoluteVirtuePull(m, dg, pl, line, ml, _luFn);
    }
  };
  if (_isAbsoluteVirtue && _attackOnly && m._absoluteVirtueReady) {
    const attack = m._absoluteVirtueReady;
    const line = m._absoluteVirtueReadyLine;
    delete m._absoluteVirtueReady;
    delete m._absoluteVirtueReadyLine;
    if (_avCanUseSpecial) {
      m.turnAttacks++;
      _performAbsoluteVirtueAttack(attack, line);
      return;
    }
  }
  if (_avCanUseSpecial) {
    const attack = _chooseAbsoluteVirtueAttack();
    if (attack) {
      if (_moveOnly) {
        m._absoluteVirtueReady = attack;
        if (_avLine) m._absoluteVirtueReadyLine = _avLine;
        return;
      }
      m.turnAttacks++;
      _performAbsoluteVirtueAttack(attack, _avLine);
      return;
    }
  }

  /* ===== 超上級B40Fボス ヘキサクロマティック 特技AI ===== */
  if (m.baseKind === "boss_hexachromatic" && _moveOnly) {
    delete m._hexAttackReady;
    delete m._hexAttackLine;
    if (m._hexLiberatioReady) return;
  }
  if (m.baseKind === "boss_hexachromatic" && canUseMireuSpecial(m) && !isAttackSealed(m) &&
      !_plInvis && !_plPotHidden && !_plOnBlessedSanc && m.turnAttacks < monEffectiveMaxAttacks(m)) {
    if (_moveOnly) {
      const adjacentToPlayer = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1);
      if (adjacentToPlayer && Math.random() < 0.25) {
        m._hexLiberatioCharging = true;
        m._hexLiberatioChargeX = m.x;
        m._hexLiberatioChargeY = m.y;
        pushSplashAnim(m.x, m.y, "#f5d5ff");
        ml.push(`${m.name}はヴィコロール・リベラティオの構えをとった！`);
        return;
      }
      const line = getHexachromaticBreathLine(m, dg, pl);
      if (line) {
        const roll = Math.random();
        const attack = roll < 0.15 ? "fire" : roll < 0.30 ? "water" :
          roll < 0.45 ? "wind" : roll < 0.60 ? "dark" : null;
        if (attack) {
          m._hexAttackReady = attack;
          m._hexAttackLine = line;
          return;
        }
      } else {
        const bossRoom = findRoom(dg.rooms, m.x, m.y);
        const playerRoom = findRoom(dg.rooms, pl.x, pl.y);
        if (bossRoom && playerRoom === bossRoom) {
          const roll = Math.random();
          if (roll < 0.20) {
            m._hexAttackReady = "earthquake";
            return;
          }
          if (roll < 0.40) {
            m._hexAttackReady = "lightning";
            return;
          }
        }
      }
    }
    if (_attackOnly && m._hexLiberatioReady) {
      delete m._hexLiberatioReady;
      if (m.turnAttacks < monEffectiveMaxAttacks(m) && canUseMireuSpecial(m) && !isAttackSealed(m)) {
        m.turnAttacks = monEffectiveMaxAttacks(m);
        hexachromaticVicoloLiberatio(m, dg, pl, ml, {
          onPlayerHit: _onHit,
          onPlayerMiss: _onMiss,
          luFn: _luFn,
          isPlayerAdjacent: () => monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1),
        });
        return;
      }
    }
    if (_attackOnly && m._hexAttackReady) {
      const attack = m._hexAttackReady;
      const line = m._hexAttackLine;
      delete m._hexAttackReady;
      delete m._hexAttackLine;
      if (!canUseMireuSpecial(m) || isAttackSealed(m) || m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
      m.turnAttacks++;
      if (attack === "fire") hexachromaticFireBreath(m, dg, pl, line, ml, { onPlayerHit: _onHit, luFn: _luFn });
      else if (attack === "water") monsterShootWaterGun(m, dg, pl, ml, _luFn, line.origin);
      else if (attack === "wind") hexachromaticWindBreath(m, dg, pl, line, ml, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      else if (attack === "dark") hexachromaticDarkBreath(m, dg, pl, line, ml, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      else if (attack === "earthquake") hexachromaticEarthquake(m, dg, pl, findRoom(dg.rooms, m.x, m.y), ml,
        { findRoom, onPlayerHit: _onHit, luFn: _luFn });
      else if (attack === "lightning") hexachromaticLightning(m, dg, pl, ml, { onPlayerHit: _onHit, luFn: _luFn });
      return;
    }
  }

  /* ===== 上級30階ボス ミレウ 特技AI ===== */
  const _mireuCanUseSpecial = m.baseKind === "boss_mireu" && canUseMireuSpecial(m) &&
    !_plInvis && !_plPotHidden && m.turnAttacks < monEffectiveMaxAttacks(m);
  if (m.baseKind === "boss_mireu" && _moveOnly) {
    if (_mireuCanUseSpecial &&
        (m._hyperthermicBreathReady || m._spikeFlailReady || m._meteorReady || m._absoluteTerrorReady)) return;
    delete m._hyperthermicBreathReady;
    delete m._spikeFlailReady;
    delete m._meteorReady;
    delete m._absoluteTerrorReady;
  }
  if (_mireuCanUseSpecial) {
    if (_moveOnly) {
      if (_adjPl) {
        // 隣接時25%でスパイクフレイル
        if (m.alwaysUseSpecial || Math.random() < 0.25) {
          m._spikeFlailReady = true;
          return;
        }
      } else if (isMireuFarLine(m, dg, pl)) {
        // 遠距離直線上に50%でハイパーサーミックブレス
        if (m.alwaysUseSpecial || Math.random() < 0.50) {
          m._hyperthermicBreathReady = true;
          return;
        }
      }
      if (canSee) {
        // プレイヤーが視界内なら10%でメテオ
        if (canCastMeteor(m, dg) && !inMagicSealRoom(m.x, m.y, dg) && !inMagicSealRoom(pl.x, pl.y, dg)) {
          if (m.alwaysUseSpecial || Math.random() < 0.10) {
            m._meteorReady = true;
            return;
          }
        }
        // プレイヤーが視界内なら10%でアブソルートテラー
        if (m.alwaysUseSpecial || Math.random() < 0.10) {
          m._absoluteTerrorReady = true;
          return;
        }
      }
    }
    if (m._spikeFlailReady) {
      delete m._spikeFlailReady;
      m.turnAttacks++;
      mireuSpikeFlail(m, dg, pl, ml, opts, _onHit, _onMiss, _luFn);
      return;
    }
    if (m._hyperthermicBreathReady) {
      delete m._hyperthermicBreathReady;
      m.turnAttacks++;
      mireuHyperthermicBreath(m, dg, pl, ml, opts);
      return;
    }
    if (m._meteorReady) {
      delete m._meteorReady;
      if (castMeteor(m, dg, pl, ml)) {
        m.turnAttacks++;
        return;
      }
    }
    if (m._absoluteTerrorReady) {
      delete m._absoluteTerrorReady;
      m.turnAttacks++;
      mireuAbsoluteTerror(m, dg, pl, ml, opts);
      return;
    }
  } else if (m.baseKind === "boss_mireu" && _attackOnly) {
    delete m._hyperthermicBreathReady;
    delete m._spikeFlailReady;
    delete m._meteorReady;
    delete m._absoluteTerrorReady;
  }

  if (m.baseKind === "boss_kingbehinmos" && _moveOnly) delete m._kingDustStormReady;
  if (m.baseKind === "boss_kingbehinmos" && !m.sealed && !(m.attackSealTurns > 0) && !m.blind &&
      !(m.confusedTurns > 0) && !m.bewitched && !_plInvis && !_plPotHidden &&
      _adjPl && m.turnAttacks < monEffectiveMaxAttacks(m)) {
    if (_moveOnly) {
      if (Math.random() < MONSTER_SPECIAL_RATE.status) {
        m._kingDustStormReady = true;
        return;
      }
    }
    if (m._kingDustStormReady) {
      delete m._kingDustStormReady;
      m.turnAttacks++;
      kingDustStorm(m, dg, pl, ml, _onHit, _onMiss, _luFn);
      return;
    }
  }
  const _usesMeteorChance = m.baseKind === "boss_kingbehinmos" || m.subtype === "sleepingLion";
  if (_usesMeteorChance && _moveOnly) {
    delete m._kingMeteorReady;
    delete m._meteorReady;
    delete m._meteorRollDone;
  }
  if ((m.baseKind === "boss_kingbehinmos" || m.subtype === "sleepingLion") && !m.sealed &&
      !(m.attackSealTurns > 0) && !m.blind && !(m.confusedTurns > 0) && !m.bewitched &&
      canSee && !_plInvis && monsterPointDistance(m, pl.x, pl.y) <= 8 &&
      !inMagicSealRoom(m.x, m.y, dg) && !inMagicSealRoom(pl.x, pl.y, dg) &&
      canCastMeteor(m, dg)) {
    // 抽選に当たった場合、等速敵は移動せず攻撃フェーズで詠唱する。
    const _meteorReadyKey = m.baseKind === "boss_kingbehinmos" ? "_kingMeteorReady" : "_meteorReady";
    const _meteorChance = m.baseKind === "boss_kingbehinmos" ? 0.50 : 0.25;
    if (_moveOnly) {
      m._meteorRollDone = true;
      if (m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (m.alwaysUseSpecial || Math.random() < _meteorChance)) {
        m[_meteorReadyKey] = true;
        return;
      }
    }
    if (!_moveOnly && !m._meteorRollDone) {
      m._meteorRollDone = true;
      if (m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (m.alwaysUseSpecial || Math.random() < _meteorChance)) {
        m[_meteorReadyKey] = true;
      }
    }
    if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m) && m[_meteorReadyKey]) {
      delete m[_meteorReadyKey];
      delete m._meteorRollDone;
      if (castMeteor(m, dg, pl, ml)) {
        m.turnAttacks++;
        return;
      }
    }
  }
  /* 囮のペン（呪い）: フロア全敵が常にプレイヤーを認識して追跡（魔封じで無効） */
  if (!_plPotHidden && !inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some(pc => pc.kind === "decoy" && pc.cursed)) {
    m.aware = true;
    m.lastPx = pl.x;
    m.lastPy = pl.y;
  }
  /* 囮のペン（祝福）: フロア全敵に囮への認識を付与（魔封じで無効） */
  if (!m.aware && !inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some(pc => pc.kind === "decoy" && pc.blessed && !(pl.x === pc.x && pl.y === pc.y))) {
    m.aware = true;
  }

  /* 分身が隣接している場合は、特殊AIや詰まり脱出より先に分身を攻撃する。 */
  if (_cloneDecoy?.isPlayerClone && chebyshevDistance(m, _cloneDecoy) <= 1) {
    m._cloneCombatTurn = true;
    if (_moveOnly) return;
    if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
      m.turnAttacks++;
      attackPlayerClone(m, _cloneDecoy, dg, pl, ml, _luFn);
    }
    return;
  }

  /* ── itemMimic（アイテムモドキ）：出現時から偽アイテムとして待機 ── */
  if (m.subtype === "itemMimic") {
    ensureItemMimicFloorItems(dg);
    if (m.disguisedAsItem !== false) return;
  }

  /* ===== 壁歩き（ゴースト系）：壁を無視して接近。他モンスター・聖域は迂回 ===== */
  if (monEffectiveWallWalker(m) && !_plPotHidden) {
    /* 隣接していれば攻撃 */
    if (Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1) {
      if (_plOnSanc) return;
      if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        const _wwInWall = dg.map[m.y]?.[m.x] === T.WALL || dg.map[m.y]?.[m.x] === T.BWALL;
        monsterAttackPlayer(m, dg, pl, ml, d => _wwInWall
          ? `${m.name}が壁を突き抜けて攻撃！${d}ダメージ！`
          : `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
        return;
      }
      if (_moveOnly) return; /* moveOnlyフェーズ：隣接済みなので移動しない */
      /* 2回目以降は移動のみ → 経路探索へフォールスルー */
    }
    if (!_attackOnly && !_movementLocked) {
      /* 外周以外は通常壁・壊せる壁も含め通行可（他モンスターは bfsNext が迂回） */
      const _wwCan = (x, y) =>
        x > 0 && x < MW - 1 && y > 0 && y < MH - 1;
      const _wwOk = (nx, ny) =>
        _wwCan(nx, ny) &&
        !(nx === pl.x && ny === pl.y) &&
        !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, nx, ny)) &&
        !(!inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === nx && pc.y === ny));
      const _wn = bfsNext(
        dg.map, dg.monsters, m.x, m.y, pl.x, pl.y, m,
        40, dg.pentacles, false, _wwCan, true, dg.rooms, dg
      );
      if (_wn && _wwOk(_wn.x, _wn.y)) {
        m.x = _wn.x; m.y = _wn.y;
      } else {
        /* BFS失敗時：周囲8方向でプレイヤー距離が縮まる空きマスへ */
        const _oldD = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
        let _best = null, _bestD = _oldD;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = m.x + dx, ny = m.y + dy;
            if (!_wwOk(nx, ny)) continue;
            const d = Math.max(Math.abs(pl.x - nx), Math.abs(pl.y - ny));
            if (d < _bestD) { _bestD = d; _best = { x: nx, y: ny }; }
          }
        }
        if (_best) { m.x = _best.x; m.y = _best.y; }
      }
    }
    return;
  }

  /* ===== 壁掘り（岩砕き等）：覚醒時は壁を掘り進んでプレイヤーへ直進 ===== */
  if (m.wallDigger && m.aware) {
    if (Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1) {
      if (_plOnSanc) return;
      if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
        return;
      }
      if (_moveOnly) return;
    }
    if (!_attackOnly && !_movementLocked) {
      const _wddx = Math.sign(pl.x - m.x), _wddy = Math.sign(pl.y - m.y);
      if (_wddx !== 0 || _wddy !== 0) {
        const _wdnx = m.x + _wddx, _wdny = m.y + _wddy;
        if (_wdnx > 0 && _wdnx < MW - 1 && _wdny > 0 && _wdny < MH - 1 &&
            !(_wdnx === pl.x && _wdny === pl.y) &&
            !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _wdnx, _wdny)) &&
            !(!inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _wdnx && pc.y === _wdny))) {
          if (dg.map[_wdny][_wdnx] === T.WALL) {
            dg.map[_wdny][_wdnx] = T.FLOOR;
            ml.push(`${m.name}が壁を掘り進んだ！`);
          }
          if (dg.map[_wdny][_wdnx] !== T.BWALL) {
            m.x = _wdnx; m.y = _wdny;
          }
        }
      }
    }
    return;
  }

  /* ── わてり：水上以外では動けない（干上がり状態） ── */
  if (m.waterOnly) {
    const _wtOnWater = dg.map[m.y]?.[m.x] === T.WATER || dg.springs?.some(s => s.x === m.x && s.y === m.y);
    if (!_wtOnWater) {
      /* 水の外に出た：完全に無力化（攻撃・移動不可） */
      if (!m._waterlessWarned) {
        m._waterlessWarned = true;
        ml.push(`${m.name}は水の外では動けない！`);
      }
      return;
    }
    m._waterlessWarned = false;
  }

  /* Lv3のフロア追尾ブレスは未認識でも発射でき、発射時にこちらを認識する。 */
  const _floorBreathLevel = m.monLevel || 1;
  const _canUseFloorBreath = (m.baseKind === "dragon" || m.baseKind === "icedragon") &&
    _floorBreathLevel >= 3 && !m.sealed &&
    Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) >= 2 && !_plOnBlessedSanc;
  if (_canUseFloorBreath && !m.aware && (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.floor)) {
    m.aware = true;
    m.lastPx = pl.x;
    m.lastPy = pl.y;
    m._rangedAttackThisTurn = true;
    if (_moveOnly) {
      return;
    }
  }

  if (m.aware) {
    /* ── 夢喰い：睡眠中のプレイヤーを倍打撃＋吸収。いなければ眠った敵を起こして自身を回復 ── */
    if (m.subtype === "dreamEater") {
      const _hadDreamEaterReservation = !!(m._dreamEaterStrikeReady || m._dreamEaterTargetId);
      if (m.sealed || inMagicSealRoom(m.x, m.y, dg)) {
        delete m._dreamEaterStrikeReady;
        delete m._dreamEaterTargetId;
      } else {
        const _dePlayerAdj = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
        const _dePlayerSleep = _dePlayerAdj && (pl.sleepTurns || 0) > 0 && !_plOnSanc;
        if (_dePlayerSleep && m.turnAttacks < monEffectiveMaxAttacks(m)) {
          if (_moveOnly) {
            m._dreamEaterStrikeReady = true;
            delete m._dreamEaterTargetId;
            return;
          }
          delete m._dreamEaterStrikeReady;
          delete m._dreamEaterTargetId;
          m.turnAttacks++;
          dreamEaterStrike(m, dg, pl, ml, _onHit, _onMiss, _luFn);
          return;
        }
        const _deTarget = findDreamEaterTarget(m, dg);
        if (_deTarget && m.turnAttacks < monEffectiveMaxAttacks(m)) {
          if (_moveOnly) {
            m._dreamEaterTargetId = _deTarget.id;
            delete m._dreamEaterStrikeReady;
            return;
          }
          delete m._dreamEaterStrikeReady;
          delete m._dreamEaterTargetId;
          m.turnAttacks++;
          dreamEaterWakeTarget(m, dg, ml);
          return;
        }
        delete m._dreamEaterStrikeReady;
        delete m._dreamEaterTargetId;
        if (!_moveOnly && _hadDreamEaterReservation && m.turnAttacks < monEffectiveMaxAttacks(m)) {
          consumeFailedMonsterSpecial(m, ml, "が夢を食べようとしたが、眠っている相手がいなかった！");
          return;
        }
      }
    }

    /* ── grabber（からめ鬼等）：静止型 ─ 移動コードより先に処理して即return ── */
    if (isStationaryGrabber(m)) {
      if (Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && canSee) {
        let _justCaptured = false;
        if (!m.sealed && !pl.capturedBy && !_plOnSanc && (_moveOnly || m.turnAttacks < monEffectiveMaxAttacks(m)) && !isStatusImmune(pl, ml)) {
          if (consumeBarrier(pl, ml)) {
            if (_moveOnly) opts.consumeMoveAction?.();
            else m.turnAttacks++;
            return;
          }
          pl.capturedBy = m.id;
          _justCaptured = true;
          ml.push(`${m.name}に絡め取られた！倒さなければ逃げられない！`);
          interruptPlayerSleep(pl, ml);
          weakenOrClearParalysis(pl, ml);
          if (_moveOnly) opts.consumeMoveAction?.();
          else m.turnAttacks++;
        }
        if (!_justCaptured && !_plOnSanc) {
          if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
            m.turnAttacks++;
            monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
          }
        }
      }
      return; /* からめ鬼は絶対に移動しない（スワップも finally で差し戻し） */
    }

    /* ── giantEel（巨大ウナギ等）：隣接時にプレイヤーを拘束する ── */
    if (m.subtype === "giantEel" && Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && canSee) {
      let _justBound = false;
      if (!m.sealed && !pl.capturedBy && !_plOnSanc && (_moveOnly || m.turnAttacks < monEffectiveMaxAttacks(m)) && !isStatusImmune(pl, ml)) {
        if (consumeBarrier(pl, ml)) {
          if (_moveOnly) opts.consumeMoveAction?.();
          else m.turnAttacks++;
          return;
        }
        pl.capturedBy = m.id;
        _justBound = true;
        ml.push(`${m.name}に締め付けられた！倒さなければ逃げられない！`);
        interruptPlayerSleep(pl, ml);
        weakenOrClearParalysis(pl, ml);
        if (_moveOnly) opts.consumeMoveAction?.();
        else m.turnAttacks++;
      }
      if (!_justBound && (pl.capturedBy === m.id || m.sealed || (pl.statusImmune || 0) > 0 || (pl.capturedBy && pl.capturedBy !== m.id)) && !_plOnSanc && !_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      }
      return;
    }

    /* ── seaDevil（うみのあくま等）：1回の行動で3回の近接攻撃 ── */
    if (m.subtype === "seaDevil" && _adjPl && !_plInvis) {
      if (_moveOnly || _plOnSanc) return;
      m.turnAttacks = m.turnAttacks || 0;
      const _seaAttackLimit = monEffectiveMaxAttacks(m);
      if (m.turnAttacks >= _seaAttackLimit) return;
      /* 攻撃封印中は通常の封印済み攻撃1回分だけ消費する。 */
      if (isAttackSealed(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
        return;
      }
      while (m.turnAttacks < _seaAttackLimit && m.hp > 0 && pl.hp > 0) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      }
      return;
    }

    /* ===== 囮のペン（通常・祝福）・分身: 特技含む全行動を囮に誘導 ===== */
    /* プレイヤーが魔方陣の上にいる場合は通常行動（下の special handlers に委ねる） */
    {
      const _decoyPc = _cloneDecoy || dg.pentacles?.find(pc => pc.kind === "decoy" && !pc.cursed);
      if (_decoyPc && !(pl.x === _decoyPc.x && pl.y === _decoyPc.y)) {
        const _decoyRoom = findRoom(rooms, _decoyPc.x, _decoyPc.y);
        const _affByDecoy = _decoyPc.isPlayerClone
          ? true /* 分身は認識できる敵からの優先対象 */
          : _decoyPc.blessed
          ? true /* 祝福: フロア全体 */
          : (_decoyRoom !== null && _monRoom !== null &&
             _decoyRoom.x === _monRoom.x && _decoyRoom.y === _monRoom.y);
        if (_affByDecoy) {
          /* 既に囮の上に陣取り中 */
          if (m.x === _decoyPc.x && m.y === _decoyPc.y) {
            if (!_moveOnly) {
              const _nearMon = dg.monsters.find(o =>
                o !== m && Math.abs(o.x - m.x) <= 1 && Math.abs(o.y - m.y) <= 1
              );
              if (_nearMon && m.turnAttacks < monEffectiveMaxAttacks(m)) {
                m.turnAttacks++;
                const rawDmg = monScaleOutgoingDamage(m, Math.max(1, m.atk - Math.floor((_nearMon.def || 0) / 2)));
                const res = applyDamageToMonster(_nearMon, rawDmg, {
                  isPhysical: true,
                  skipBarrier: true,
                  attacker: m,
                  dungeon: dg,
                  player: pl,
                  messages: ml,
                  killIfDead: true,
                  awardExpToPlayer: true,
                });
                if (!res.blocked) {
                  ml.push(`${m.name}が${_nearMon.name}を攻撃！${res.damage}ダメージ！`);
                }
              }
            }
            return; /* 陣取り中は動かない */
          }
          /* attackOnlyフェーズ: moveOnlyでBFS成功済みの場合のみ囮へのロジックを維持 */
          /* BFS失敗（_decoyLuredOkなし）なら通常AIにフォールスルーしてプレイヤーを攻撃 */
          if (_attackOnly) {
            if (m._decoyLuredOk) {
              delete m._decoyLuredOk;
              const _adjDist = Math.max(Math.abs(m.x - _decoyPc.x), Math.abs(m.y - _decoyPc.y));
              if (_adjDist <= 1 && m.turnAttacks < monEffectiveMaxAttacks(m)) {
                const _adjOccup = dg.monsters.find(o =>
                  o !== m && o.x === _decoyPc.x && o.y === _decoyPc.y
                );
                if (_adjOccup) {
                  m.turnAttacks++;
                  const rawDmg = monScaleOutgoingDamage(m, Math.max(1, m.atk - Math.floor((_adjOccup.def || 0) / 2)));
                  const res = applyDamageToMonster(_adjOccup, rawDmg, {
                    isPhysical: true,
                    skipBarrier: true,
                    attacker: m,
                    dungeon: dg,
                    player: pl,
                    messages: ml,
                    killIfDead: true,
                    awardExpToPlayer: true,
                  });
                  if (!res.blocked) {
                    ml.push(`${m.name}が${_adjOccup.name}を攻撃！${res.damage}ダメージ！`);
                  }
                }
              }
              return; /* 囮に誘導中: 特技ハンドラに落ちないよう return */
            }
            return; /* BFS失敗でも attackOnly ではプレイヤーを攻撃しない（彷徨い中） */
          }
          /* moveOnly/通常フェーズ: BFSで囮に向かって移動（特技ハンドラをスキップ） */
          /* 祝福版はフロア全体が対象なので maxDist を大きくする */
          const _decoyMaxDist = _decoyPc.blessed ? 120 : 40;
          m._decoyLuredOk = false; /* BFS前にリセット */
          /* プレイヤー・他モンスターを障害物扱いにして迂回路を探す */
          const _decoyTileFilter = (x, y) =>
            (x === pl.x && y === pl.y) ? false : canEnter(map, x, y, _effFloat, dg, monEffectiveWaterWalker(m));
          const _dn = bfsNext(map, dg.monsters, m.x, m.y, _decoyPc.x, _decoyPc.y, m, _decoyMaxDist, dg.pentacles, _effFloat, _decoyTileFilter, true, dg.rooms, dg);
          if (_dn) {
            /* BFS到達成功か最近傍タイルへの第一歩（到達不可の場合）を取得 */
            m._decoyLuredOk = true; /* 次のattackOnlyフェーズでも囮ロジック維持 */
            /* BFS次ステップがプレイヤー位置: 通常攻撃して重なりを防ぐ */
            if (_dn.x === pl.x && _dn.y === pl.y) {
              if (!_moveOnly && !_plOnSanc &&
                  m.turnAttacks < monEffectiveMaxAttacks(m)) {
                m.turnAttacks++;
                m.dir = { x: _dn.x - m.x, y: _dn.y - m.y };
                monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
              }
              return;
            }
            const _occup = dg.monsters.find(o => o !== m && monsterOccupiesCell(o, _dn.x, _dn.y));
            if (_occup && !_moveOnly) {
              /* 次マスに別の敵: 囮の争奪戦 */
              const rawDmg = monScaleOutgoingDamage(m, Math.max(1, m.atk - Math.floor((_occup.def || 0) / 2)));
              const res = applyDamageToMonster(_occup, rawDmg, {
                isPhysical: true,
                skipBarrier: true,
                attacker: m,
                dungeon: dg,
                player: pl,
                messages: ml,
                killIfDead: true,
                awardExpToPlayer: true,
              });
              if (!res.blocked) {
                ml.push(`${m.name}が${_occup.name}を攻撃！${res.damage}ダメージ！`);
              }
            } else if (!_occup && !_movementLocked) {
              m.dir = { x: _dn.x - m.x, y: _dn.y - m.y };
              m.x = _dn.x; m.y = _dn.y;
              m.aware = true;
            }
            return;
          }
          return; /* BFS経路なし: プレイヤーへの移動・攻撃なし（その場に留まる） */
        }
      }
    }

    /* ── itemThrower（ひょい河童系）：床のアイテムを拾い、一直線上から投げる ── */
    if (m.subtype === "itemThrower" && !m.sealed && m.aware && !_plInvis) {
      const _itAdj = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
      const _itDx = pl.x - m.x, _itDy = pl.y - m.y;
      const _itDist = Math.max(Math.abs(_itDx), Math.abs(_itDy));
      const _itLine = _itDx === 0 || _itDy === 0 || Math.abs(_itDx) === Math.abs(_itDy);
      const _itRange = itemThrowerRange(m);
      if (!_moveOnly && m._itemThrowerPickedThisTurn) {
        delete m._itemThrowerPickedThisTurn;
        return;
      }
      if (m.carriedItem) {
        /* 投げられる条件が整ったら、移動フェーズではその場に留まる。 */
        if (_moveOnly && !_itAdj && _itLine && _itDist >= 2 && _itDist <= _itRange && m.turnAttacks < monEffectiveMaxAttacks(m)) return;
        if (!_moveOnly && !_itAdj && _itLine && _itDist >= 2 && _itDist <= _itRange && m.turnAttacks < monEffectiveMaxAttacks(m) && !_plOnBlessedSanc) {
          m.turnAttacks++;
          monsterThrowCarriedItem(m, dg, pl, ml, _luFn, _onHit, opts);
          return;
        }
      } else if (!_itAdj && !_attackOnly) {
        const _itTarget = itemThrowerTarget(m, dg);
        if (_itTarget && _itTarget.x === m.x && _itTarget.y === m.y) {
          dg.items = dg.items.filter(i => i !== _itTarget);
          delete _itTarget.x;
          delete _itTarget.y;
          clearDimensionalVaultItemCounter(_itTarget);
          m.carriedItem = _itTarget;
          m._itemThrowerPickedThisTurn = true;
          ml.push(`${m.name}が${resolveItemName(_itTarget)}を拾った！`);
          return;
        }
        if (_itTarget && !_movementLocked) {
          const _itNext = bfsNext(map, [], m.x, m.y, _itTarget.x, _itTarget.y, m, 40, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
          if (_itNext && !(_itNext.x === pl.x && _itNext.y === pl.y) &&
              !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _itNext.x, _itNext.y))) {
            m.dir = { x: _itNext.x - m.x, y: _itNext.y - m.y };
            m.x = _itNext.x; m.y = _itNext.y;
            return;
          }
        }
      }
    }

    if (_moveOnly && m.subtype === "hauntedWillow" && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
      const room = findRoom(dg.rooms, m.x, m.y);
      const sameRoom = !!room && findRoom(dg.rooms, pl.x, pl.y) === room;
      const adjacent = monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1);
      if (adjacent && !_plOnSanc && !_plOnBlessedSanc && Math.random() < MONSTER_SPECIAL_RATE.status) {
        m._willowAttackType = "branch";
        m._rangedAttackThisTurn = true;
        return;
      }
      if (sameRoom && !_plOnBlessedSanc && _giantSightline && Math.random() < MONSTER_SPECIAL_RATE.room) {
        m._willowAttackType = "gale";
        m._rangedAttackThisTurn = true;
        return;
      }
    }

    /* 囮の経路が開いている間は、予約済み／先行分岐の遠距離特技も
       プレイヤーへ向けて実行しない。囮判定より先に走るボス特技との混線を防ぐ。 */
    const _recognizedDecoy = recognizedDecoyForMonster(m, dg, pl);
    if (_recognizedDecoy && hasOpenDecoyPath(m, dg, pl, _recognizedDecoy, _effFloat)) {
      delete m._rangedAttackThisTurn;
      return;
    }

    /* ── ranged special attacks ── */
    /* moveOnlyフェーズ：ランダムで攻撃か移動かを決定。攻撃の場合は移動せずreturn */
    if (_moveOnly && m.subtype === "potionhealer") {
      delete m._potionHealerTarget;
      delete m._potionHealerAttempted;
      delete m._rangedAttackThisTurn;
      if (hasMonsterProjectileAmmo(m) && m.aware && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        const target = findPotionHealerTarget(m, dg, pl);
        if (target && (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.heal)) {
          m._potionHealerTarget = target.target;
          m._potionHealerAttempted = true;
          m._rangedAttackThisTurn = true;
          return;
        }
      }
    }

    if (_moveOnly && canSee) {
      const _radx = pl.x - m.x, _rady = pl.y - m.y;
      const _rLen = Math.max(Math.abs(_radx), Math.abs(_rady));
      const _rLine = _radx === 0 || _rady === 0 || Math.abs(_radx) === Math.abs(_rady);
      const _rAtks = m.turnAttacks < monEffectiveMaxAttacks(m);
      const _archerRdy = m.subtype === "archer" && hasMonsterProjectileAmmo(m) && !m.sealed && _rLine && _rLen >= 1 && _rLen <= 10 && _rAtks;
      const _stLvlR = m.monLevel || 1;
      const _stRangeR = _stLvlR >= 3 ? 10 : _stLvlR >= 2 ? 5 : 3;
      const _stoneRdy = m.subtype === "stonethrow" && hasMonsterProjectileAmmo(m) && !m.sealed && _rAtks && Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) <= _stRangeR;
      const _wandRdy = m.subtype === "wanduser" && !m.sealed && _rLine && _rLen >= 1 && _rLen <= 10 && opts.monsterWandFn && _rAtks;
      const _hypnotistRdy = m.subtype === "hypnotist" && !m.sealed && _rAtks &&
        canHypnotistUse(m, pl, { canSee, plOnSanc: _plOnSanc, plOnBlessedSanc: _plOnBlessedSanc });
      const _petalRdy = m.subtype === "dangerousPetal" && !m.sealed && _rAtks &&
        canDangerousPetalUse(m, pl, {
          canSee, sameRoom: _sameRoom, plOnSanc: _plOnSanc, plOnBlessedSanc: _plOnBlessedSanc, dg,
        });
      const _waterFlowerRdy = m.subtype === "waterFlower" && !m.sealed && _sameRoom && _rAtks;
      const _dfLvl0 = m.monLevel || 1;
      const _korgonBreathOrigin = m.baseKind === "boss_korgon" ? dragonBreathOrigin(m, pl) : null;
      const _dragonRdy0 = (m.baseKind === "dragon" || m.baseKind === "im_boss_salamander" || m.baseKind === "boss_korgon") && !m.sealed && _rAtks &&
        (m.baseKind === "boss_korgon"
          ? !!_korgonBreathOrigin
          : _rLen >= 2 && (m.baseKind === "im_boss_salamander" ? (canSee && _rLine) : (_dfLvl0 >= 3 ? true : _dfLvl0 >= 2 ? _sameRoom : _rLine)));
      const _ttRdy0 = m.subtype === "trapthrower" && !m.sealed && _rAtks && opts.fireTrapFn &&
        Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) === 1;
      const _mtLvl0 = m.monLevel || 1;
      const _mtRange0 = _mtLvl0 >= 3 ? 10 : _mtLvl0 >= 2 ? 5 : 3;
      const _mtRdy0 = m.subtype === "monsterthrow" && !m.sealed && _rAtks &&
        Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) <= _mtRange0;
      const _chargerRdy = m.subtype === "charger" && !m.sealed && _rAtks && _rLine && _rLen >= 2 &&
        canMonsterChargeFirstStep(m, dg, pl, Math.sign(_radx), Math.sign(_rady));
      /* わてり：水鉄砲 */
      const _wgRdy = m.subtype === "watergunner" && !m.sealed && _rLine && _rLen >= 1 && _rLen <= 8 && _rAtks;
      const _ptRange0 = potionThrowRange(m, dg, pl);
      const _ptRdy0 = m.subtype === "potionthrow" && hasMonsterProjectileAmmo(m) && !m.sealed && _rAtks && canSee && _rLine && Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) <= _ptRange0;
      const _potRaiderLevel0 = m.monLevel || 1;
      const _potRaiderRdy0 = m.subtype === "potRaider" && _potRaiderLevel0 >= 2 && !m.sealed && potRaiderStockLeft(m) > 0 &&
        !_plOnBlessedSanc && _rAtks && canSee &&
        ((_potRaiderLevel0 === 2 && _rLine && _rLen >= 2 && _rLen <= 3) ||
         (_potRaiderLevel0 >= 3 && _rLen >= 2 && _rLen <= 4));
      const _iceDragonRdy0 = m.baseKind === "icedragon" && !m.sealed && _rAtks && _rLen >= 2 &&
        ((m.monLevel || 1) >= 3 ? true : (m.monLevel || 1) >= 2 ? _sameRoom : _rLine);
      const _dragonBreathRdy = _dragonRdy0 || _iceDragonRdy0;
      const _specialRate = _dragonBreathRdy ? dragonBreathSpecialRate(m) : rangedSpecialRate(m, pl);
      const _itempusherLvl0 = m.monLevel || 1;
      const _itempusherRdy = m.subtype === "itempusher" && _itempusherLvl0 >= 3 && !m.sealed &&
        !_plOnBlessedSanc && _rAtks && _rLine && _rLen >= 2 && _rLen <= 10;
      const _guardDarkRdy0 = m.type === "guard" && !m.sealed && _rAtks && (_radx === 0 || _rady === 0) && _rLen >= 2 && _rLen <= 8;
      const _darkBulletRdy0 = m.baseKind === "boss_darkbullet" && !m.sealed && _rAtks && _rLine && _rLen >= 2 && _rLen <= 10;
      const _armorBreathRdy0 = m.subtype === "armorbreath" && !m.sealed &&
        !inMagicSealRoom(m.x, m.y, dg) && _rAtks && armorBreathTargets(m, dg).length > 0;
      const _diamondWeaponRdy0 = m.subtype === "diamondweapon" && !m.sealed &&
        !inMagicSealRoom(m.x, m.y, dg) && _rAtks && diamondWeaponTargets(m, dg).length > 0;
      if ((_archerRdy || _stoneRdy || _wandRdy || _hypnotistRdy || _petalRdy || _waterFlowerRdy || _dragonRdy0 || _ttRdy0 || _mtRdy0 || _chargerRdy || _wgRdy || _ptRdy0 || _potRaiderRdy0 || _iceDragonRdy0 || _itempusherRdy || _guardDarkRdy0 || _darkBulletRdy0 || _armorBreathRdy0 || _diamondWeaponRdy0) && (m.baseKind === "boss_darkbullet" || m.alwaysUseSpecial || Math.random() < _specialRate)) {
        m._rangedAttackThisTurn = true;
        return; /* 攻撃ターンと決定→移動しない。attackOnlyフェーズで攻撃する */
      }
      /* defhalf：同部屋で15%防御半減魔法を予約（移動せず攻撃フェーズで発動） */
      if (m.subtype === "defhalf" && !m.sealed && _sameRoom && _rAtks && Math.random() < MONSTER_SPECIAL_RATE.defDown) {
        m._defHalfMagicReady = true;
        return;
      }
      /* pentaclePainter：同部屋で25%魔方陣描画を予約（足元の状態に関係なく同じ確率で試行） */
      if (m.subtype === "pentaclePainter" && !m.sealed && _sameRoom && _rAtks && Math.random() < 0.25) {
        m._pentacleDrawReady = true;
        return;
      }
      /* ものまね師：実行可能特技があれば予約して移動しない（プレイヤー非隣接でも攻撃フェーズで発動） */
      if (m.subtype === "mimic" && !m.sealed && _rAtks) {
        if (tryReserveMimicSkill(m, dg, pl, opts, {
          canSee,
          plOnSanc: _plOnSanc,
          plOnBlessedSanc: _plOnBlessedSanc,
          sameRoom: _sameRoom,
        })) return;
      }
    }
    /* Lv3のフロアブレス：視界外でも10%で発射を予約 */
    if (_moveOnly && m.aware && !canSee && (m.baseKind === "dragon" || m.baseKind === "icedragon") && !m.sealed && (m.monLevel || 1) >= 3) {
      const _dfDist3 = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
      if (_dfDist3 >= 2 && m.turnAttacks < monEffectiveMaxAttacks(m) && (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.floor)) {
        m._rangedAttackThisTurn = true;
        return;
      }
    }

    if (!_moveOnly && m.subtype === "hauntedWillow" && m._willowAttackType) {
      const action = m._willowAttackType;
      delete m._willowAttackType;
      delete m._rangedAttackThisTurn;
      const room = findRoom(dg.rooms, m.x, m.y);
      if (!m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m) && action === "branch" && !_plOnSanc && !_plOnBlessedSanc && monsterCanInteractAtRange(m, dg, pl.x, pl.y, 1)) {
        m.turnAttacks++;
        const bounds = monsterBounds(m);
        const nearX = Math.max(bounds.x, Math.min(pl.x, bounds.x + bounds.width - 1));
        const nearY = Math.max(bounds.y, Math.min(pl.y, bounds.y + bounds.height - 1));
        let shoveX = Math.sign(pl.x - nearX), shoveY = Math.sign(pl.y - nearY);
        if (shoveX === 0 && shoveY === 0) { shoveX = Math.sign(pl.x - (m.x + 0.5)); shoveY = Math.sign(pl.y - (m.y + 0.5)); }
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の枝払い！${d}ダメージ！`, {
          onPlayerHit: damage => {
            _onHit?.(damage, m);
            if (pl.hp <= 0) return;
            const fromX = pl.x, fromY = pl.y;
            pushEntity(dg, pl.x, pl.y, shoveX, shoveY, 1, ml, "player", pl, pl, _luFn, 0, m);
            if (pl.x === fromX && pl.y === fromY) return;
            // 押し出しアニメーションはpushEntityが1回だけ発行する。
            const landingTrap = (dg.traps || []).find(trap => trap.x === pl.x && trap.y === pl.y);
            if (landingTrap) opts.fireTrapFn?.(landingTrap, pl, dg, ml);
          },
          onPlayerMiss: _onMiss,
          luFn: _luFn,
        });
        return;
      }
      if (!m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m) && action === "gale" && room && findRoom(dg.rooms, pl.x, pl.y) === room && _giantSightline) {
        m.turnAttacks++;
        ml.push(`${m.name}が烈風を巻き起こした！`);
        if (_plOnBlessedSanc) {
          ml.push(`祝福された聖域の加護が${m.name}の烈風を防いだ！`);
        } else {
          monsterAttackPlayer(m, dg, pl, ml, d => `烈風が${plName(pl)}を襲う！${d}ダメージ！`, { ranged: true, onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
        }
        for (const victim of [...dg.monsters]) {
          if (victim === m || victim.hp <= 0 || victim.disguisedAsItem || !dg.monsters.includes(victim) || findRoom(dg.rooms, victim.x, victim.y) !== room) continue;
          const rawDamage = monScaleOutgoingDamage(m, Math.max(1, calcAtkDefDmg(m.atk, victim.def || 0, { defWeight: 1, variance: false }) + rng(-1, 1)));
          const res = applyDamageToMonster(victim, rawDamage, {
            isPhysical: true,
            attacker: m,
            dungeon: dg,
            player: pl,
            messages: ml,
            killIfDead: true,
            luFn: _luFn || null,
          });
          if (!res.blocked) {
            ml.push(`烈風が${victim.name}を襲う！${res.damage}ダメージ！`);
          }
        }
        return;
      }
    }

    if (!_moveOnly && m.subtype === "potionhealer" && m._potionHealerAttempted) {
      const preferredTarget = m._potionHealerTarget;
      delete m._potionHealerTarget;
      delete m._potionHealerAttempted;
      delete m._rangedAttackThisTurn;
      if (m.sealed || m.turnAttacks >= monEffectiveMaxAttacks(m)) return;
      if (hasMonsterProjectileAmmo(m)) {
        const healTarget = findPotionHealerTarget(m, dg, pl, preferredTarget) || findPotionHealerTarget(m, dg, pl);
        if (!healTarget) {
          consumeFailedMonsterSpecial(m, ml, "は回復薬を投げようとしたが、回復できる味方がいなかった！");
          return;
        }
        m.turnAttacks++;
        const level = m.monLevel || 1;
        const potion = level >= 3
          ? { name: "超回復薬", effect: "superheal", value: 100, tile: 17 }
          : level >= 2
            ? { name: "大回復薬", effect: "heal_big", value: 60, tile: 17 }
            : { name: "回復薬", effect: "heal", value: 30, tile: 16 };
        monsterThrowPotion(m, dg, pl, ml, opts.bbFn, opts.fireTrapFn, {
          target: healTarget.target,
          aim: healTarget.aim,
          potion,
          wind: false,
          color: "#7bff96",
        });
        return;
      }
    }

    if (!_moveOnly && canSee) {
      const adx = pl.x - m.x, ady = pl.y - m.y;
      const lineLen = Math.max(Math.abs(adx), Math.abs(ady));
      const inLine = adx === 0 || ady === 0 || Math.abs(adx) === Math.abs(ady);
      const _rdy = m._rangedAttackThisTurn;
      if (_rdy) {
        delete m._rangedAttackThisTurn;
        _rangedAttackReady = true;
      }

      if (m.subtype === "armorbreath" && !m.sealed && _rangedAttackReady &&
          !inMagicSealRoom(m.x, m.y, dg) && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        if (useArmorBreath(m, dg, ml)) return;
      }

      if (m.subtype === "diamondweapon" && !m.sealed && _rangedAttackReady &&
          !inMagicSealRoom(m.x, m.y, dg) && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        if (useDiamondWeapon(m, dg, ml)) return;
      }

      /* ── ものまね師：隣接キャラの特技を模倣（moveOnly 予約があれば再抽選なし） ── */
      if (m.subtype === "mimic" && !m.sealed) {
        if (tryMimicAdjacentSkill(m, dg, pl, ml, opts, {
          moveOnly: false,
          canSee,
          plOnBlessedSanc: _plOnBlessedSanc,
          sameRoom: _sameRoom,
          forceReady: !!m._mimicReady,
          preferredSourceId: m._mimicSourceId,
          plOnSanc: _plOnSanc,
        })) return;
      }

      /* ── charger（突進角獣等）：一直線上で突進攻撃（移動フェーズで予約済み） ── */
      if (m.subtype === "charger" && !m.sealed && _rdy && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        const _chAdx = pl.x - m.x, _chAdy = pl.y - m.y;
        const _chDist = Math.max(Math.abs(_chAdx), Math.abs(_chAdy));
        const _chLine = _chAdx === 0 || _chAdy === 0 || Math.abs(_chAdx) === Math.abs(_chAdy);
        if (_chLine && _chDist >= 2) {
          performMonsterChargeRush(m, dg, pl, ml, {
            dx: Math.sign(_chAdx),
            dy: Math.sign(_chAdy),
            plOnSanc: _plOnSanc,
            consumeTurnAttackOnEmpty: false,
            playerHitMsg: d => `${m.name}が突進して攻撃！${d}ダメージ！`,
            onHit: _onHit,
            onMiss: _onMiss,
            luFn: _luFn,
          });
          return;
        }
      }

      if (m.subtype === "archer" && hasMonsterProjectileAmmo(m) && !m.sealed && !_plOnBlessedSanc && inLine && lineLen >= 1 && lineLen <= 10 && m.turnAttacks < monEffectiveMaxAttacks(m) && (_rdy || m.alwaysUseSpecial || Math.random() < 0.5)) {
        m.turnAttacks++;
        monsterShootArrow(m, dg, pl, ml, opts);
        return;
      }

      /* ── watergunner（わてり等）：一直線上で水鉄砲攻撃 ── */
      if (m.subtype === "watergunner" && !m.sealed && !_plOnBlessedSanc && inLine && lineLen >= 1 && lineLen <= 8 && m.turnAttacks < monEffectiveMaxAttacks(m) && (_rdy || m.alwaysUseSpecial || Math.random() < 0.5)) {
        m.turnAttacks++;
        monsterShootWaterGun(m, dg, pl, ml, _luFn);
        return;
      }

      if (m.subtype === "stonethrow" && hasMonsterProjectileAmmo(m) && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        const _stLvl = m.monLevel || 1;
        const _stRange = _stLvl >= 3 ? 10 : _stLvl >= 2 ? 5 : 3;
        const _stDist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
        if (_stDist <= _stRange && !_plOnBlessedSanc && (_rdy || m.alwaysUseSpecial || Math.random() < 0.5)) {
          m.turnAttacks++;
          monsterThrowStone(m, dg, pl, ml, opts);
          return;
        }
      }

      if (m.subtype === "trapthrower" && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m) && opts.fireTrapFn &&
          Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) === 1) {
        const _ttLvl = m.monLevel || 1;
        const _ttRange = _ttLvl >= 3 ? 10 : _ttLvl >= 2 ? 5 : 3;
        /* 範囲内の発見済み罠を収集し、プレイヤーから遠い順に並べる（近すぎる罠は除外） */
        const _ttCands = (dg.traps || []).filter(t =>
          t.revealed && !(t.effect === "spin" && t.permanent) &&
          Math.max(Math.abs(t.x - m.x), Math.abs(t.y - m.y)) <= _ttRange &&
          Math.max(Math.abs(t.x - pl.x), Math.abs(t.y - pl.y)) >= 2
        ).sort((a, b) =>
          Math.max(Math.abs(b.x - pl.x), Math.abs(b.y - pl.y)) -
          Math.max(Math.abs(a.x - pl.x), Math.abs(a.y - pl.y))
        );
        if (!_plOnSanc && !_plOnBlessedSanc && (_rdy || m.alwaysUseSpecial || Math.random() < 0.5)) {
          const _ttTrap = _ttCands[0];
          if (!_ttTrap) {
            consumeFailedMonsterSpecial(m, ml, "は投げ込む罠を探したが、見つからなかった！");
            return;
          }
          m.turnAttacks++;
          if (hasGravityPentacle(dg, pl.x, pl.y)) {
            ml.push("重力の魔方陣の力で投げ飛ばしが無効になった！");
            return;
          }
          if (hasRingEffect(pl, "core_ring")) {
            ml.push(`${m.name}が${plName(pl)}を${_ttTrap.name}に投げようとしたが、体幹の指輪で踏ん張って動かなかった！`);
            return;
          }
          if (consumeBarrier(pl, ml)) return;
          const _throwFromX = pl.x, _throwFromY = pl.y;
          pl.x = _ttTrap.x; pl.y = _ttTrap.y;
          pushPlayerKnockbackAnim(_throwFromX, _throwFromY, pl.x, pl.y);
          ml.push(`${m.name}が${plName(pl)}を${_ttTrap.name}に向かって放り投げた！`);
          if ((pl.immobileTurns || 0) > 0) { pl.immobileTurns = 0; ml.push("吹き飛ばされて移動封じが解けた！"); }
          opts.fireTrapFn(_ttTrap, pl, dg, ml);
          return;
        }
      }

      if (m.subtype === "potionthrow" && hasMonsterProjectileAmmo(m) && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        const _ptRange = potionThrowRange(m, dg, pl);
        const _ptDist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
        const _ptStraight = adx === 0 || ady === 0 || Math.abs(adx) === Math.abs(ady);
        if (_ptStraight && _ptDist <= _ptRange && canSee && !_plOnBlessedSanc && (_rdy || m.alwaysUseSpecial || Math.random() < 0.5)) {
          m.turnAttacks++;
          monsterThrowPotion(m, dg, pl, ml, opts.bbFn, opts.fireTrapFn);
          return;
        }
      }

      /* ── 警備員：縦・横の直線上で暗闇の薬投げ ── */
      if (m.type === "guard" && !m.sealed && !_plOnBlessedSanc && (adx === 0 || ady === 0) && lineLen >= 2 && lineLen <= 8 && m.turnAttacks < monEffectiveMaxAttacks(m) && (_rdy || m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.status)) {
        m.turnAttacks++;
        monsterThrowPotion(m, dg, pl, ml, opts.bbFn, opts.fireTrapFn, {
          potion: { name: "暗闇の薬", effect: "darkness", value: 20, tile: 16 },
          message: `${m.name}が暗闇の薬を投げた！`,
          color: "#334466",
        });
        return;
      }

      if (m.subtype === "monsterthrow" && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        const _mtLvl = m.monLevel || 1;
        const _mtRange = _mtLvl >= 3 ? 10 : _mtLvl >= 2 ? 5 : 3;
        const _mtDist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
        if (_mtDist <= _mtRange) {
          const _adjMons = dg.monsters.filter(o => o !== m && !o.forcedMoveImmune && !o.disguisedAsItem && monsterBodySize(o) <= 1 &&
            !(!monEffectiveMagicImmune(o) && hasGravityPentacle(dg, o.x, o.y)) &&
            Math.max(Math.abs(o.x - m.x), Math.abs(o.y - m.y)) === 1);
          const _adjPl = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]
            .map(([ddx, ddy]) => ({ x: pl.x + ddx, y: pl.y + ddy }))
            .filter(({ x, y }) => isWalkable(dg.map, x, y, dg) &&
              !dg.monsters.some(o => monsterOccupiesCell(o, x, y)));
          if (!_plOnBlessedSanc && (_rdy || m.alwaysUseSpecial || Math.random() < 0.5)) {
            if (_adjMons.length === 0 || _adjPl.length === 0) {
              consumeFailedMonsterSpecial(m, ml, "は投げる仲間か着地点を探したが、見つからなかった！");
              return;
            }
            const _thrown = pick(_adjMons);
            const _dest = pick(_adjPl);
            m.turnAttacks++;
            wakeIfDormant(_thrown, ml);
            _thrown.x = _dest.x; _thrown.y = _dest.y;
            _thrown.aware = true;
            if ((_thrown.immobileTurns || 0) > 0) _thrown.immobileTurns = 0;
            ml.push(`${m.name}が${_thrown.name}を${plName(pl)}の隣に投げた！`);
            resolveMonsterForcedMoveLanding(_thrown, dg, pl, ml, _luFn, m);
            return;
          }
        }
      }


      if (m.subtype === "wanduser" && !m.sealed && inLine && lineLen >= 1 && lineLen <= 10 && opts.monsterWandFn && m.turnAttacks < monEffectiveMaxAttacks(m) && (_rdy || m.alwaysUseSpecial || Math.random() < rangedSpecialRate(m, pl))) {
        const _wSeal = inMagicSealRoom(m.x, m.y, dg);
        if (!_wSeal && !_plOnBlessedSanc) {
          m.turnAttacks++;
          opts.monsterWandFn(m, Math.sign(adx), Math.sign(ady));
          return;
        }
        /* 防がれた特技で行動終了。通常攻撃へは落とさない。 */
        m.turnAttacks++;
        if (_wSeal) ml.push(`${m.name}の魔法が魔封じの魔方陣に封じられた！`);
        else ml.push(`祝福された聖域の加護が${m.name}の魔法を防いだ！`);
        return;
      }

      if (m.subtype === "hypnotist" && !m.sealed && canHypnotistUse(m, pl, { canSee, plOnSanc: _plOnSanc, plOnBlessedSanc: _plOnBlessedSanc }) && m.turnAttacks < monEffectiveMaxAttacks(m) && (_rdy || m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.status)) {
        useHypnosis(m, dg, pl, ml);
        return;
      }

      if (m.subtype === "dangerousPetal" && !m.sealed && canDangerousPetalUse(m, pl, {
        canSee, sameRoom: _sameRoom, plOnSanc: _plOnSanc, plOnBlessedSanc: _plOnBlessedSanc, dg,
      }) && m.turnAttacks < monEffectiveMaxAttacks(m) && (_rdy || m.alwaysUseSpecial || Math.random() < dangerousPetalSpecialRate(m, pl))) {
        useDangerousPetalSleep(m, dg, pl, ml);
        return;
      }

      if (m.subtype === "waterFlower" && !m.sealed && _sameRoom && m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (_rdy || m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.room)) {
        m.turnAttacks++;
        launchMonsterHomingProjectile(m, dg, pl, ml);
        return;
      }
    }

    /* ── ドラゴン炎ブレス（Lv1:一直線50% / Lv2:同部屋20% / Lv3:同フロア10%）＋サラマンダー ── */
    if (!_moveOnly && (m.baseKind === "dragon" || m.baseKind === "im_boss_salamander" || m.baseKind === "boss_korgon") && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
      const _dfAdx = pl.x - m.x, _dfAdy = pl.y - m.y;
      const _dfDist = Math.max(Math.abs(_dfAdx), Math.abs(_dfAdy));
      const _dfLvl = m.monLevel || 1;
      let _canFire = false;
      if (m.baseKind === "boss_korgon") {
        _canFire = canSee && !!dragonBreathOrigin(m, pl);
      } else if (_dfDist >= 2) {
        if (m.baseKind === "im_boss_salamander") {
          _canFire = canSee && (_dfAdx === 0 || _dfAdy === 0 || Math.abs(_dfAdx) === Math.abs(_dfAdy));
        } else if (_dfLvl >= 3) {
          _canFire = true; // 同フロア内（視界不要）
        } else if (_dfLvl >= 2) {
          _canFire = canSee && _sameRoom; // 同部屋内
        } else {
          // Lv1：一直線上かつ視界あり
          _canFire = canSee && (_dfAdx === 0 || _dfAdy === 0 || Math.abs(_dfAdx) === Math.abs(_dfAdy));
        }
      }
      /* 共通の遠距離攻撃判定が予約フラグを先に消費するため、保持された判定結果も引き継ぐ。 */
      const _dragonRdy = _rangedAttackReady || m._rangedAttackThisTurn;
      if (m._rangedAttackThisTurn) delete m._rangedAttackThisTurn;
      const _breathChosen = m.baseKind === "boss_korgon"
        ? _dragonRdy
        : (_dragonRdy || m.alwaysUseSpecial || Math.random() < dragonBreathSpecialRate(m));
      if (_canFire && !_plOnBlessedSanc && _breathChosen) {
        if (_dfLvl >= 3) {
          m.aware = true;
          m.lastPx = pl.x;
          m.lastPy = pl.y;
        }
        m.turnAttacks++;
        monsterDragonFire(m, dg, pl, ml, _onHit);
        return;
      }
    }

    /* ── 氷竜ブレス（Lv1:一直線50% / Lv2:同部屋20% / Lv3:同フロア10%） ── */
    if (!_moveOnly && m.baseKind === "icedragon" && !m.sealed && m.turnAttacks < monEffectiveMaxAttacks(m)) {
      const _ibAdx = pl.x - m.x, _ibAdy = pl.y - m.y;
      const _ibDist = Math.max(Math.abs(_ibAdx), Math.abs(_ibAdy));
      const _ibLvl = m.monLevel || 1;
      let _ibCanFire = false;
      if (_ibDist >= 2) {
        if (_ibLvl >= 3) { _ibCanFire = true; }
        else if (_ibLvl >= 2) { _ibCanFire = canSee && _sameRoom; }
        else { _ibCanFire = canSee && (_ibAdx === 0 || _ibAdy === 0 || Math.abs(_ibAdx) === Math.abs(_ibAdy)); }
      }
      const _ibRdy = _rangedAttackReady || m._rangedAttackThisTurn;
      if (m._rangedAttackThisTurn) delete m._rangedAttackThisTurn;
      if (_ibCanFire && !_plOnBlessedSanc && (_ibRdy || m.alwaysUseSpecial || Math.random() < dragonBreathSpecialRate(m))) {
        if (_ibLvl >= 3) {
          m.aware = true;
          m.lastPx = pl.x;
          m.lastPy = pl.y;
        }
        m.turnAttacks++;
        monsterIceBreath(m, dg, pl, ml, _onHit);
        return;
      }
    }

    /* ── 炎の料理人：隣接時に所持品を焦げた料理へ変える ── */
    if (m.subtype === "fireCook" && !m.sealed) {
      const _fcAdj = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) <= 1;
      if (_fcAdj && _moveOnly) return;
      if (_fcAdj && !_plOnSanc && m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.steal)) {
        if (!useFireCookAbility(m, dg, pl, ml, _luFn)) {
          consumeFailedMonsterSpecial(m, ml, "が料理しようとしたが、焦がせる持ち物がなかった！");
        }
        return;
      }
    }

    /* ── ヤドカリ壺荒らし：壺へ潜り込み、壺が割れると再出現する ── */
    if (m.subtype === "potRaider" && !m.sealed && potRaiderStockLeft(m) > 0) {
      const _prAdj = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y)) <= 1;
      if (_prAdj && _moveOnly) return;
      const _prLvl = m.monLevel || 1;
      const _prDx = pl.x - m.x, _prDy = pl.y - m.y;
      const _prDist = Math.max(Math.abs(_prDx), Math.abs(_prDy));
      const _prLine = _prDx === 0 || _prDy === 0 || Math.abs(_prDx) === Math.abs(_prDy);
      if (_prLvl === 2 && !_prAdj && _prLine && _prDist >= 2 && _prDist <= 3 && canSee &&
          !_plOnBlessedSanc && m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (_rangedAttackReady || m.alwaysUseSpecial || Math.random() < 0.5)) {
        if (!usePotRaiderAbility(m, dg, pl, ml, _luFn)) {
          consumeFailedMonsterSpecial(m, ml, "が壺へ押し込もうとしたが、空きのある壺がなかった！");
        }
        return;
      }
      if (_prLvl >= 3 && !_prAdj && _prDist >= 2 && _prDist <= 4 && canSee &&
          !_plOnBlessedSanc && m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (_rangedAttackReady || m.alwaysUseSpecial || Math.random() < 0.5)) {
        if (!monsterThrowPotRaider(m, dg, pl, ml, _luFn)) {
          consumeFailedMonsterSpecial(m, ml, "が壺へ押し込もうとしたが、空きのある壺がなかった！");
        }
        return;
      }
      if (_prAdj && !_plOnSanc && m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (m.alwaysUseSpecial || Math.random() < 0.5)) {
        if (!usePotRaiderAbility(m, dg, pl, ml, _luFn)) {
          consumeFailedMonsterSpecial(m, ml, "が壺へ押し込もうとしたが、空きのある壺がなかった！");
        }
        return;
      }
    }

    /* ── itempusher（カラペン系）：隣接時、空き枠があれば帯電毛玉を押し付ける ── */
    if (m.subtype === "itempusher" && !m.sealed) {
      const _ipAdj = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
      if (_ipAdj && _moveOnly) return; /* 隣接中は移動せず、攻撃フェーズで特技を試す */
      const _ipLvl = m.monLevel || 1;
      const _ipAdx = pl.x - m.x, _ipAdy = pl.y - m.y;
      const _ipDist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
      const _ipLine = _ipAdx === 0 || _ipAdy === 0 || Math.abs(_ipAdx) === Math.abs(_ipAdy);
      if (_ipLvl >= 3 && !_ipAdj && _ipLine && _ipDist >= 2 && _ipDist <= 10 &&
          !_plOnBlessedSanc && m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (_rangedAttackReady || m.alwaysUseSpecial || Math.random() < 0.5)) {
        if (!hasInventorySpaceForMonsterGift(pl)) {
          consumeFailedMonsterSpecial(m, ml, "が帯電毛玉を押し付けようとしたが、所持品に空きがなかった！");
          return;
        }
        m.turnAttacks++;
        monsterThrowChargedFuzzball(m, dg, pl, ml, _luFn);
        return;
      }
      if (_ipAdj && !_plOnSanc && m.turnAttacks < monEffectiveMaxAttacks(m) &&
          (m.alwaysUseSpecial || Math.random() < 0.5)) {
        if (!hasInventorySpaceForMonsterGift(pl)) {
          consumeFailedMonsterSpecial(m, ml, "が帯電毛玉を押し付けようとしたが、所持品に空きがなかった！");
          return;
        }
        m.turnAttacks++;
        pushChargedFuzzball(m, pl, ml);
        return;
      }
    }

    /* ── runner（フクマル等）：認識中は効率逃走（出口BFS）。未覚醒は通常パトロール ── */
    /* 封印中は逃げずに通常AI（接近・攻撃）で動く */
    if (m.subtype === "runner" && !m.sealed) {
      if (!_attackOnly && !_movementLocked) {
        const _fleeStep = fleeFromPlayerStep(m, dg, pl, _effFloat, monEffectiveWaterWalker(m));
        if (_fleeStep) {
          m.dir = { x: _fleeStep.x - m.x, y: _fleeStep.y - m.y };
          m.x = _fleeStep.x; m.y = _fleeStep.y;
        }
      }
      return;
    }

    /* ── thief（コソドロ等）：隣接時に所持品を1つ盗んでワープ、その後また近づく ── */
    if (m.subtype === "thief" && !m.sealed) {
      const _tdx = pl.x - m.x, _tdy = pl.y - m.y;
      const _adj = Math.abs(_tdx) <= 1 && Math.abs(_tdy) <= 1;
      if (_adj && _moveOnly) return; /* moveOnlyフェーズ：隣接済みなので移動しない */
      if (_adj && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        /* 50%は様子を見るだけ（無駄行動） */
        if (!m.alwaysUseSpecial && Math.random() < MONSTER_SPECIAL_RATE.steal) {
          m.turnAttacks++;
          ml.push(`${m.name}はこちらの様子を伺っている…`);
          return;
        }
        const _hasAntiSteal = rollAntiSteal(pl);
        if (_hasAntiSteal) {
          ml.push(`護盗の鎧が${m.name}の盗みを防いだ！`);
          /* 防がれた特技で行動終了。通常攻撃へは落とさない。 */
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
          return;
        }
        const _stealable = pl.inventory.filter(i => i.type !== "gold" && canStealInventoryItem(i));
        if (_stealable.length > 0) {
          if (consumeBarrier(pl, ml)) {
            m.turnAttacks++;
            return;
          }
          const _stolen = pick(_stealable);
          m.turnAttacks++;
          const _sidx = pl.inventory.indexOf(_stolen);
          detachPlayerEquipment(pl, _stolen);
          pl.inventory.splice(_sidx, 1);
          /* テレポートブロック確認 */
          const _thieveTpBlock = hasCursedTeleportPentacle(dg);
          /* ワープ先：罠の隣を優先（テレポートブロック時はその場） */
          let _wx = m.x, _wy = m.y;
          if (!_thieveTpBlock) {
            const _trapList = dg.traps || [];
            let _placed = false;
            if (_trapList.length > 0) {
              const _tgt = pick(_trapList);
              const _tdirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
              for (const [_ddx, _ddy] of _tdirs) {
                const _cx = _tgt.x + _ddx, _cy = _tgt.y + _ddy;
                if (canEnter(dg.map, _cx, _cy, _effFloat, dg, monEffectiveWaterWalker(m)) &&
                    !dg.monsters.some(o => monsterOccupiesCell(o, _cx, _cy)) &&
                    !(_cx === pl.x && _cy === pl.y)) {
                  _wx = _cx; _wy = _cy; _placed = true; break;
                }
              }
              if (!_placed) {
                const _tpFallback = randomTeleportDest(dg, m.x, m.y,
                  (x, y) => !(x === pl.x && y === pl.y) && !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, x, y)));
                if (_tpFallback) { _wx = _tpFallback.x; _wy = _tpFallback.y; }
                else { _wx = m.x; _wy = m.y; }
              }
            } else {
              /* 行き先は床マスだけから選ぶ（部屋の矩形そのままだと壁・水の中や他個体と重なる） */
              const _tpDst = randomTeleportDest(dg, m.x, m.y,
                (x, y) => !(x === pl.x && y === pl.y) && !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, x, y)));
              if (_tpDst) { _wx = _tpDst.x; _wy = _tpDst.y; }
              else { _wx = m.x; _wy = m.y; }
            }
            m.x = _wx; m.y = _wy;
          }
          const _ft = new Set();
          const _stolenFinal = maybeKatanaToSoboro(_stolen, { dg, p: pl, ml, x: _wx, y: _wy });
          if (_stolenFinal) placeItemAt(dg, _wx, _wy, _stolenFinal, ml, _ft, 0, pl);
          const _soboroMsg = _stolenFinal && _stolenFinal !== _stolen ? "なぜかソボロ助広に変化した…！" : "";
          if (_thieveTpBlock) {
            ml.push(`${m.name}が${_stolen.name}を盗んだ！呪われたテレポートの魔方陣に阻まれて逃げられない！${_soboroMsg}`);
          } else {
            ml.push(`${m.name}が${_stolen.name}を盗んで煙の中に消えた！${_soboroMsg}`);
          }
          return;
        }
        /* 特技を選んだ後に盗める物がない場合は、通常攻撃へ切り替えず失敗でターンを使う。 */
        consumeFailedMonsterSpecial(m, ml, "が盗もうとしたが、盗める物がなかった！");
        return;
      }
    }

    /* ── goldthief（レプラコーン等）：ゴールドを盗んで持ち逃げ、倒すと取り戻せる ── */
    if (m.subtype === "goldthief" && !m.sealed) {
      /* 初回起動時に初期所持金を設定 */
      if (!m._goldReady) {
        m._goldReady = true;
        const _lv = m.monLevel || 1;
        const _initMin = [50, 150, 300][_lv - 1];
        const _initMax = [200, 500, 1000][_lv - 1];
        m.heldGold = rng(_initMin, _initMax);
      }
      /* 盗んだ後は逃げ回る（runnerと同じ効率逃走） */
      if (m._stolenFromPlayer) {
        if (!_attackOnly && !_movementLocked) {
          const _fleeStep = fleeFromPlayerStep(m, dg, pl, _effFloat, monEffectiveWaterWalker(m));
          if (_fleeStep) {
            m.dir = { x: _fleeStep.x - m.x, y: _fleeStep.y - m.y };
            m.x = _fleeStep.x; m.y = _fleeStep.y;
          }
        }
        return;
      }
      /* 未盗み：隣接時に盗む */
      const _gtAdj = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
      if (_gtAdj && _moveOnly) return;
      if (_gtAdj) {
        /* 50%は様子を見るだけ */
        if (!m.alwaysUseSpecial && Math.random() < MONSTER_SPECIAL_RATE.steal) {
          ml.push(`${m.name}はこちらの様子を伺っている…`);
          return;
        }
        const _gtAntiSteal = rollAntiSteal(pl);
        if (_gtAntiSteal) {
          ml.push(`護盗の鎧が${m.name}の盗みを防いだ！`);
          /* 防がれた特技で行動終了。通常攻撃へは落とさない。 */
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
          return;
        }
        if (pl.gold > 0) {
          if (consumeBarrier(pl, ml)) {
            if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
            return;
          }
          const _lv = m.monLevel || 1;
          const _stealMin = [200, 800, 1500][_lv - 1];
          const _stealMax = [600, 2000, 3000][_lv - 1];
          const _gtAmount = Math.min(pl.gold, rng(_stealMin, _stealMax));
          pl.gold -= _gtAmount;
          m.heldGold = (m.heldGold || 0) + _gtAmount;
          m._stolenFromPlayer = true;
          const _gtTpDst = hasCursedTeleportPentacle(dg) ? null : randomTeleportDest(dg, m.x, m.y, (x, y) =>
            !(x === m.x && y === m.y) && !(x === pl.x && y === pl.y) &&
            !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, x, y)));
          if (_gtTpDst) {
            m.x = _gtTpDst.x;
            m.y = _gtTpDst.y;
            ml.push(`${m.name}が金貨${_gtAmount}枚を盗んでテレポートした！`);
          } else {
            ml.push(`${m.name}が金貨${_gtAmount}枚を盗んだが、逃げ場がなかった！`);
          }
          return;
        }
        consumeFailedMonsterSpecial(m, ml, "が金貨を盗もうとしたが、金貨を持っていなかった！");
        return;
      }
    }

    /* ── disarmer（解装士等）：隣接時に装備品を強制解除 ── */
    if (m.subtype === "disarmer" && !m.sealed) {
      const _ueAdj = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
      if (_ueAdj && _moveOnly) return;
      if (_ueAdj) {
        /* 解除できる装備スロットを収集（呪いは除外） */
        const _ueSlots = [];
        if (pl.weapon && !pl.weapon.cursed) _ueSlots.push({ slot: "weapon", it: pl.weapon });
        if (pl.armor  && !pl.armor.cursed)  _ueSlots.push({ slot: "armor",  it: pl.armor  });
        for (const ring of (pl.rings || [])) {
          if (!ring.cursed) _ueSlots.push({ slot: "ring", it: ring });
        }
        if (_ueSlots.length > 0) {
          if (consumeBarrier(pl, ml)) {
            if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
            return;
          }
          const _ueCount = m.monLevel || 1; /* Lv1:1個, Lv2:2個, Lv3:3個 */
          const _pool = [..._ueSlots];
          for (let i = 0; i < _ueCount && _pool.length > 0; i++) {
            const _pick = _pool.splice(Math.floor(Math.random() * _pool.length), 1)[0];
            unequipPlayerItem(pl, _pick.it);
            ml.push(`${m.name}に${resolveItemName(_pick.it)}を外された！`);
          }
          return;
        }
        consumeFailedMonsterSpecial(m, ml, "が装備を外そうとしたが、外せる装備がなかった！");
        return;
      }
    }

    /* ── itemblast（弾き師等）：隣接時に所持品を後方に弾き飛ばす ── */
    if (m.subtype === "itemblast" && !m.sealed) {
      const _ibAdj = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
      if (_ibAdj && _moveOnly) return;
      if (_ibAdj) {
        /* 25%で特技発動、75%は通常攻撃。防げる状態でも抽選は先に行う。 */
        if (!m.alwaysUseSpecial && Math.random() >= 0.25) {
          if (!_plOnSanc && m.turnAttacks < monEffectiveMaxAttacks(m)) { m.turnAttacks++; monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn }); }
          return;
        }
        const _ibAntiSteal = rollAntiSteal(pl);
        if (_ibAntiSteal) {
          ml.push(`護盗の鎧が${m.name}の弾き飛ばしを防いだ！`);
          /* 防がれた特技で行動終了。通常攻撃へは落とさない。 */
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
          return;
        }
        const _ibCands = pl.inventory.filter(i => i.type !== "gold" && i.type !== "goal" && canStealInventoryItem(i));
        if (_ibCands.length > 0) {
          if (consumeBarrier(pl, ml)) {
            if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
            return;
          }
          const _ibItem = pick(_ibCands);
          detachPlayerEquipment(pl, _ibItem);
          pl.inventory.splice(pl.inventory.indexOf(_ibItem), 1);
          const _ibN = opts.itemNameFn ? opts.itemNameFn(_ibItem) : _ibItem.name;
          /* 弾く方向：プレイヤーからモンスターの反対方向（プレイヤーの後ろ） */
          const _ibdx = Math.sign(pl.x - m.x), _ibdy = Math.sign(pl.y - m.y);
          /* 遠投の魔方陣判定 */
          const _ibFcMode = getFarcastMode(pl.x, pl.y, dg);
          const _ibMaxRange = _ibFcMode === "cursed" ? 1 : _ibFcMode === "farcast" ? FARCAST_RANGE : 10;
          /* 仮想射手：プレイヤー位置から弾く（hpなしで反射時の自爆ダメージなし） */
          const _shooter = { x: pl.x, y: pl.y, name: m.name };
          throwItemAlongLine(_shooter, dg, _ibItem, _ibdx, _ibdy, _ibMaxRange, ml, pl, _luFn, {
            animColor: "#ffdd44",
            killerMon: m,
            bbFn: opts.bbFn,
            nameFn: opts.itemNameFn,
            applyWandFn: opts.applyWandFn,
            gravityAnnounce: `${m.name}に${_ibN}を弾かれた！`,
            /* 通常アイテム：「弾いて」「当てた」 */
            monHitMsg: (target, dmg) => `${m.name}が${_ibN}を弾いて${target.name}に当てた！${dmg}ダメージ！消滅した。`,
            /* 壺：「弾かれ」「当たって割れた」 */
            potHitMsg: (target, dmg) => `${m.name}に${_ibN}を弾かれ${target.name}に当たって割れた！${dmg}ダメージ！`,
            /* 薬瓶：「弾かれ」「当たって割れた」（splash前にpush） */
            potionHitMsg: (target) => `${m.name}に${_ibN}を弾かれ${target.name}に当たって割れた！`,
            /* 杖：「弾いて」「当てた」（apply前にpush） */
            wandHitMsg: (target) => `${m.name}が${_ibN}を弾いて${target.name}に当てた！`,
            /* 反射→プレイヤー命中時の薬瓶/杖前置き */
            potionPlHitMsg: () => `弾き返された${_ibN}が${plName(pl)}に命中して割れた！`,
            wandPlHitMsg: () => `弾き返された${_ibN}が${plName(pl)}に当たった！`,
            /* 泉/大箱着弾 */
            springLandMsg: () => `${m.name}に${_ibN}を弾かれ泉に落ちた！`,
            bigboxLandMsg: (bb) => `${m.name}に${_ibN}を弾かれ${bb.name}に入った！`,
            /* 何にも当たらず着地 */
            noHitLandMsg: (lx, ly, it) =>
              it.type === "pot"    ? `${m.name}に${_ibN}を弾かれた！壺が割れた！` :
              it.type === "potion" ? `${m.name}に${_ibN}を弾かれた！薬が割れた！` :
                                     `${m.name}に${_ibN}を弾かれた！`,
          });
          return;
        }
        consumeFailedMonsterSpecial(m, ml, "が所持品を弾こうとしたが、弾く物がなかった！");
        return;
      }
    }

    /* ── stealthrower（はぐれ乱波系）：盗む→次ターンに投げる ── */
    if (m.subtype === "stealthrower" && !m.sealed) {
      const _srHeldItem = syncStealthrowerHeldItem(m);
      const _srAdj = Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1;
      const _srDist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
      const _srStraight = pl.x === m.x || pl.y === m.y || Math.abs(pl.x - m.x) === Math.abs(pl.y - m.y);
      /* 祝福聖域は、隣接外からの盗投も防ぐ。投げずにその場で行動終了する。 */
      if (!_moveOnly && _srHeldItem && _plOnBlessedSanc && canSee && _srDist <= 8) {
        m.turnAttacks++;
        ml.push(`祝福された聖域の加護が${m.name}の投擲を防いだ！`);
        return;
      }
      /* moveOnlyフェーズ：アイテム持ちで射程内の直線上なら移動せず（攻撃フェーズで投げる） */
      if (_moveOnly && _srHeldItem && canSee && _srDist > 1 && _srDist <= 8 && _srStraight) {
        /* 遮蔽物があっても投擲物はそこで止まって落ちるため、射線の確保だけで
         * 攻撃を予約する。遮蔽物の有無は攻撃フェーズの弾道処理に任せる。 */
        return;
      }
      /* 投擲フェーズ：アイテムを持っていて視界内（moveOnlyは上でreturn済 or フォールスルー） */
      if (!_moveOnly && _srHeldItem && canSee && _srDist <= 8) {
        const _srDx = Math.sign(pl.x - m.x), _srDy = Math.sign(pl.y - m.y);
        if (_srStraight) {
          if (_plOnBlessedSanc && _srDist >= 2) {
            m.turnAttacks++;
            ml.push(`祝福された聖域の加護が${m.name}の投擲を防いだ！`);
            return;
          }
          /* 経路チェック：障害物があれば投げない、途中に敵がいればそちらに命中 */
          let _srHitMon = null, _srHitStatue = false, _srPathBlocked = false;
          let _cx = m.x + _srDx, _cy = m.y + _srDy;
          while (_cx !== pl.x || _cy !== pl.y) {
            if (_cx < 0 || _cx >= MW || _cy < 0 || _cy >= MH ||
                dg.map[_cy][_cx] === T.WALL || dg.map[_cy][_cx] === T.BWALL ||
                dg.bigboxes?.some(b => b.x === _cx && b.y === _cy) ||
                dg.springs?.some(s => s.x === _cx && s.y === _cy)) {
              _srPathBlocked = true; break;
            }
            if (statueAt(dg, _cx, _cy)) { _srHitStatue = true; break; }
            const _midMon = dg.monsters.find(mo => monsterOccupiesCell(mo, _cx, _cy));
            if (_midMon) { _srHitMon = _midMon; break; }
            _cx += _srDx; _cy += _srDy;
          }
          {
            const _throwItem = _srHeldItem;
            /* 中間敵に命中する場合：throwItemAlongLineに任せる */
            /* 中間敵なし＋プレイヤー到達の場合：anti-steal/25%missを先に判定 */
            if (!_srHitMon && !_srHitStatue && !_srPathBlocked) {
              const _srAntiSteal = rollAntiSteal(pl);
              if (_srAntiSteal) {
                clearStealthrowerHeldItem(m, _throwItem);
                pushMonsterBoltAnim(m.x, m.y, _srDx, _srDy, dg, pl, "#ff8800");
                ml.push(`護盗の鎧が${m.name}の投擲を防いだ！${_throwItem.name}は地面に落ちた！`);
                const _srft = new Set();
                placeItemAt(dg, pl.x, pl.y, _throwItem, ml, _srft);
                return;
              }
              if (Math.random() < 0.25) {
                clearStealthrowerHeldItem(m, _throwItem);
                pushMonsterBoltAnim(m.x, m.y, _srDx, _srDy, dg, pl, "#ff8800");
                if (_throwItem.type === "charged_fuzzball") {
                  ml.push(`${m.name}が盗んだ${_throwItem.name}を投げてきたが外れた！`);
                  /* 帯電毛玉は床に存在できないため、外れても落下配置しない。 */
                  placeItemAt(dg, pl.x, pl.y, _throwItem, ml, new Set());
                } else if (_throwItem.type === "potion" || _throwItem.type === "pot") {
                  ml.push(`${m.name}が盗んだ${_throwItem.name}を投げてきたが外れた！`);
                  const _srCaught = triggerThrownItemLandingTrap(dg, pl.x, pl.y, _throwItem, pl, ml, {
                    luFn: _luFn, bbFn: opts.bbFn,
                  });
                  if (!_srCaught) {
                    if (_throwItem._hitokuibako) {
                      if (!revealHitokuibakoItem(dg, _throwItem, pl, ml, { x: pl.x, y: pl.y, luFn: _luFn })) {
                        placeItemAt(dg, pl.x, pl.y, _throwItem, ml, new Set(), 0, pl);
                      }
                    } else if (_throwItem.type === "potion") {
                      const _hpBefore = pl.hp;
                      splashPotion(dg, pl.x, pl.y, _throwItem.effect, _throwItem.value || 0, pl, ml, _luFn, !!_throwItem.blessed, !!_throwItem.cursed, null, m);
                      if (_onHit && pl.hp < _hpBefore) _onHit(Math.max(0, _hpBefore - pl.hp), m);
                    } else {
                      const _hpBefore = pl.hp;
                      scatterPotContents(_throwItem, dg, pl.x, pl.y, pl, ml, _luFn, null, {
                        killerMon: m, sourceIsPlayer: false, fireTrapFn: opts.fireTrapFn,
                      });
                      if (_onHit && pl.hp < _hpBefore) _onHit(Math.max(0, _hpBefore - pl.hp), m);
                    }
                  }
                } else {
                  ml.push(`${m.name}が盗んだ${_throwItem.name}を投げてきたが外れた！足元に落ちた。`);
                  const _srDrop = safeArrowDrop(pl.x, pl.y, dg);
                  _monDropWithSpring(_srDrop, _throwItem, dg, ml, pl);
                }
                return;
              }
            }
            /* 投擲：throwItemAlongLineで弾道・命中・薬瓶splash・壺scatter・杖発動を統合処理 */
            clearStealthrowerHeldItem(m, _throwItem);
            const _srBeforeHp = pl.hp;
            const _srRes = throwItemAlongLine(m, dg, _throwItem, _srDx, _srDy, _srDist, ml, pl, _luFn, {
              animColor: "#ff8800",
              killerMon: m,
              bbFn: opts.bbFn,
              applyWandFn: opts.applyWandFn,
              /* 中間敵命中：「${m}が投げた${item}が${target}に...」 */
              monHitMsg: (target, dmg) => `${m.name}が投げた${_throwItem.name}が${target.name}に命中！${dmg}ダメージ！消滅した。`,
              potHitMsg: (target, dmg) => `${m.name}が投げた${_throwItem.name}が${target.name}に当たって割れた！${dmg}ダメージ！`,
              potionHitMsg: (target) => `${m.name}が投げた${_throwItem.name}が${target.name}に当たって割れた！`,
              wandHitMsg: (target) => `${m.name}が投げた${_throwItem.name}が${target.name}に命中！`,
              /* プレイヤー命中：「${m}が盗んだ${item}を投げてきた！...」 */
              plHitMsg: (dmg) => `${m.name}が盗んだ${_throwItem.name}を投げてきた！${dmg}ダメージ！消滅した。`,
              potPlHitMsg: (dmg) => `${m.name}が盗んだ${_throwItem.name}を投げてきた！${dmg}ダメージ！壺が割れた！`,
              potionPlHitMsg: () => `${m.name}が盗んだ${_throwItem.name}を投げてきた！`,
              wandPlHitMsg: () => `${m.name}が盗んだ${_throwItem.name}を投げてきた！`,
              bigboxLandMsg: (bb) => `${m.name}が盗んだ${_throwItem.name}が${bb.name}に当たった。`,
              springLandMsg: (spr) => `${m.name}が盗んだ${_throwItem.name}が${spr?.name || "泉"}に落ちた。`,
              noHitLandMsg: () => `${m.name}が盗んだ${_throwItem.name}は遮られて地面に落ちた。`,
            });
            /* プレイヤー命中時の追加コールバック（既存仕様：potion/pot以外の命中で発動） */
            if (_srRes.hitPlayer && _throwItem.type !== "potion" && _throwItem.type !== "pot") {
              if (_onHit) _onHit(Math.max(0, _srBeforeHp - pl.hp), m);
            }
            return;
          }
        }
        /* 非直線：隣接なら通常攻撃して終了、非隣接は移動コードへ */
        if (_srAdj) {
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) { m.turnAttacks++; monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn }); }
          return;
        }
        /* 非隣接 → フォールスルーして移動 */
      }
      /* 盗みフェーズ：隣接かつ手ぶら（moveOnlyはフォールスルー）。
       * 手持ち中はここへ絶対に入らず、投擲・死亡まで1個限定。 */
      if (!_moveOnly && _srAdj && !_srHeldItem) {
        const _srStealable = pl.inventory.filter(i => i.type !== "gold" && canStealInventoryItem(i));
        if (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.steal) {
          if (_srStealable.length === 0) {
            consumeFailedMonsterSpecial(m, ml, "が盗もうとしたが、盗める物がなかった！");
            return;
          }
          const _srAntiSteal = rollAntiSteal(pl);
          if (_srAntiSteal) {
            ml.push(`護盗の鎧が${m.name}の盗みを防いだ！`);
            /* 防がれた特技で行動終了。通常攻撃へは落とさない。 */
            if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
            return;
          }
          if (consumeBarrier(pl, ml)) {
            m.turnAttacks++;
            return;
          }
          const _stolen = pick(_srStealable);
          detachPlayerEquipment(pl, _stolen);
          pl.inventory.splice(pl.inventory.indexOf(_stolen), 1);
          const _srFinal = maybeKatanaToSoboro(_stolen, { dg, p: pl, ml, x: m.x, y: m.y });
          if (!_srFinal) {
            ml.push(`${m.name}が${_stolen.name}を盗んだ！`);
            return;
          }
          m._stealthrowerHeldItem = _srFinal;
          m.heldItems = [_srFinal];
          const _srSoboroMsg = _srFinal !== _stolen ? "ソボロ助広に変化した！" : "";
          ml.push(`${m.name}が${_stolen.name}を盗んだ！次のターンに投げてくるぞ！${_srSoboroMsg}`);
          return;
        }
        /* 特技の抽選外れだけ通常攻撃へ進む。 */
        if (!_plOnSanc && m.turnAttacks < monEffectiveMaxAttacks(m)) { m.turnAttacks++; monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn }); }
        return;
      }
    }

    /* ── supporter（シャーマン等）：近くの味方を回復・強化 ── */
    if (!_moveOnly && m.subtype === "supporter" && !m.sealed && !inMagicSealRoom(m.x, m.y, dg) && m.turnAttacks < monEffectiveMaxAttacks(m)) {
      /* 回復は50%、攻撃バフは25%。まず回復対象を優先する。 */
      const _injured = dg.monsters.filter(o =>
        o !== m && !o.disguisedAsItem && !o.isPlayerClone && o.state !== "friendly" &&
        (o.maxHp != null ? o.hp < o.maxHp : false) &&
        Math.abs(o.x - m.x) + Math.abs(o.y - m.y) <= 8
      );
      const _healTarget = _injured.length > 0 ? _injured.reduce((a, b) =>
        (Math.abs(a.x - m.x) + Math.abs(a.y - m.y)) <=
        (Math.abs(b.x - m.x) + Math.abs(b.y - m.y)) ? a : b
      ) : null;
      const _hdist = _healTarget ? Math.abs(_healTarget.x - m.x) + Math.abs(_healTarget.y - m.y) : Infinity;
      const _tryHeal = m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.heal;
      if (_healTarget && _hdist <= 1 && _tryHeal) {
        m.turnAttacks++;
        if (consumeBarrier(_healTarget, ml)) return;
        /* 隣接：回復（アンデッドには逆にダメージ） */
        const _heal = rng(5, 12);
        if (_healTarget.kind === "undead") {
          _healTarget.hp -= _heal;
          ml.push(`${m.name}が${_healTarget.name}に回復魔法をかけたが逆効果だ！${_heal}ダメージ！`);
          if (_healTarget.hp <= 0) killMonster(_healTarget, dg, pl, ml, _luFn, false, m);
        } else {
          _healTarget.hp = Math.min(_healTarget.maxHp, _healTarget.hp + _heal);
          ml.push(`${m.name}が${_healTarget.name}を回復した！(+${_heal}HP)`);
        }
        return;
      }
      if (_healTarget && _hdist > 1 && _tryHeal) {
        /* 傷ついた味方へ接近 */
        const _hn = bfsNext(map, [], m.x, m.y, _healTarget.x, _healTarget.y, m, 15, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
        if (_hn && !(_hn.x === pl.x && _hn.y === pl.y) &&
            !dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _hn.x && pc.y === _hn.y) &&
            !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _hn.x, _hn.y))) {
          m.x = _hn.x; m.y = _hn.y;
          return;
        }
        consumeFailedMonsterSpecial(m, ml, "が回復魔法を使おうとしたが、味方のもとへ行けなかった！");
        return;
      }
      if (!_healTarget && _tryHeal && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        consumeFailedMonsterSpecial(m, ml, "が回復魔法を使おうとしたが、回復できる味方がいなかった！");
        return;
      }
      /* 傷なし、または回復経路がない場合：隣の味方に攻撃バフ（未付与のみ） */
      const _buffable = dg.monsters.filter(o =>
        o !== m && !o.disguisedAsItem && !o.isPlayerClone && o.state !== "friendly" &&
        !o.atkBuffed &&
        Math.abs(o.x - m.x) + Math.abs(o.y - m.y) <= 1
      );
      if (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.buff) {
        if (_buffable.length === 0) {
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
            consumeFailedMonsterSpecial(m, ml, "が味方を強化しようとしたが、対象がいなかった！");
            return;
          }
        } else {
          m.turnAttacks++;
          const _bt = _buffable[rng(0, _buffable.length - 1)];
          if (consumeBarrier(_bt, ml)) return;
          const _buffAmt = rng(2, 4);
          _bt.atk += _buffAmt;
          _bt.atkBuffed = _buffAmt;
          ml.push(`${m.name}が${_bt.name}を強化！攻撃力+${_buffAmt}！`);
          return;
        }
      }
      /* 回復・強化の抽選外だけ通常行動（プレイヤーへ接近）にフォールスルー */
    }

    /* ── にじりヘビ：隣接時 25% で1回攻撃の毒撃。不発時は通常の二回攻撃へ ── */
    if (m.baseKind === "serpent" && Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && canSee) {
      if (_moveOnly) return;
      if (_plOnSanc) return;
      if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
        if (!m.sealed && (m.alwaysUseSpecial || Math.random() < MONSTER_SPECIAL_RATE.status)) {
          m.turnAttacks++;
          monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の毒撃！${d}ダメージ！`, {
            onPlayerHit: (dmg, mon) => {
              _onHit?.(dmg, mon);
              if ((pl.statusImmune || 0) > 0) {
                ml.push(`${m.name}の牙に毒が！しかし状態防止中のため効かなかった！`);
              } else if (hasRingEffect(pl, "antidote_ring")) {
                ml.push(`${m.name}の牙に毒が！しかし指輪が毒を消した！`);
              } else if ((pl.yogurtImmuneTurns || 0) > 0) {
                ml.push(`${m.name}の牙に毒が！しかし乳酸菌が毒を防いだ！`);
              } else {
                const _poison = applyPlayerPoison(pl);
                ml.push(statusResultMessage(_poison, `${m.name}の牙に毒が！毒を受けた！(${_poison.turns}ターン)${_poison.atkLoss > 0 ? "攻撃力が下がった！" : ""}`));
              }
            },
            onPlayerMiss: _onMiss,
            luFn: _luFn,
          });
          return;
        }
      }
    }

    /* ── tripper（足払い鬼等）：隣接時 25% で転ばせ特技 ── */
    if (m.subtype === "tripper" && Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && canSee) {
      if (_moveOnly) return;
      if (_plOnSanc) return;
      if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
        if (!m.sealed && (m.alwaysUseSpecial || Math.random() < 0.25)) {
          m.turnAttacks++;
          ml.push(`${m.name}が足払いを繰り出した！`);
          applyPlayerTrip(pl, dg, ml, {
            cause: `${m.name}の足払いにより`,
            checkFloat: true,
            luFn: _luFn,
          });
          return;
        }
      }
      /* 特技不発時は通常近接へフォールスルー */
    }

    /* ── manaEater（マナイーター等）：隣接時 50% でMP吸収＆自己回復特技 ── */
    if (m.subtype === "manaEater" && Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && canSee) {
      if (_moveOnly) return;
      if (_plOnSanc) return;
      if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
        if (!m.sealed && (m.alwaysUseSpecial || Math.random() < 0.50)) {
          m.turnAttacks++;
          useManaEaterDrain(m, pl, ml);
          return;
        }
      }
      /* 特技不発時は通常近接へフォールスルー */
    }

    /* ── ruster（錆虫等）：攻撃時に武器か防具を錆びさせる ── */
    if (m.subtype === "ruster" && !m.sealed && Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && canSee) {
      if (_moveOnly) return;
      if (_plOnSanc) return;
      if (m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, {
          onPlayerHit: (dmg, mon) => {
            _onHit?.(dmg, mon);
            /* 錆び効果：武器→防具の順で50%確率（命中時のみ付随する） */
            const _rstCands = [];
            if (pl.weapon && !hasAbility(pl.weapon, "no_degrade")) _rstCands.push(pl.weapon);
            if (pl.armor  && !hasAbility(pl.armor,  "no_degrade")) _rstCands.push(pl.armor);
            if (_rstCands.length > 0 && Math.random() < MONSTER_SPECIAL_RATE.rust) {
              const _rt = pick(_rstCands);
              if (_rt._hitokuibako
                && revealHitokuibakoOnItemChange(dg, _rt, pl, ml)) return;
              const _op = _rt.plus || 0;
              _rt.plus = _op - 1;
              ml.push(`${m.name}の体液で${_rt.name}が錆びた！${formatEquipmentPlusChange(_rt, _op, _rt.plus)}`);
            }
          },
          onPlayerMiss: _onMiss,
          luFn: _luFn,
        });
      }
      return;
    }

    /* ── puller（引きダコ等）：範囲内プレイヤーを1マス引き寄せる（視線不要） ── */
    if (!_attackOnly && m.subtype === "puller" && !m.sealed) {
      const _pullLvl = m.monLevel || 1;
      const _pullRange = _pullLvl >= 3 ? 8 : _pullLvl >= 2 ? 6 : 4;
      const _pulDist = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
      if (_pulDist >= 2 && _pulDist <= _pullRange) {
        if (_plOnBlessedSanc) {
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
          ml.push(`祝福された聖域の加護が${m.name}の引き寄せを防いだ！`);
          return;
        }
        if (hasGravityPentacle(dg, pl.x, pl.y)) {
          ml.push("重力の魔方陣の力で引き寄せが無効になった！");
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
          return;
        }
        if (hasRingEffect(pl, "core_ring")) {
          ml.push(`${m.name}に引き寄せられそうになったが、体幹の指輪で踏ん張った！`);
          if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
          return;
        } else {
          const _puldx = Math.sign(m.x - pl.x), _puldy = Math.sign(m.y - pl.y);
          const _pnx = pl.x + _puldx, _pny = pl.y + _puldy;
          if (isWalkable(dg.map, _pnx, _pny, dg) && !dg.monsters.some(o => !o.disguisedAsItem && monsterOccupiesCell(o, _pnx, _pny))) {
            if (consumeBarrier(pl, ml)) {
              if (_moveOnly) opts.consumeMoveAction?.();
              else if (m.turnAttacks < monEffectiveMaxAttacks(m)) m.turnAttacks++;
              return;
            }
            const _pullFromX = pl.x, _pullFromY = pl.y;
            pl.x = _pnx; pl.y = _pny;
            pushPlayerKnockbackAnim(_pullFromX, _pullFromY, pl.x, pl.y, _puldx, _puldy);
            ml.push(`${m.name}に引き寄せられた！`);
            if ((pl.immobileTurns || 0) > 0) {
              pl.immobileTurns = 0;
              ml.push("移動封じが解けた！");
            }
            interruptPlayerSleep(pl, ml, "引っ張られて目が覚めた！");
            weakenOrClearParalysis(pl, ml);
          }
        }
      }
      /* 引き寄せ後も通常攻撃・移動にフォールスルー */
    }

    /* berserker 行動は特技より前に先行実行済み (isMonsterBerserk) */

    /* ── defhalf（キラープラスター等）：同部屋で15%防御半減魔法 ── */
    if (m.subtype === "defhalf" && !m.sealed) {
      /* 攻撃フェーズ */
      if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        if (canSee && m._defHalfMagicReady) {
          delete m._defHalfMagicReady;
          useDefenseHalvingMagic(m, dg, pl, ml, _plOnBlessedSanc);
          return;
        }
        /* 魔法不発時だけ通常行動へ進む。 */
        if (Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && !_plOnSanc) {
          m.turnAttacks++;
          monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
          return;
        }
      }
      /* 移動フェーズ */
      if (!_attackOnly && !_movementLocked) {
        const _kpTx = canSee ? pl.x : m.lastPx;
        const _kpTy = canSee ? pl.y : m.lastPy;
        const _kpNext = bfsNext(map, [], m.x, m.y, _kpTx, _kpTy, m, 40, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
        if (_kpNext &&
            !dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _kpNext.x && pc.y === _kpNext.y) &&
            !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _kpNext.x, _kpNext.y)) &&
            !(_kpNext.x === pl.x && _kpNext.y === pl.y)) {
          m.dir = { x: _kpNext.x - m.x, y: _kpNext.y - m.y };
          m.x = _kpNext.x; m.y = _kpNext.y;
        }
      }
      return;
    }

    /* ── pentaclePainter（ラクガキ魔等）：同部屋で自分の足元に魔方陣を描く ── */
    if (m.subtype === "pentaclePainter" && !m.sealed) {
      if (!_moveOnly && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        if (canSee && m._pentacleDrawReady) {
          delete m._pentacleDrawReady;
          /* 魔封じチェック */
          const _ppSeal = inMagicSealRoom(m.x, m.y, dg);
          /* 描画試行は1回分の行動（成功も失敗も turnAttacks 消費・隣接攻撃にはしない） */
          m.turnAttacks++;
          if (_ppSeal) {
            ml.push(`${m.name}の魔方陣が魔封じの魔方陣に封じられた！`);
            return;
          }
          if (isPentacleDrawBlocked(dg, m.x, m.y)) {
            /* 階段・アイテム・罠など → 普通に書こうとして失敗（無駄行動） */
            ml.push(`${m.name}が魔方陣を描こうとしたが足元に別のものがあって失敗した！`);
            return;
          }
          const _ppLv = m.monLevel || 1;
          const _ppKinds1 = [["heal_aura","回復の魔方陣"],["stone_throw","石飛ばしの魔方陣"],["equal_speed","等速の魔方陣"],["light","明かりの魔方陣"]];
          const _ppKinds2 = [["trap_gen","罠の魔方陣"],["gravity","重力の魔方陣"],["farcast","遠投の魔方陣"],["dodge","みかわしの魔方陣"]];
          const _ppKinds3 = [["sanctuary","聖域の魔方陣"],["light","明かりの魔方陣"],["heal_aura","回復の魔方陣"],["teleport_trap","テレポートの魔方陣"]];
          const _ppPool = _ppLv >= 3 ? _ppKinds3 : _ppLv >= 2 ? _ppKinds2 : _ppKinds1;
          const [_ppKind, _ppName] = pick(_ppPool);
          const _ppCursed = _ppLv >= 3;
          dg.pentacles = dg.pentacles || [];
          dg.pentacles.push({ x: m.x, y: m.y, painterId: m.id, kind: _ppKind, name: _ppName, blessed: false, cursed: _ppCursed, ...(_ppKind === "stone_throw" ? { stoneAmmo: rng(6, 12) } : {}) });
          ml.push(`${m.name}が足元に${_ppName}を描いた！`);
          return;
        }
        /* 描画予約なし → 隣接なら通常攻撃 */
        if (Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && !_plOnSanc) {
          m.turnAttacks++;
          monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
          return;
        }
      }
      /* 移動フェーズ */
      if (!_attackOnly && !_movementLocked) {
        const _ppTx = canSee ? pl.x : m.lastPx;
        const _ppTy = canSee ? pl.y : m.lastPy;
        const _ppNext = bfsNext(map, [], m.x, m.y, _ppTx, _ppTy, m, 40, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
        if (_ppNext &&
            !dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _ppNext.x && pc.y === _ppNext.y) &&
            !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _ppNext.x, _ppNext.y)) &&
            !(_ppNext.x === pl.x && _ppNext.y === pl.y)) {
          m.dir = { x: _ppNext.x - m.x, y: _ppNext.y - m.y };
          m.x = _ppNext.x; m.y = _ppNext.y;
        }
      }
      return;
    }

    /* ── guardian（ガーディアン等）：仲間の隣に留まりかばう ── */
    if (m.subtype === "guardian" && !m.sealed) {
      /* 攻撃フェーズ：プレイヤーが隣接かつ聖域外なら攻撃 */
      if (!_moveOnly && Math.abs(pl.x - m.x) <= 1 && Math.abs(pl.y - m.y) <= 1 && !_plOnSanc && m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
        return;
      }
      /* 移動フェーズ：仲間が隣接していれば動かない。いなければ最寄り仲間へ向かう */
      if (!_attackOnly && !_movementLocked) {
        const _gaAdjAlly = dg.monsters.some(o => o !== m && Math.abs(o.x - m.x) <= 1 && Math.abs(o.y - m.y) <= 1);
        if (!_gaAdjAlly) {
          let _gaTx = pl.x, _gaTy = pl.y, _gaNear = Infinity;
          for (const _gm of dg.monsters) {
            if (_gm === m) continue;
            const _gd = Math.max(Math.abs(_gm.x - m.x), Math.abs(_gm.y - m.y));
            if (_gd < _gaNear) { _gaNear = _gd; _gaTx = _gm.x; _gaTy = _gm.y; }
          }
          const _gaNext = bfsNext(map, [], m.x, m.y, _gaTx, _gaTy, m, 40, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
          if (_gaNext &&
              !dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _gaNext.x && pc.y === _gaNext.y) &&
              !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _gaNext.x, _gaNext.y)) &&
              !(_gaNext.x === pl.x && _gaNext.y === pl.y)) {
            m.dir = { x: _gaNext.x - m.x, y: _gaNext.y - m.y };
            m.x = _gaNext.x; m.y = _gaNext.y;
          }
        }
      }
      return;
    }

    const tx = canSee ? pl.x : m.lastPx;
    const ty = canSee ? pl.y : m.lastPy;

    /* ── わてり：水上限定のため、部屋内では射線合わせを優先する ── */
    if (!_attackOnly && !_movementLocked && canSee && _sameRoom &&
        m.subtype === "watergunner" && !m.sealed) {
      const _ralDx = pl.x - m.x, _ralDy = pl.y - m.y;
      const _inLineNow = _ralDx === 0 || _ralDy === 0 || Math.abs(_ralDx) === Math.abs(_ralDy);
      if (!_inLineNow) {
        const _alignCands = [];
        for (const [_amx, _amy] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
          const _anx = m.x + _amx, _any = m.y + _amy;
          if (m.waterOnly) {
            if (!inBounds(_anx, _any)) continue;
            if (map[_any][_anx] !== T.WATER && !dg.springs?.some(s => s.x === _anx && s.y === _any)) continue;
          } else {
            if (!isWalkable(map, _anx, _any, dg)) continue;
          }
          if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _anx && pc.y === _any)) continue;
          if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _anx, _any))) continue;
          if (_anx === pl.x && _any === pl.y) continue;
          const _dx2 = pl.x - _anx, _dy2 = pl.y - _any;
          if (_dx2 === 0 || _dy2 === 0 || Math.abs(_dx2) === Math.abs(_dy2)) {
            _alignCands.push({ x: _anx, y: _any, dist: Math.max(Math.abs(_dx2), Math.abs(_dy2)) });
          }
        }
        if (_alignCands.length > 0) {
          _alignCands.sort((a, b) => a.dist - b.dist);
          const _ab = _alignCands[0];
          m.dir = { x: _ab.x - m.x, y: _ab.y - m.y };
          m.x = _ab.x; m.y = _ab.y;
          if (_forceAlt) m.posHistory = [];
          return;
        }
      }
    }

    /* ── シオン・ザ・ダークブレット：プレイヤーから距離2を保つ ── */
    if (!_attackOnly && !_movementLocked && canSee && m.baseKind === "boss_darkbullet" && !m.sealed) {
      const _dbDx = pl.x - m.x, _dbDy = pl.y - m.y;
      const _dbDist = Math.max(Math.abs(_dbDx), Math.abs(_dbDy));

      if (_dbDist <= 1) {
        /* 隣接：最も遠ざかれる隣接マスへ移動 */
        const _farCands = [];
        for (const [_fdx, _fdy] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
          const _fnx = m.x + _fdx, _fny = m.y + _fdy;
          if (!isWalkable(map, _fnx, _fny, dg)) continue;
          if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _fnx, _fny))) continue;
          if (_fnx === pl.x && _fny === pl.y) continue;
          _farCands.push({ x: _fnx, y: _fny, dist: Math.max(Math.abs(pl.x - _fnx), Math.abs(pl.y - _fny)) });
        }
        _farCands.sort((a, b) => b.dist - a.dist);
        const _canEscape = _farCands.length > 0 && _farCands[0].dist > _dbDist;
        if (_canEscape) {
          const _fc = _farCands[0];
          m.dir = { x: _fc.x - m.x, y: _fc.y - m.y };
          m.x = _fc.x; m.y = _fc.y;
          sionDialogue(m, dg, pl, ml, { isFiring: false, attackOnly: _attackOnly });
          return;
        }
        /* 逃げ場なし：近接攻撃 */
        if (!_moveOnly && !_plOnSanc &&
            m.turnAttacks < monEffectiveMaxAttacks(m)) {
          m.turnAttacks++;
          monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
        }
        sionDialogue(m, dg, pl, ml, { isFiring: false, attackOnly: _attackOnly });
        return;
      }

      if (_dbDist === 2) {
        /* 距離2：直線上でなければ直線上かつ距離2になれるマスへ移動 */
        const _inLineNow = _dbDx === 0 || _dbDy === 0 || Math.abs(_dbDx) === Math.abs(_dbDy);
        if (!_inLineNow) {
          const _alignCands = [];
          for (const [_amx, _amy] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
            const _anx = m.x + _amx, _any = m.y + _amy;
            if (!isWalkable(map, _anx, _any, dg)) continue;
            if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _anx, _any))) continue;
            if (_anx === pl.x && _any === pl.y) continue;
            const _d2x = pl.x - _anx, _d2y = pl.y - _any;
            const _newDist = Math.max(Math.abs(_d2x), Math.abs(_d2y));
            if (_newDist === 2 && (_d2x === 0 || _d2y === 0 || Math.abs(_d2x) === Math.abs(_d2y))) {
              _alignCands.push({ x: _anx, y: _any });
            }
          }
          if (_alignCands.length > 0) {
            const _ab = _alignCands[Math.floor(Math.random() * _alignCands.length)];
            m.dir = { x: _ab.x - m.x, y: _ab.y - m.y };
            m.x = _ab.x; m.y = _ab.y;
          }
        }
        sionDialogue(m, dg, pl, ml, { isFiring: false, attackOnly: _attackOnly });
        return;
      }

      /* 距離3以上：プレイヤーに近づくがチェビシェフ距離2未満には踏み込まない */
      const _dbNext = bfsNext(map, [], m.x, m.y, pl.x, pl.y, m, 40, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
      if (_dbNext) {
        const _newDist = Math.max(Math.abs(pl.x - _dbNext.x), Math.abs(pl.y - _dbNext.y));
        if (_newDist >= 2 && !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _dbNext.x, _dbNext.y))) {
          m.dir = { x: _dbNext.x - m.x, y: _dbNext.y - m.y };
          m.x = _dbNext.x; m.y = _dbNext.y;
        }
      }
      sionDialogue(m, dg, pl, ml, { isFiring: false, attackOnly: _attackOnly });
      return;
    }

    /* ── 術師：プレイヤーから距離3を保ち、それ以上近づかない ── */
    if (!_attackOnly && !_movementLocked && canSee && m.randomStatusWands && !m.sealed) {
      const _keep = 3;
      const _sdx = pl.x - m.x, _sdy = pl.y - m.y;
      const _sDist = Math.max(Math.abs(_sdx), Math.abs(_sdy));
      const _sLined = (dx, dy) => dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
      const _sCands = (pred) => {
        const list = [];
        for (const [_mx, _my] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
          const _nx = m.x + _mx, _ny = m.y + _my;
          if (!isWalkable(map, _nx, _ny, dg)) continue;
          if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _nx && pc.y === _ny)) continue;
          if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _nx, _ny))) continue;
          if (_nx === pl.x && _ny === pl.y) continue;
          const _ndx = pl.x - _nx, _ndy = pl.y - _ny;
          const _nd = Math.max(Math.abs(_ndx), Math.abs(_ndy));
          if (pred(_nd, _ndx, _ndy)) list.push({ x: _nx, y: _ny, dist: _nd, lined: _sLined(_ndx, _ndy) });
        }
        return list;
      };
      if (_sDist < _keep) {
        const _far = _sCands((nd) => nd > _sDist);
        _far.sort((a, b) => b.dist - a.dist || (b.lined ? 1 : 0) - (a.lined ? 1 : 0));
        if (_far.length > 0 && _far[0].dist > _sDist) {
          const _fc = _far[0];
          m.dir = { x: _fc.x - m.x, y: _fc.y - m.y };
          m.x = _fc.x; m.y = _fc.y;
          return;
        }
        if (!_moveOnly && _sDist <= 1 && !_plOnSanc &&
            m.turnAttacks < monEffectiveMaxAttacks(m)) {
          m.turnAttacks++;
          monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
        }
        return;
      }
      if (_sDist === _keep) {
        if (!_sLined(_sdx, _sdy)) {
          const _align = _sCands((nd, ndx, ndy) => nd === _keep && _sLined(ndx, ndy));
          if (_align.length > 0) {
            const _ab = _align[Math.floor(Math.random() * _align.length)];
            m.dir = { x: _ab.x - m.x, y: _ab.y - m.y };
            m.x = _ab.x; m.y = _ab.y;
          }
        }
        return;
      }
      const _sNext = bfsNext(map, [], m.x, m.y, pl.x, pl.y, m, 40, dg.pentacles, _effFloat, null, false, dg.rooms, dg);
      if (_sNext) {
        const _newDist = Math.max(Math.abs(pl.x - _sNext.x), Math.abs(pl.y - _sNext.y));
        if (_newDist >= _keep && !dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _sNext.x, _sNext.y))) {
          m.dir = { x: _sNext.x - m.x, y: _sNext.y - m.y };
          m.x = _sNext.x; m.y = _sNext.y;
        }
      }
      return;
    }

    /* オーク系の力溜め：隣接中に行動を消費して予約し、次の1ターンだけ防御無視で攻撃する。 */
    if (m.baseKind === "orc" && m.powerChargeReady && m.sealed) {
      delete m.powerChargeReady;
    }
    if (m.baseKind === "orc" && m.powerChargeReady && !_moveOnly && !m.sealed) {
      delete m.powerChargeReady;
      if (_adjPl && !_plInvis && !m.sealed && !_plOnBlessedSanc &&
          m.turnAttacks < monEffectiveMaxAttacks(m)) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, {
          ignoreDefense: true,
          criticalLabel: true,
          onPlayerHit: _onHit,
          onPlayerMiss: _onMiss,
          luFn: _luFn,
        });
        return;
      }
    }
    if (m.baseKind === "orc" && m.powerChargeReady && _moveOnly && !_adjPl) {
      delete m.powerChargeReady;
    }
    if (m.baseKind === "orc" && !m.powerChargeReady && !_moveOnly && _adjPl && !_plInvis &&
        !m.sealed && !_plOnBlessedSanc && m.turnAttacks < monEffectiveMaxAttacks(m) &&
        (m.alwaysUseSpecial || Math.random() < 0.25)) {
      m.turnAttacks++;
      m.powerChargeReady = true;
      ml.push(`${m.name}が力を溜めた！次の攻撃が痛恨の一撃になる！`);
      return;
    }

    /* adjacent attack：隣接していれば canSee 不問（透明時は _plInvis で除外済み） */
    const _strifeRingTarget = strifeRingTarget(m, dg, pl);
    if (_strifeRingTarget && (_strifeRingTarget === pl || !_strifePlayerThreat) &&
        !m._rangedAttackThisTurn && !_rangedAttackReady) {
      if (_moveOnly) return;
      performStrifeRingAttack(m, _strifeRingTarget, dg, pl, ml, opts);
      return;
    }
    if (_adjPl && !_plInvis) {
      if (_moveOnly) return; /* moveOnlyフェーズ：隣接済みなので移動しない */
      /* 聖域チェック：プレイヤーが聖域の上なら攻撃不可 */
      if (_plOnSanc) return;
      while (m.turnAttacks < monEffectiveMaxAttacks(m) && m.hp > 0 && pl.hp > 0) {
        m.turnAttacks++;
        monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
      }
      return;
    }

    if (_attackOnly || _movementLocked) return; /* attackOnlyフェーズ・移動封じ中：移動しない */
    if (isStationaryMonster(m)) return; /* 静止型は通常移動しない */

    /* move toward target */
    /* BFSで最短経路を求める。部屋内での壁ぶつかりを防ぎ、通路への最適経路を辿る。 */
    /* わてりは水タイル・泉のみ、ワッカ系は水タイルも含む歩行可能マスへ移動 */
    const _wateriFilter = m.waterOnly
      ? (nx, ny) => {
          if (!inBounds(nx, ny) || !isWalkable(map, nx, ny, dg)) return false;
          return map[ny][nx] === T.WATER || (dg.springs?.some(s => s.x === nx && s.y === ny) ?? false);
        }
      : monEffectiveWaterWalker(m)
        ? (nx, ny) => isWalkable(map, nx, ny, dg)
        : monsterBodySize(m) > 1 ? _canMoveTo : null;
    /* fallbackNearest: 完全到達不可でもプレイヤー方向へ寄る */
    let next = bfsNext(map, [], m.x, m.y, tx, ty, m, 60, dg.pentacles, _effFloat, _wateriFilter, true, dg.rooms, dg);
    /* 認識中なのに距離が縮まない／経路なし → 転送陣経由で接近 */
    if (canSee && !_plInvis) {
      const _curD = Math.max(Math.abs(pl.x - m.x), Math.abs(pl.y - m.y));
      const _nextD = next ? Math.max(Math.abs(pl.x - next.x), Math.abs(pl.y - next.y)) : Infinity;
      if (!next || _nextD >= _curD) {
        const _pads = (dg.pentacles || []).filter(pc =>
          pc.kind === "fixed_portal" || (pc.kind === "portal" && !pc.cursed && !pc.fixed));
        let _bestToPad = null, _bestPairD = _curD;
        for (const _pad of _pads) {
          if (m.x === _pad.x && m.y === _pad.y) continue; /* 陣上は Phase2.5 に任せる */
          let _dest = null;
          if (_pad.kind === "fixed_portal") {
            _dest = (dg.pentacles || []).find(pc =>
              pc.kind === "fixed_portal" && pc.pairId === _pad.pairId && pc !== _pad);
          } else {
            _dest = (dg.pentacles || []).find(pc =>
              pc !== _pad && pc.kind === "portal" && !pc.cursed && !pc.fixed);
          }
          if (!_dest) continue;
          const _pairD = Math.max(Math.abs(pl.x - _dest.x), Math.abs(pl.y - _dest.y));
          if (_pairD >= _bestPairD) continue;
          const _toPad = bfsNext(map, [], m.x, m.y, _pad.x, _pad.y, m, 60, dg.pentacles, _effFloat, _wateriFilter, false, dg.rooms, dg);
          if (!_toPad) continue;
          _bestPairD = _pairD;
          _bestToPad = _toPad;
        }
        if (_bestToPad) next = _bestToPad;
      }
    }
    if (next && !inMagicSealRoom(m.x, m.y, dg) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === next.x && pc.y === next.y)) return;
    if (next) {
      if (next.x === pl.x && next.y === pl.y) {
        /* 聖域チェック：プレイヤーが聖域の上なら攻撃不可 */
        if (_plOnSanc) return;
        m.dir = { x: next.x - m.x, y: next.y - m.y };
        if (!_moveOnly) {
          while (m.turnAttacks < monEffectiveMaxAttacks(m) && m.hp > 0 && pl.hp > 0) {
            m.turnAttacks++;
            monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
          }
        }
        return;
      }
      if (canPlaceMonsterBody(dg, m, next.x, next.y, pl)) {
        m.dir = { x: next.x - m.x, y: next.y - m.y };
        m.x = next.x;
        m.y = next.y;
        delete m._blockedSwapTurns;
        if (monHasFlameMantle(m)) _fireDemonBurnItems(m, dg, ml, pl);
        if (m.baseKind === "gelcube") _gelCubeAbsorbItems(m, dg, ml);
        if (_forceAlt) m.posHistory = [];
        return;
      }
      /* 次マスが別モンスターに占有 */
      /* 長時間道を塞がれ、かつ対向（互いに相手のマスへ向かっている）場合のみ位置を交換してデッドロック解消 */
      const _blocker = dg.monsters.find(o => o !== m && monsterOccupiesCell(o, next.x, next.y));
      if (trySwapWithBlocker(m, _blocker, next, dg, map, pl, ml)) {
        return;
      }
      /* 塞がれた場合：チェビシェフ距離でソートして隣接を維持できる方向を選ぶ */
      const _curDist = Math.max(Math.abs(tx - m.x), Math.abs(ty - m.y));
      const _altMoves = [];
      for (const [_adx, _ady] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
        const _anx = m.x + _adx, _any = m.y + _ady;
        if (_anx === next.x && _any === next.y) continue;
        if (m.waterOnly) {
          if (!inBounds(_anx, _any)) continue;
          if (map[_any][_anx] !== T.WATER && !dg.springs?.some(s => s.x === _anx && s.y === _any)) continue;
        } else {
          if (!canEnter(map, _anx, _any, _effFloat, dg, monEffectiveWaterWalker(m))) continue;
        }
        if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _anx && pc.y === _any)) continue;
        if (!canPlaceMonsterBody(dg, m, _anx, _any, pl)) continue;
        if (_adx !== 0 && _ady !== 0) {
          if (!canEnter(map, m.x + _adx, m.y, _effFloat, dg, monEffectiveWaterWalker(m)) &&
              !canEnter(map, m.x, m.y + _ady, _effFloat, dg, monEffectiveWaterWalker(m))) continue;
        }
        const _nd = Math.max(Math.abs(tx - _anx), Math.abs(ty - _any));
        if (_nd <= _curDist) _altMoves.push({ x: _anx, y: _any, dist: _nd });
      }
      if (_altMoves.length > 0) {
        _altMoves.sort((a, b) => a.dist - b.dist);
        const _ab = _altMoves[0];
        if (_ab.x === pl.x && _ab.y === pl.y) {
          if (!_moveOnly && !_plOnSanc) {
            m.dir = { x: _ab.x - m.x, y: _ab.y - m.y };
            while (m.turnAttacks < monEffectiveMaxAttacks(m) && m.hp > 0 && pl.hp > 0) {
              m.turnAttacks++;
              monsterAttackPlayer(m, dg, pl, ml, d => `${m.name}の攻撃！${d}ダメージ！`, { onPlayerHit: _onHit, onPlayerMiss: _onMiss, luFn: _luFn });
            }
          }
          return;
        }
        m.dir = { x: _ab.x - m.x, y: _ab.y - m.y };
        m.x = _ab.x; m.y = _ab.y;
        delete m._blockedSwapTurns;
        if (monHasFlameMantle(m)) _fireDemonBurnItems(m, dg, ml, pl);
        if (m.baseKind === "gelcube") _gelCubeAbsorbItems(m, dg, ml);
        return;
      }
      m._blockedSwapTurns = (m._blockedSwapTurns || 0) + 1;
      return; /* 前の敵が動けない場合は自然なキューイングで待機 */
    }
    /* BFS 経路なし（壁で完全遮断）：_forceAlt 時のみランダム脱出を試みる */
    if (_forceAlt) {
      const _fd4 = shuffle([[0,-1],[0,1],[-1,0],[1,0]]);
      for (const [_fdx, _fdy] of _fd4) {
        const _fnx = m.x + _fdx, _fny = m.y + _fdy;
        if (m.waterOnly) {
          if (!inBounds(_fnx, _fny)) continue;
          if (map[_fny][_fnx] !== T.WATER && !dg.springs?.some(s => s.x === _fnx && s.y === _fny)) continue;
        } else if (!canEnter(map, _fnx, _fny, _effFloat, dg, monEffectiveWaterWalker(m))) continue;
        if (_fnx === pl.x && _fny === pl.y) continue;
        if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _fnx && pc.y === _fny)) continue;
        if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _fnx, _fny))) continue;
        if (monsterBodySize(m) > 1 && !canPlaceMonsterBody(dg, m, _fnx, _fny, pl)) continue;
        m.dir = { x: _fdx, y: _fdy };
        m.x = _fnx; m.y = _fny;
        if (monHasFlameMantle(m)) _fireDemonBurnItems(m, dg, ml, pl);
        if (m.baseKind === "gelcube") _gelCubeAbsorbItems(m, dg, ml);
        m.posHistory = [];
        return;
      }
      m.posHistory = [];
    }
  } else if (!_attackOnly && !_movementLocked) {
    /* ===== 未覚醒：パトロール ===== */
    if (isStationaryMonster(m)) return;
    /* waterOnlyモンスターは水上のみ移動可能なため、未覚醒時はその場で待機 */
    if (m.waterOnly) return;
    /* grabberは覚醒前も動かない */
    if (isStationaryGrabber(m)) return;
    const room = findRoom(rooms, m.x, m.y);
    const _arrived = m.patrolTarget &&
      m.x === m.patrolTarget.x && m.y === m.patrolTarget.y;

    /* ターゲット到着・未設定・稀なリセット → 次の目標を選ぶ */
    if (_arrived || !m.patrolTarget || Math.random() < 0.02) {
      /* 直前に訪れたターゲットを記録（往復防止に使う） */
      if (_arrived) m.lastPatrolTarget = { x: m.patrolTarget.x, y: m.patrolTarget.y };
      m.patrolTarget = null;

      if (room) {
        /* ── 別の部屋をランダムに目標にする（フロア全体を徘徊） ── */
        const otherRooms = rooms.filter(r => r !== room);
        if (otherRooms.length > 0) {
          /* 直前に訪れた部屋を優先除外（往復防止） */
          const _prev = m.lastPatrolTarget;
          const destCands = _prev
            ? otherRooms.filter(r => !(r.x <= _prev.x && _prev.x < r.x + r.w && r.y <= _prev.y && _prev.y < r.y + r.h))
            : otherRooms;
          const destRoom = pick(destCands.length > 0 ? destCands : otherRooms);
          /* 目標部屋内のランダムなフロアタイルを選ぶ */
          for (let _a = 0; _a < 30; _a++) {
            const _tx = rng(destRoom.x, destRoom.x + destRoom.w - 1);
            const _ty = rng(destRoom.y, destRoom.y + destRoom.h - 1);
            if (isWalkable(map, _tx, _ty, dg)) { m.patrolTarget = { x: _tx, y: _ty }; break; }
          }
        }
        if (!m.patrolTarget) {
          /* フォールバック：部屋の出口タイルを目標に */
          const exits = [];
          for (let ex = room.x; ex < room.x + room.w; ex++) {
            if (isWalkable(map, ex, room.y - 1, dg))     exits.push({ x: ex, y: room.y - 1 });
            if (isWalkable(map, ex, room.y + room.h, dg)) exits.push({ x: ex, y: room.y + room.h });
          }
          for (let ey = room.y; ey < room.y + room.h; ey++) {
            if (isWalkable(map, room.x - 1, ey, dg))     exits.push({ x: room.x - 1, y: ey });
            if (isWalkable(map, room.x + room.w, ey, dg)) exits.push({ x: room.x + room.w, y: ey });
          }
          if (exits.length > 0) {
            const _prev = m.lastPatrolTarget;
            const cands = _prev ? exits.filter(e => e.x !== _prev.x || e.y !== _prev.y) : exits;
            m.patrolTarget = pick(cands.length > 0 ? cands : exits);
          }
        }
      } else {
        /* 廊下・壁破壊後エリア：来た方向の逆を避けて進行方向を決定 */
        const dirs4 = [[0,1],[0,-1],[1,0],[-1,0]];
        const open = dirs4.filter(([dx,dy]) => isWalkable(map, m.x + dx, m.y + dy, dg));
        /* m.dir の逆方向（戻る方向）を除外 */
        const notRev = m.dir
          ? open.filter(([dx,dy]) => !(dx === -m.dir.x && dy === -m.dir.y))
          : open;
        const chosen = pick(notRev.length > 0 ? notRev : open);
        if (chosen) {
          /* 選んだ方向の廊下を実際に走査し、最初の壁手前の床タイルを目標にする */
          let _ptx = m.x, _pty = m.y;
          for (let _s = 1; _s <= 16; _s++) {
            const _nx = m.x + chosen[0] * _s, _ny = m.y + chosen[1] * _s;
            if (!isWalkable(map, _nx, _ny, dg)) break;
            _ptx = _nx; _pty = _ny;
          }
          m.patrolTarget = { x: _ptx, y: _pty };
        }
      }
    }

    /* BFSで1歩進む（壁のみ障害物、モンスターは無視して経路探索） */
    /* ── 壁掘り：未覚醒時に30%でランダムな隣接壁を掘る（掘ったターンは移動しない） ── */
    if (m.wallDigger && Math.random() < 0.3) {
      const _rdDirs = shuffle([[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]);
      for (const [_rddx, _rddy] of _rdDirs) {
        const _rdnx = m.x + _rddx, _rdny = m.y + _rddy;
        if (_rdnx <= 0 || _rdnx >= MW - 1 || _rdny <= 0 || _rdny >= MH - 1) continue;
        if (dg.map[_rdny][_rdnx] === T.WALL) {
          dg.map[_rdny][_rdnx] = T.FLOOR;
          ml.push(`${m.name}が壁を掘った。`);
          return;
        }
      }
    }
    if (m.patrolTarget) {
      const _patrolTileFilter = monEffectiveWaterWalker(m)
        ? (x, y) => isWalkable(map, x, y, dg)
        : null;
      const next = bfsNext(map, [], m.x, m.y,
        m.patrolTarget.x, m.patrolTarget.y, m, 100, dg.pentacles, _effFloat, _patrolTileFilter, false, dg.rooms, dg);
      if (next && !(next.x === pl.x && next.y === pl.y) &&
          !((!inMagicSealRoom(m.x, m.y, dg)) && dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === next.x && pc.y === next.y))) {
        if (!dg.monsters.some(o => o !== m && monsterOccupiesCell(o, next.x, next.y)) &&
            (monsterBodySize(m) <= 1 || canPlaceMonsterBody(dg, m, next.x, next.y, pl))) {
          m.dir = { x: next.x - m.x, y: next.y - m.y };
          m.x = next.x; m.y = next.y;
          return;
        }
        /* 次マスが別モンスターに占有 → ランダムな隣接空きタイルへ横ずれ */
        m.patrolTarget = null;
        const _tryDirs4 = shuffle([[0,1],[0,-1],[1,0],[-1,0]]);
        let _sidestepped = false;
        for (const [_adx, _ady] of _tryDirs4) {
          const _anx = m.x + _adx, _any = m.y + _ady;
          if (!isWalkable(map, _anx, _any, dg)) continue;
          if (_anx === pl.x && _any === pl.y) continue;
          if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _anx && pc.y === _any)) continue;
          if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _anx, _any))) continue;
          if (monsterBodySize(m) > 1 && !canPlaceMonsterBody(dg, m, _anx, _any, pl)) continue;
          m.dir = { x: _adx, y: _ady };
          m.x = _anx; m.y = _any;
          _sidestepped = true;
          break;
        }
        if (!_sidestepped && m.dir) m.dir = { x: -m.dir.x, y: -m.dir.y };
        if (_sidestepped) return;
        if (!_forceAlt) return;
      }
      /* BFS経路なし（壁で遮断）→ 次ターンで目標を再選択 */
      if (!_forceAlt) { m.patrolTarget = null; return; }
      m.patrolTarget = null;
    }
    /* ===== パトロール詰まり脱出（_forceAlt 時のみ）===== */
    if (_forceAlt) {
      const _fd4 = shuffle([[0,-1],[0,1],[-1,0],[1,0]]);
      for (const [_fdx, _fdy] of _fd4) {
        const _fnx = m.x + _fdx, _fny = m.y + _fdy;
        if (!isWalkable(map, _fnx, _fny, dg)) continue;
        if (_fnx === pl.x && _fny === pl.y) continue;
        if (dg.pentacles?.some(pc => pc.kind === "sanctuary" && pc.x === _fnx && pc.y === _fny)) continue;
        if (dg.monsters.some(o => o !== m && monsterOccupiesCell(o, _fnx, _fny))) continue;
        if (monsterBodySize(m) > 1 && !canPlaceMonsterBody(dg, m, _fnx, _fny, pl)) continue;
        m.dir = { x: _fdx, y: _fdy };
        m.x = _fnx; m.y = _fny;
        m.posHistory = [];
        m.patrolTarget = null;
        return;
      }
      m.posHistory = [];
      m.patrolTarget = null;
    }
  }
}
