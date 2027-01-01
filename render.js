import { TI, rng } from "./utils.js";
import { getIdentKey, potOccupancyCount } from "./items.js";
import { generateSessionFloor } from "./floorGeneration.js";
import { placeFallenEntities } from "./pitfallPlacement.js";

/* Tile name mapping — place images at CUSTOM_TILE_PATH/{name}.png to override spritesheet */
export const TILE_NAMES = {
  0: "wall",
  1: "floor",
  2: "stairs_down",
  3: "stairs_up",
  4: "corridor",
  5: "player",
  6: "rat",
  7: "kobold",
  8: "goblin",
  9: "skeleton",
  10: "zombie",
  11: "orc",
  12: "snake",
  13: "troll",
  14: "dragon",
  15: "vampire",
  16: "potion",
  17: "potion2",
  18: "scroll",
  19: "food",
  20: "weapon",
  21: "armor",
  22: "gold",
  23: "arrow",
  24: "wand",
  25: "trap_mine",
  26: "trap_arrow",
  27: "trap_pit",
  28: "trap_rust",
  29: "trap_spin",
  30: "trap_sleep",
  31: "spring",
  32: "pot",
  33: "player_down",
  34: "player_up",
  35: "player_left",
  36: "player_right",
  37: "shopkeeper",
  38: "bigbox",
  39: "archer",
  40: "wizard",
  41: "magic_marker",
  45: "trap_poison_arrow",
  46: "trap_summon",
  47: "trap_slow",
  48: "trap_seal",
  49: "trap_steal",
  50: "trap_hunger",
  51: "trap_blowback",
  52: "gargoyle",
  53: "imp",
  54: "wind_mage",
  55: "shaman",
  56: "wolf",
  57: "golem",
  58: "demon",
  59: "guard",
  60: "ring",
  61: "firedemon",
  42: "pen",
  43: "spellbook",
  62: "player_down_left",
  63: "player_down_right",
  64: "player_up_left",
  65: "player_up_right",
  66: "food_cooked",
  44: "witchdoctor",
  67: "wokka",
  68: "rockspirit",
  69: "thief",
  70: "runner",
  71: "trap_shadow",
  72: "trap_rockfall",
  73: "trap_timebomb",
  74: "pentacle",
  75: "rustbug",
  76: "walldigger",
  77: "slime",
  78: "puller",
  79: "gelcube",
  80: "synthmonster",
  81: "confusemage",
  82: "sleepmage",
  83: "warpmage",
  84: "trap_bewitch",
  85: "trap_darkness",
  86: "trapmaster",
  93: "wateri",
  94: "trap_rot",
  120: "trap_mp_absorb",
  121: "trap_strong_arrow",
  122: "trap_float",
  123: "trap_oil",
  124: "trap_unident",
  125: "trap_alarm",
  126: "trap_multiply",
  127: "trap_confuse",
  132: "trap_watergun",
  133: "trap_trip",
  134: "breakable_wall",
  135: "outer_wall",
  136: "water",
  74: "pentacle",
  107: "bones",
  129: "statue",
  130: "fixed_portal",
  4001: "item_potion_category",
  4002: "item_bottle",
  4003: "item_pen_category",
  214: "tanuki",
  215: "floating_eye",
  87: "aquamarine", 88: "ruby", 89: "sapphire", 90: "emerald", 91: "topaz", 92: "amethyst", 101: "diamond", 102: "opal",
  184: "garnet", 185: "lapis_lazuli", 186: "turquoise", 187: "moonstone", 188: "black_onyx", 189: "alexandrite",
  181: "dodgemole",
  190: "goal_orb", 191: "goal_crimson_stone", 192: "goal_crown", 193: "goal_forbidden_tome",
  194: "wind_hole_right", 195: "wind_hole_down_right", 196: "wind_hole_down", 197: "wind_hole_down_left",
  198: "wind_hole_left", 199: "wind_hole_up_left", 200: "wind_hole_up", 201: "wind_hole_up_right",
  108: "grabber",
  109: "leprechaun",
  110: "sign",
  111: "rakugaki",
  112: "tattoobird",
  113: "splitslime",
  114: "bombslime",
  115: "crystalslime",
  116: "hammerogre",
  117: "berserker",
  118: "gacha_machine",
  207: "altar",
  208: "dimensional_vault",
  209: "ice_cream",
  210: "trap_trap",
  211: "trap_item_monster",
  212: "trap_haste",
  213: "trap_unequip",
  216: "trap_level_down",
  217: "water_flower",
  218: "homing_projectile",
  219: "crawling_bomb_rolling",
  220: "homing_projectile_enemy",
  221: "giant_eel",
  222: "sea_devil",
  224: "king_behinmos",
  225: "haunted_willow",
  255: "gwen",
  256: "gwen_veteran",
  257: "flock",
  258: "flock_revenge",
  260: "altar_priest",
  261: "pyrobolos",
  262: "kraken_bio",
  263: "hexachromatic",
  264: "omega",
  265: "shinryu",
  266: "absolute_virtue",
  267: "hitokuibako",
  [TI.STONE_PROJECTILE]: "stone_projectile",
  [TI.ICE_CHUNK]: "ice_chunk",
  230: "loxonin",
  231: "sleeping_lion",
  234: "pot_crab_raider",
  235: "hermit_crab",
  236: "sylph",
  237: "fire_cook",
  238: "mushroom_poison",
  239: "mushroom_sleep",
  240: "mushroom_confuse",
  241: "machodragon",
  242: "machodragon_lv2",
  243: "machodragon_lv3",
  244: "manaeater",
  245: "manaeater_lv2",
  246: "manaeater_lv3",
  163: "potionthrower",
  247: "itemthrower",
  248: "mimic",
  249: "timeout_punisher",
  250: "battering_ram",
  251: "chiranikuttsunnoku",
  252: "taisaijin",
  253: "ohplenty",
  254: "mireu",
  259: "korgon",
};
export const CUSTOM_TILE_PATH = "./tiles";
export const customTileImages = {};
/* 店主・警備員・祭壇・宝物庫は1マスに収めつつ、主人公と釣り合う存在感で描く。 */
const LARGE_FIXTURE_TILE_IDS = new Set([37, 59, 207, 208, 260]);
const GWEN_SPRITE_TILE_IDS = new Set([255, 256]);
const CRISP_MONSTER_TILE_IDS = new Set([257, 258, 259, 261, 262, 263, 264, 265, 266, 267]);
export function clearCustomTileImages() {
  for (const k of Object.keys(customTileImages)) delete customTileImages[k];
}
export const ST = 16;

export const TILE_RENDER = {
  0: { bg: "#1a1a22", fg: "#3a3a4a", ch: "#" },
  1: { bg: "#0c0c14", fg: "#252530", ch: "." },
  2: { bg: "#0c0c14", fg: "#0ff", ch: ">" },
  3: { bg: "#0c0c14", fg: "#0f0", ch: "<" },
  4: { bg: "#080810", fg: "#1a1a22", ch: ":" },
  5: { bg: null, fg: "#ffe030", ch: "@" },
  6: { bg: null, fg: "#c08050", ch: "r" },
  7: { bg: null, fg: "#80e0ff", ch: "i" },
  8: { bg: null, fg: "#40a070", ch: "g" },
  9: { bg: null, fg: "#c0c0b0", ch: "s" },
  10: { bg: null, fg: "#60a050", ch: "z" },
  11: { bg: null, fg: "#e07030", ch: "k" },
  12: { bg: null, fg: "#40b040", ch: "~" },
  13: { bg: null, fg: "#806030", ch: "T" },
  14: { bg: null, fg: "#f04020", ch: "D" },
  15: { bg: null, fg: "#9040d0", ch: "V" },
  16: { bg: null, fg: "#f050e0", ch: "!" },
  17: { bg: null, fg: "#f090f0", ch: "!" },
  18: { bg: null, fg: "#e8e060", ch: "?" },
  19: { bg: null, fg: "#50c050", ch: "%" },
  20: { bg: null, fg: "#a0a0a0", ch: "/" },
  21: { bg: null, fg: "#5090c0", ch: "[" },
  22: { bg: null, fg: "#f0d000", ch: "$" },
  23: { bg: null, fg: "#d0a050", ch: "|" },
  24: { bg: null, fg: "#a050f0", ch: "\\" },
  25: { bg: null, fg: "#f03030", ch: "^" },
  26: { bg: null, fg: "#f08030", ch: "^" },
  121: { bg: null, fg: "#ffb040", ch: "^" },
  122: { bg: null, fg: "#80e0ff", ch: "^" },
  123: { bg: null, fg: "#c8a020", ch: "^" },
  124: { bg: null, fg: "#a0a0ff", ch: "^" },
  125: { bg: null, fg: "#ff6060", ch: "^" },
  126: { bg: null, fg: "#60ff90", ch: "^" },
  127: { bg: null, fg: "#dd66ff", ch: "^" },
  132: { bg: null, fg: "#20c0ff", ch: "^" },
  133: { bg: null, fg: "#80e0a0", ch: "^" }, /* 転倒の罠 */
  27: { bg: null, fg: "#804040", ch: "^" },
  28: { bg: null, fg: "#909090", ch: "^" },
  29: { bg: null, fg: "#4080f0", ch: "^" },
  30: { bg: null, fg: "#80f040", ch: "^" },
  31: { bg: "#1a3a5a", fg: "#4af", ch: "♨" },
  32: { bg: "#3a2a1a", fg: "#7a5a2a", ch: "壺" },
  37: { bg: null, fg: "#f0c040", ch: "S" },
  38: { bg: "#1a1008", fg: "#c07830", ch: "B" },
  39: { bg: null, fg: "#e09030", ch: "A" },
  40: { bg: null, fg: "#60a0ff", ch: "W" },
  41: { bg: null, fg: "#ff80c0", ch: "P" },
  42: { bg: null, fg: "#a060ff", ch: "◇" },
  43: { bg: null, fg: "#88aaff", ch: "+" },
  44: { bg: null, fg: "#b020e0", ch: "C" },
  45: { bg: null, fg: "#60d060", ch: "^" },
  46: { bg: null, fg: "#d020d0", ch: "^" },
  47: { bg: null, fg: "#20d0d0", ch: "^" },
  48: { bg: null, fg: "#8040e0", ch: "^" },
  49: { bg: null, fg: "#d0d020", ch: "^" },
  50: { bg: null, fg: "#d06000", ch: "^" },
  51: { bg: null, fg: "#20e0c0", ch: "^" },
  52: { bg: null, fg: "#888888", ch: "G" },
  53: { bg: null, fg: "#ff4466", ch: "i" },
  54: { bg: null, fg: "#40e0ff", ch: "M" },
  55: { bg: null, fg: "#88dd44", ch: "S" },
  56: { bg: null, fg: "#ddaa44", ch: "w" },
  57: { bg: null, fg: "#aaaaaa", ch: "O" },
  58: { bg: null, fg: "#cc2200", ch: "D" },
  59: { bg: null, fg: "#4488ee", ch: "g" },
  60: { bg: null, fg: "#c0a0ff", ch: "=" },
  61: { bg: null, fg: "#ff7722", ch: "F" },
  62: { bg: null, fg: "#ffe030", ch: "@" },
  63: { bg: null, fg: "#ffe030", ch: "@" },
  64: { bg: null, fg: "#ffe030", ch: "@" },
  65: { bg: null, fg: "#ffe030", ch: "@" },
  66: { bg: null, fg: "#ffb060", ch: "%" }, /* 調理済み食料 */
  67: { bg: null, fg: "#60d0e0", ch: "W" }, /* ワッカ */
  68: { bg: null, fg: "#aaaaaa", ch: "O" }, /* 岩の精霊 */
  69: { bg: null, fg: "#a06020", ch: "t" },
  70: { bg: null, fg: "#ff88cc", ch: "p" },
  71: { bg: null, fg: "#8040a0", ch: "^" },
  72: { bg: null, fg: "#a08040", ch: "^" },
  73: { bg: null, fg: "#f04040", ch: "^" },
  75: { bg: null, fg: "#c06010", ch: "R" },
  76: { bg: null, fg: "#888866", ch: "X" },
  77: { bg: null, fg: "#44cc44", ch: "s" },
  78: { bg: null, fg: "#aa44dd", ch: "P" },
  79: { bg: null, fg: "#88ddaa", ch: "G" },
  80: { bg: null, fg: "#ddcc44", ch: "Q" },
  81: { bg: null, fg: "#dd44ff", ch: "c" },
  82: { bg: null, fg: "#44ff88", ch: "z" },
  83: { bg: null, fg: "#ff9900", ch: "w" },
  84: { bg: null, fg: "#c040c0", ch: "^" },
  85: { bg: null, fg: "#2060a0", ch: "^" },
  86: { bg: null, fg: "#ff6020", ch: "F" },
  93: { bg: null, fg: "#20c0ff", ch: "W" },
  94: { bg: null, fg: "#8b4513", ch: "^" },
  120: { bg: null, fg: "#5080e8", ch: "^" },
  118: { bg: "#20202c", fg: "#ffd34d", ch: "G" },
  207: { bg: "#24152f", fg: "#d58cff", ch: "A" },
  208: { bg: "#24152f", fg: "#b874ff", ch: "V" },
  209: { bg: null, fg: "#f7b6d2", ch: "I" },
  210: { bg: null, fg: "#ff5050", ch: "^" },
  211: { bg: null, fg: "#c060ff", ch: "^" },
  212: { bg: null, fg: "#40ffc0", ch: "^" },
  213: { bg: null, fg: "#d0b060", ch: "^" },
  216: { bg: null, fg: "#ffd040", ch: "^" },
  217: { bg: null, fg: "#50e0d0", ch: "F" },
  221: { bg: null, fg: "#d0a040", ch: "E" }, /* 巨大ウナギ */
  222: { bg: null, fg: "#d060d0", ch: "S" }, /* うみのあくま */
  218: { bg: null, fg: "#4d9dff", ch: "*" },
  219: { bg: null, fg: "#ff6848", ch: "o" },
  220: { bg: null, fg: "#ff5868", ch: "*" },
  87:  { bg: null, fg: "#00ccee", ch: "*" }, /* アクアマリン (C) */
  88:  { bg: null, fg: "#ee2244", ch: "*" }, /* ルビー       (B) */
  89:  { bg: null, fg: "#4488ff", ch: "*" }, /* サファイア   (B) */
  90:  { bg: null, fg: "#22cc44", ch: "*" }, /* エメラルド   (B) */
  91:  { bg: null, fg: "#ffcc00", ch: "*" }, /* トパーズ     (C) */
  92:  { bg: null, fg: "#cc44ff", ch: "*" }, /* アメジスト   (C) */
  101: { bg: null, fg: "#e8f4ff", ch: "*" }, /* ダイヤモンド (A) */
  102: { bg: null, fg: "#ffaadd", ch: "*" }, /* オパール     (A) */
  184: { bg: null, fg: "#b52b4c", ch: "*" }, /* ガーネット */
  185: { bg: null, fg: "#3555bb", ch: "*" }, /* ラピスラズリ */
  186: { bg: null, fg: "#28c4c0", ch: "*" }, /* ターコイズ */
  187: { bg: null, fg: "#d9e7ff", ch: "*" }, /* ムーンストーン */
  188: { bg: null, fg: "#bfc5d0", ch: "*" }, /* ブラックオニキス */
  189: { bg: null, fg: "#55c8a0", ch: "*" }, /* アレキサンドライト */
  190: { bg: null, fg: "#fff0a0", ch: "O" }, /* 輝く宝玉 */
  191: { bg: null, fg: "#ee3344", ch: "M" }, /* 深紅の魔石 */
  192: { bg: null, fg: "#ffd04a", ch: "C" }, /* 伝説の王冠 */
  193: { bg: null, fg: "#b56cff", ch: "B" }, /* 深淵の禁書 */
  /* ===== ボス tier 5〜10 ===== */
  95:  { bg: null, fg: "#aa8833", ch: "B" }, /* 魔将軍  */
  96:  { bg: null, fg: "#ccccaa", ch: "B" }, /* 骸骨王  */
  97:  { bg: null, fg: "#ffaa00", ch: "B" }, /* 炎帝竜  */
  98:  { bg: null, fg: "#6600cc", ch: "B" }, /* 虚無の僧侶 */
  99:  { bg: null, fg: "#cc0022", ch: "B" }, /* 煉獄公  */
  100: { bg: null, fg: "#880088", ch: "B" }, /* 深淵神  */
  103: { bg: null, fg: "#aa77cc", ch: "b" }, /* コウモリ   */
  104: { bg: null, fg: "#bb8833", ch: "c" }, /* ムカデ     */
  105: { bg: null, fg: "#dd6633", ch: "B" }, /* 弾き師     */
  106: { bg: null, fg: "#cc44aa", ch: "S" }, /* 盗投士     */
  107: { bg: null, fg: "#888877", ch: "%" }, /* 骨         */
  108: { bg: null, fg: "#cc2255", ch: "G" }, /* からめ鬼   */
  109: { bg: null, fg: "#22aa44", ch: "L" }, /* レプラコーン */
  110: { bg: null, fg: "#8B4513", ch: "♦" }, /* 看板         */
  111: { bg: null, fg: "#cc44ff", ch: "m" }, /* ラクガキ魔   */
  112: { bg: null, fg: "#22ccff", ch: "B" }, /* タトゥーバード */
  113: { bg: null, fg: "#ff88aa", ch: "s" }, /* 分裂スライム  */
  114: { bg: null, fg: "#ffcc22", ch: "s" }, /* ボムスライム  */
  115: { bg: null, fg: "#aa66ff", ch: "s" }, /* 水晶スライム  */
  116: { bg: null, fg: "#cc8844", ch: "O" }, /* ハンマーオーガ*/
  117: { bg: null, fg: "#ee6622", ch: "B" }, /* バーサーカー  */
  /* 専用画像がない追加モンスターは、スタイル1では識別用の文字で表示 */
  137: { bg: null, fg: "#ff8844", ch: "F" }, /* フリージア */
  138: { bg: null, fg: "#c080ff", ch: "S" }, /* シオン */
  139: { bg: null, fg: "#b0b0c0", ch: "G" }, /* 深淵の番人 */
  140: { bg: null, fg: "#ff4466", ch: "M" }, /* 魔神王 */
  141: { bg: null, fg: "#ff6622", ch: "R" }, /* サラマンダー */
  142: { bg: null, fg: "#c0a080", ch: "T" }, /* ティターン */
  143: { bg: null, fg: "#40b8d8", ch: "K" }, /* クラーケン */
  144: { bg: null, fg: "#ff5522", ch: "2" }, /* 2ヘッドドラゴン */
  145: { bg: null, fg: "#80c8ff", ch: "G" }, /* ゴースト */
  146: { bg: null, fg: "#c89058", ch: "B" }, /* かいりきベア */
  147: { bg: null, fg: "#e06060", ch: "C" }, /* バリア蟹 */
  148: { bg: null, fg: "#e09030", ch: "A" }, /* アーチャー */
  149: { bg: null, fg: "#ffd040", ch: "T" }, /* ゴールドタイガー */
  150: { bg: null, fg: "#ff6020", ch: "F" }, /* 仕掛け花火師 */
  151: { bg: null, fg: "#ff6040", ch: "O" }, /* 足払い鬼 */
  152: { bg: null, fg: "#6040a0", ch: "D" }, /* ダークネス */
  153: { bg: null, fg: "#cc44aa", ch: "T" }, /* 盗投士 */
  154: { bg: null, fg: "#b08050", ch: "R" }, /* 岩砕き */
  155: { bg: null, fg: "#a0a0a0", ch: "G" }, /* ガーディアン */
  156: { bg: null, fg: "#70a0d0", ch: "D" }, /* 解装士 */
  157: { bg: null, fg: "#40e0ff", ch: "W" }, /* ウィンドメイジ */
  158: { bg: null, fg: "#c0a050", ch: "D" }, /* マイナーダイミョウ */
  159: { bg: null, fg: "#40c060", ch: "B" }, /* ボルガ */
  160: { bg: null, fg: "#d080e0", ch: "L" }, /* ルカチュウ */
  161: { bg: null, fg: "#40b040", ch: "S" }, /* 大蛇 */
  162: { bg: null, fg: "#60c8ff", ch: "I" }, /* 氷竜 */
  163: { bg: null, fg: "#60d060", ch: "P" }, /* 薬師 */
  164: { bg: null, fg: "#ff4466", ch: "i" }, /* インプ */
  165: { bg: null, fg: "#ffe060", ch: "*" }, /* スターライト */
  166: { bg: null, fg: "#c060ff", ch: "M" }, /* 魔法反射師 */
  167: { bg: null, fg: "#d0a050", ch: "M" }, /* アイテムモドキ */
  168: { bg: null, fg: "#ff8040", ch: "C" }, /* 突進角獣 */
  169: { bg: null, fg: "#d040d0", ch: "h" }, /* ほっちもぺ */
  170: { bg: null, fg: "#a06020", ch: "t" }, /* コソドロ */
  171: { bg: null, fg: "#f0a0d0", ch: "F" }, /* フクマル */
  172: { bg: null, fg: "#60d0e0", ch: "W" }, /* ワッカ */
  173: { bg: null, fg: "#d060ff", ch: "c" }, /* 混乱術師 */
  174: { bg: null, fg: "#80ddaa", ch: "G" }, /* ゼラチンキューブ */
  175: { bg: null, fg: "#60a0ff", ch: "W" }, /* ウィザード */
  176: { bg: null, fg: "#d0b060", ch: "Q" }, /* 合成獣 */
  177: { bg: null, fg: "#40c0d0", ch: "T" }, /* 引きダコ */
  178: { bg: null, fg: "#80b0ff", ch: "S" }, /* 眠り術師 */
  179: { bg: null, fg: "#a0a0a0", ch: "G" }, /* ガーゴイル */
  180: { bg: null, fg: "#ff7020", ch: "B" }, /* バーサーカー */
  204: { bg: null, fg: "#60c040", ch: "l" }, /* スネークマン */
  205: { bg: null, fg: "#40a0ff", ch: "k" }, /* 竜騎士 */
  206: { bg: null, fg: "#ff60a0", ch: "p" }, /* 危険な花びら */
  223: { bg: null, fg: "#b5b867", ch: "f" }, /* まずい魚系 */
  224: { bg: null, fg: "#c288e8", ch: "B" }, /* キングベヒんもス */
  225: { bg: null, fg: "#70a060", ch: "W" }, /* お化け柳 */
  255: { bg: null, fg: "#d8e5ff", ch: "G" }, /* グウェン */
  256: { bg: null, fg: "#f0d478", ch: "G" }, /* 勤勉なグウェン */
  257: { bg: null, fg: "#bd8dff", ch: "F" }, /* フロック */
  258: { bg: null, fg: "#ff4770", ch: "R" }, /* 逆襲のフロック */
  226: { bg: null, fg: "#90b85a", ch: "A" }, /* 冒険者・女性剣士 */
  227: { bg: null, fg: "#60a8d0", ch: "A" }, /* 冒険者・女性術師 */
  228: { bg: null, fg: "#d07050", ch: "A" }, /* 冒険者・男性剣士 */
  229: { bg: null, fg: "#c0a050", ch: "A" }, /* 冒険者・男性弓使い */
  260: { bg: null, fg: "#d8ba63", ch: "P" }, /* 司祭 */
  230: { bg: null, fg: "#40d0a0", ch: "n" }, /* ロキソ忍系 */
  231: { bg: null, fg: "#e8c060", ch: "L" }, /* 眠れる獅子系 */
  234: { bg: null, fg: "#d99a55", ch: "c" }, /* ヤドカリ壺荒らし */
  235: { bg: null, fg: "#e6b870", ch: "c" }, /* ヤドカリ */
  236: { bg: null, fg: "#70f0d8", ch: "s" }, /* シルフ系 */
  237: { bg: null, fg: "#ff682e", ch: "C" }, /* 炎の料理人 */
  238: { bg: null, fg: "#e04040", ch: "m" }, /* ドクキノコ */
  239: { bg: null, fg: "#a050d0", ch: "m" }, /* ネムリキノコ */
  240: { bg: null, fg: "#e08020", ch: "m" }, /* マダラキノコ */
  241: { bg: null, fg: "#60e060", ch: "D" }, /* マッチョドラゴン */
  242: { bg: null, fg: "#ff4040", ch: "D" }, /* 筋肉竜 */
  243: { bg: null, fg: "#ffd700", ch: "D" }, /* 筋骨隆々竜 */
  244: { bg: null, fg: "#9966cc", ch: "M" }, /* マナイーター */
  245: { bg: null, fg: "#ba68c8", ch: "M" }, /* マナドレイナー */
  246: { bg: null, fg: "#e040fb", ch: "M" }, /* マナヴォイド */
  247: { bg: null, fg: "#40d0a0", ch: "K" }, /* ひょい河童 */
  248: { bg: null, fg: "#e0e0e0", ch: "m" }, /* ものまね師 */
  249: { bg: null, fg: "#e0d080", ch: "T" }, /* 刻限の巨像 */
  250: { bg: null, fg: "#e0d8c0", ch: "R" }, /* バタリングラム */
  251: { bg: null, fg: "#d04070", ch: "S" }, /* ちらにくつんのく */
  252: { bg: null, fg: "#c060d0", ch: "T" }, /* タイサイジン */
  253: { bg: null, fg: "#ffd700", ch: "C" }, /* オープレンティ */
  254: { bg: null, fg: "#33aaff", ch: "D" }, /* ミレウ */
  259: { bg: null, fg: "#c9d5e4", ch: "K" }, /* コルゴン */
  261: { bg: null, fg: "#ff713d", ch: "P" }, /* ピュロボロス */
  262: { bg: null, fg: "#75f0ce", ch: "B" }, /* クラーケンバイオ */
  263: { bg: null, fg: "#d893ff", ch: "H" }, /* ヘキサクロマティック */
  264: { bg: null, fg: "#ff6048", ch: "O" }, /* オメガ */
  265: { bg: null, fg: "#8edcff", ch: "S" }, /* 神竜 */
  266: { bg: null, fg: "#ffe8a6", ch: "A" }, /* Absolute Virtue */
  267: { bg: null, fg: "#d89040", ch: "B" }, /* ひとくいばこ */
  [TI.STONE_PROJECTILE]: { bg: null, fg: "#aeb7c4", ch: "◆" }, /* 石系飛び道具 */
  [TI.ICE_CHUNK]: { bg: null, fg: "#a8eaff", ch: "❄" }, /* 氷塊 */
  181: { bg: null, fg: "#b08050", ch: "M" }, /* かわしモグラ */
  183: { bg: null, fg: "#80e0ff", ch: "P" }, /* カラペン系 */
  214: { bg: null, fg: "#b97840", ch: "T" }, /* 強引タヌキ */
  215: { bg: null, fg: "#ff3344", ch: "E" }, /* 土下座鈴木右衛門 */
  4001: { bg: null, fg: "#f050e0", ch: "!" }, /* 薬カテゴリ */
  4002: { bg: null, fg: "#88aaff", ch: "!" }, /* 空き瓶 */
  4003: { bg: null, fg: "#a060ff", ch: "◇" }, /* ペンカテゴリ */
};

/* Canvas drawing helper */
export function drawTile(ctx, ts, idx, dx, dy, sz, options = null) {
  const ci = customTileImages[idx];
  if (ci) {
    if (LARGE_FIXTURE_TILE_IDS.has(idx)) {
      const drawSz = sz * 1.25;
      ctx.drawImage(ci, dx - (drawSz - sz) / 2, dy - (drawSz - sz), drawSz, drawSz);
    } else if (GWEN_SPRITE_TILE_IDS.has(idx)) {
      /* 低身長の印象を保ちつつ、顔・武器が読めるよう横幅だけ少し広げる。 */
      const drawWidth = sz * 1.2;
      const drawHeight = sz;
      const previousSmoothing = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      try {
        ctx.drawImage(ci, dx - (drawWidth - sz) / 2, dy, drawWidth, drawHeight);
      } finally {
        ctx.imageSmoothingEnabled = previousSmoothing;
      }
    } else if (CRISP_MONSTER_TILE_IDS.has(idx)) {
      const previousSmoothing = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      try {
        ctx.drawImage(ci, dx, dy, sz, sz);
      } finally {
        ctx.imageSmoothingEnabled = previousSmoothing;
      }
    } else {
      ctx.drawImage(ci, dx, dy, sz, sz);
    }
    return;
  }
  if (idx === TI.SPRING) {
    ctx.fillStyle = "#1a3a5a";
    ctx.fillRect(dx, dy, sz, sz);
    ctx.fillStyle = "#4af";
    ctx.font = `bold ${Math.floor(sz * 0.7)}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♨", dx + sz / 2, dy + sz / 2);
    ctx.textAlign = "start";
    return;
  }
  if (idx === TI.POT) {
    ctx.fillStyle = "#3a2a1a";
    ctx.fillRect(dx + sz * 0.2, dy + sz * 0.15, sz * 0.6, sz * 0.7);
    ctx.fillStyle = "#5a3a1a";
    ctx.fillRect(dx + sz * 0.15, dy + sz * 0.3, sz * 0.7, sz * 0.5);
    ctx.fillStyle = "#7a5a2a";
    ctx.fillRect(dx + sz * 0.3, dy + sz * 0.1, sz * 0.4, sz * 0.25);
    ctx.textAlign = "start";
    return;
  }
  const td = TILE_RENDER[idx];
  if (td) {
    if (td.bg) {
      ctx.fillStyle = td.bg;
      ctx.fillRect(dx, dy, sz, sz);
    }
    let fg = td.fg;
    if (options?.monLevel === 2) {
      fg = (options.monName && options.monName.includes("青")) ? "#40b0ff"
         : (options.monName && options.monName.includes("緑")) ? "#50e050"
         : "#ffd700";
    } else if (options?.monLevel === 3) {
      fg = (options.monName && (options.monName.includes("黒") || options.monName.includes("影") || options.monName.includes("暗"))) ? "#888899"
         : "#ff3333";
    }
    ctx.fillStyle = fg;
    ctx.font = "bold " + Math.floor(sz * 0.75) + "px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(td.ch, dx + sz / 2, dy + sz / 2);
    ctx.textAlign = "start";
    return;
  }
  /* 将来追加される未登録IDも空白にせず、最低限の識別文字を表示 */
  ctx.fillStyle = "#20202c";
  ctx.fillRect(dx, dy, sz, sz);
  ctx.fillStyle = "#bbbbcc";
  ctx.font = "bold " + Math.floor(sz * 0.75) + "px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", dx + sz / 2, dy + sz / 2);
  ctx.textAlign = "start";
}

export const VW_M = 13,
  VH_M = 13,
  VW_D = 33,
  VH_D = 19,
  VW_L = 27,
  VH_L = 15;

/* 拾い/置き/商品メッセージ用：杖・ペン・マーカーは残り回数、対象アイテムは祝呪を付加 */
export function _itemPickupSuffix(it, ident) {
  if (!it) return "";
  if (it._hitokuibako?.identified) return "";
  const _protectTag = it.protected ? "【加護】" : "";
  const _key = getIdentKey(it);
  const _isIdent = !_key || ident?.has(_key);
  if (!_isIdent) return _protectTag ? ` ${_protectTag}` : "";
  if (it.type === "pot") return ` [${potOccupancyCount(it)}/${it.capacity}]${_protectTag ? ` ${_protectTag}` : ""}`;
  if (_key && !it.fullIdent) return _protectTag ? ` ${_protectTag}` : "";
  const _chgTypes = new Set(["wand", "pen", "marker"]);
  const _bcTypes  = new Set(["wand", "pen", "marker", "potion", "scroll", "bottle"]);
  if (!_bcTypes.has(it.type)) return _protectTag ? ` ${_protectTag}` : "";
  const charge = _chgTypes.has(it.type) && it.charges != null ? `[${it.charges}回]` : "";
  const state  = it.blessed ? "【祝】" : it.cursed ? "【呪】" : "";
  return (charge || state || _protectTag) ? ` ${charge}${state}${_protectTag}` : "";
}

/* 落とし穴バッグを処理して落下エンティティを次の階に配置する */
export function processPitfallBag(bag, floors, depth, session = null) {
  if (!bag || bag.length === 0) return;
  const nd = depth + 1;
  const currentDestination = session?.player?.depth === nd ? session.dungeon : null;
  if (!currentDestination && !floors[nd]) {
    floors[nd] = generateSessionFloor(session, nd, { pitfall: true, sourceDepth: depth });
    floors[nd]._preGenerated = true;
  }
  const nf = currentDestination || floors[nd];
  placeFallenEntities(nf, bag, { player: currentDestination ? session.player : null, actionTime: session?.player?.actionTime || 0 });
}

/* アイテム表示名を返す（未識別なら偽名 or ニックネーム、識別済みなら本名優先） */
export function itemDisplayName(it, fakeNames, ident, nicknames) {
  if (it?.type === "gold") {
    return it.value ? `${it.value}枚の金貨` : (it.name || "金貨");
  }
  if (it?._hitokuibako?.identified) {
    return it._hitokuibako.name || "ひとくいばこ";
  }
  if (it?.type === "gold_nugget") {
    return it.fullIdent || it.bcKnown ? (it.isFake ? "偽物の金塊" : "金塊") : "金塊";
  }
  const key = getIdentKey(it);
  if (!key) return it.name;
  const _realName = key === "r:slow_ring" ? "鈍亀の指輪" : it.name;
  if (ident?.has(key) || it.fullIdent) return _realName;
  if (nicknames?.[key]) {
    const _pfx = key[0]==='p' ? '薬' : key[0]==='s' ? '巻' : key[0]==='w' ? '杖' : key[0]==='n' ? 'ペン' : key[0]==='b' ? '書' : key[0]==='r' ? '指輪' : '壺';
    return `${_pfx}:${nicknames[key]}`;
  }
  if (fakeNames?.[key]) return fakeNames[key];
  const _typeFallback = key[0]==='p' ? '薬' : key[0]==='s' ? '巻物' : key[0]==='w' ? '杖' : key[0]==='n' ? 'ペン' : key[0]==='b' ? '魔法書' : key[0]==='r' ? '指輪' : '壺';
  return `謎の${_typeFallback}`;
}
