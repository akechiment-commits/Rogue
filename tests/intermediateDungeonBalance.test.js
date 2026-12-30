import { describe, expect, it } from "vitest";
import {
  trapAllowedInDungeon,
  bbAllowedInDungeon,
  lootAllowedInDungeon,
  trapPoolForDungeon,
  bbPoolForDungeon,
} from "../dungeonContent.js";
import { TRAPS, BB_TYPES, ITEMS, SPELLBOOKS, WANDS, MAGIC_MARKER } from "../items.js";
import { MONS, pickMonsterDef } from "../monsters.js";
import {
  INTERMEDIATE_MONSTER_FLOOR_POOLS,
  intermediateMonsterAllowed,
  intermediateMonsterSpawnLevel,
  intermediateMonsterPackMultiplier,
  INTERMEDIATE_PACK_KINDS,
} from "../intermediateMonsterRules.js";
import { genDungeon, genCorridorFloor } from "../dungeon.js";

const INTERMEDIATE_TRAP_BAN = [
  "explode", "time_bomb", "unident_trap", "multiply_trap",
  "trap_trap", "item_monster_trap", "level_down_trap",
];
const INTERMEDIATE_BB_BAN = ["trash", "nitro", "curse"];
const INTERMEDIATE_MONSTER_BAN = [
  "berserker", "killplaster", "icedragon", "starlight", "darkness",
  "dodgemole", "gargoyle", "vampire", "dragon", "golem", "daemon",
  "troll", "firedemon", "bombgoblin", "walldigger", "serpent", "witchdoc",
  "disarmer", "monsterthrow", "barriermage", "windmage", "puller", "waterFlower", "sleepingLion",
];

function intermediateMonsterKinds(floor) {
  return [...(INTERMEDIATE_MONSTER_FLOOR_POOLS[floor] ?? [])];
}

/* データ側（dungeonFloors.intermediate）で中級に出られる種の一覧。プールとの drift 検出用。 */
function intermediateDataKinds() {
  return MONS.filter((m) => {
    if (m.penaltyOnly || m.disguiseOnly || m.floodedOnly || m.floodedFallback) return false;
    if (m.dungeons && !m.dungeons.includes("intermediate")) return false;
    return intermediateMonsterFloors(m.baseKind).length > 0;
  }).map((m) => m.baseKind);
}

function intermediateMonsterFloors(baseKind) {
  const monster = MONS.find((m) => m.baseKind === baseKind);
  const floors = new Set();
  const add = (entry) => {
    const df = entry.dungeonFloors?.intermediate;
    if (df === null) return;
    const minF = df?.min ?? entry.minFloor;
    const maxF = df?.max ?? entry.maxFloor;
    if (minF === undefined || maxF === undefined) return;
    for (let floor = Math.max(1, minF); floor <= Math.min(20, maxF); floor++) floors.add(floor);
  };
  add(monster);
  for (const level of monster?.levels ?? []) add(level);
  return [...floors];
}

describe("中級ダンジョンの出現制限", () => {
  it("地雷・時限爆弾・未識別など上級向け罠は出さない", () => {
    for (const effect of INTERMEDIATE_TRAP_BAN) {
      const trap = TRAPS.find((t) => t.effect === effect);
      expect(trapAllowedInDungeon(trap, "intermediate", 1)).toBe(false);
      expect(trapAllowedInDungeon(trap, "intermediate", 20)).toBe(false);
    }
    expect(trapAllowedInDungeon(TRAPS.find((t) => t.effect === "rust"), "intermediate", 1)).toBe(true);
    expect(trapAllowedInDungeon(TRAPS.find((t) => t.effect === "summon_trap"), "intermediate", 1)).toBe(true);
    const pool = trapPoolForDungeon("intermediate", 20).map((t) => t.effect);
    expect(pool).toContain("rust");
    expect(pool).not.toContain("explode");
    expect(pool).not.toContain("level_down_trap");
  });

  it("大箱は呪い・ゴミ箱・ニトロを出さない", () => {
    for (const kind of INTERMEDIATE_BB_BAN) {
      const box = BB_TYPES.find((b) => b.kind === kind);
      expect(bbAllowedInDungeon(box, "intermediate", 1)).toBe(false);
      expect(bbAllowedInDungeon(box, "intermediate", 20)).toBe(false);
    }
    const floor1 = bbPoolForDungeon("intermediate", 1).map((b) => b.kind);
    expect(floor1).toEqual(expect.arrayContaining(["synthesis", "identify", "greed", "monster"]));
    expect(floor1).not.toContain("trash");
    expect(floor1).not.toContain("nitro");
    expect(floor1).not.toContain("curse");
  });

  it("中級に出す道具は浅い階でも出る。上級専用は出さない", () => {
    const identify = ITEMS.find((i) => i.effect === "identify");
    const fireBook = SPELLBOOKS.find((s) => s.spell === "fire_bolt");
    const thunderPen = ITEMS.find((i) => i.effect === "thunder_trap" && i.type === "pen");
    const plate = ITEMS.find((i) => i.name === "プレートメイル");
    const fireSword = ITEMS.find((i) => i.name === "炎の剣");
    const asa = ITEMS.find((i) => i.name === "アサメ");
    const bombArrow = ITEMS.find((i) => i.name === "爆弾矢");
    const torpedo = ITEMS.find((i) => i.name === "魚雷");
    const expandInv = ITEMS.find((i) => i.effect === "expand_inv");
    const sanctuary = ITEMS.find((i) => i.effect === "sanctuary" && i.type === "pen");
    const decoy = ITEMS.find((i) => i.effect === "decoy" && i.type === "pen");
    const explosionPen = ITEMS.find((i) => i.effect === "explosion" && i.type === "pen");
    const trapPen = ITEMS.find((i) => i.effect === "trap_gen" && i.type === "pen");
    const vulnPen = ITEMS.find((i) => i.effect === "vulnerability" && i.type === "pen");
    const doping = ITEMS.find((i) => i.effect === "doping");
    const wish = WANDS.find((w) => w.effect === "wish");
    const timeStop = SPELLBOOKS.find((s) => s.spell === "time_stop_magic");
    const invisible = SPELLBOOKS.find((s) => s.spell === "invisible_magic");
    expect(lootAllowedInDungeon(identify, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(fireBook, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(thunderPen, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(plate, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(fireSword, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(MAGIC_MARKER, "intermediate", 1)).toBe(false);
    expect(lootAllowedInDungeon(asa, "intermediate", 20)).toBe(false);
    expect(lootAllowedInDungeon(bombArrow, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(torpedo, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(expandInv, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(sanctuary, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(decoy, "intermediate", 1)).toBe(true);
    expect(lootAllowedInDungeon(explosionPen, "intermediate", 20)).toBe(false);
    expect(lootAllowedInDungeon(trapPen, "intermediate", 20)).toBe(false);
    expect(lootAllowedInDungeon(vulnPen, "intermediate", 20)).toBe(false);
    expect(lootAllowedInDungeon(doping, "intermediate", 20)).toBe(false);
    expect(lootAllowedInDungeon(wish, "intermediate", 20)).toBe(false);
    expect(lootAllowedInDungeon(timeStop, "intermediate", 20)).toBe(false);
    expect(lootAllowedInDungeon(invisible, "intermediate", 20)).toBe(false);
  });

  it("特殊フロアを含む生成経路も道具の出現制限を守る", () => {
    const isAllowed = (item, floor) => item?.type === "gem" || lootAllowedInDungeon(item, "intermediate", floor);
    for (const depth of [0, 4, 9, 14, 19]) {
      for (let i = 0; i < 12; i++) {
        const dungeon = genDungeon(depth, "intermediate");
        const generated = [
          ...(dungeon.items || []),
          ...(dungeon.waterItems || []).map(({ item }) => item),
        ];
        expect(generated.every((item) => isAllowed(item, depth + 1))).toBe(true);
      }
    }
    for (let i = 0; i < 12; i++) {
      const floor = genCorridorFloor(4, "intermediate");
      expect(floor.items.every((item) => isAllowed(item, 5))).toBe(true);
    }
  });
});

describe("中級ダンジョンの敵", () => {
  it("初級で出さない能力敵を出し、上級専用種は出さない", () => {
    expect(intermediateMonsterKinds(11)).toEqual(expect.arrayContaining(["thief", "rustbug", "wolf", "wizard"]));
    expect(intermediateMonsterKinds(10)).toContain("itemMimic");
    expect(intermediateMonsterKinds(10)).toContain("charger");
    expect(intermediateMonsterKinds(12)).toEqual(expect.arrayContaining(["itemblaster", "stealthrower"]));
    const f20 = intermediateMonsterKinds(20);
    for (let floor = 1; floor <= 20; floor++) {
      const kinds = intermediateMonsterKinds(floor);
      const extraGiant = kinds.includes('hauntedWillow') ? 1 : 0;
      const extraHealer = kinds.includes('potionhealer') ? 1 : 0;
      const extraPotRaider = kinds.includes('potRaider') ? 1 : 0;
      const extraSylph = kinds.includes('sylph') ? 1 : 0;
      const extraNew = ['mushroom', 'machodragon', 'manaEater', 'mimic'].filter(k => kinds.includes(k)).length;
      expect(kinds.length).toBeLessThanOrEqual(15 + extraGiant + extraHealer + extraPotRaider + extraSylph + extraNew);
      for (const banned of INTERMEDIATE_MONSTER_BAN) {
        expect(kinds).not.toContain(banned);
      }
    }
    expect(f20).toContain("hypnotist");
    expect(f20).not.toContain("berserker");
  });

  it("能力敵は序盤から出し、同じ階の種類は抑える", () => {
    expect(intermediateMonsterKinds(5)).toContain("tripper");
    expect(intermediateMonsterKinds(6)).toContain("potionthrower");
    expect(intermediateMonsterKinds(7)).toContain("rakugakima");
    expect(intermediateMonsterKinds(8)).toContain("itemMimic");
    expect(intermediateMonsterKinds(9)).toContain("thief");
    expect(intermediateMonsterKinds(10)).toContain("rustbug");
    expect(intermediateMonsterKinds(15)).not.toContain("runner");
    expect(intermediateMonsterKinds(15)).not.toContain("thief");
  });

  it("15〜16階に集中していた竜系の能力敵を後半へずらす", () => {
    expect(intermediateMonsterKinds(15)).toHaveLength(12);
    expect(intermediateMonsterKinds(15)).not.toContain("lizardman");
    expect(intermediateMonsterKinds(15)).not.toContain("dragonknight");
    expect(intermediateMonsterKinds(16)).toHaveLength(12);
    expect(intermediateMonsterKinds(16)).toContain("lizardman");
    expect(intermediateMonsterKinds(16)).not.toContain("dragonknight");
    expect(intermediateMonsterKinds(17)).toHaveLength(15);
    expect(intermediateMonsterKinds(17)).toEqual(expect.arrayContaining(["lizardman", "dragonknight"]));
    expect(intermediateMonsterKinds(18)).toHaveLength(19);
    expect(intermediateMonsterKinds(19)).toHaveLength(16);
    for (const floor of [8, 9, 10, 17, 18, 19, 20]) expect(intermediateMonsterKinds(floor)).toContain('potionhealer');
    for (const floor of [7, 11, 16]) expect(intermediateMonsterKinds(floor)).not.toContain('potionhealer');
    for (const floor of [18, 19, 20]) expect(intermediateMonsterKinds(floor)).toContain('hauntedWillow');
    expect(intermediateMonsterKinds(17)).not.toContain('hauntedWillow');
  });

  it("中級の出現対象はすべて最低3階に出る", () => {
    const counts = new Map();
    for (const kinds of INTERMEDIATE_MONSTER_FLOOR_POOLS) {
      for (const kind of kinds) counts.set(kind, (counts.get(kind) || 0) + 1);
    }
    for (const [kind, count] of counts) expect(count).toBeGreaterThanOrEqual(3);
  });

  it("合成獣は中級8〜10階にLv1で出現する", () => {
    const synth = MONS.find((m) => m.baseKind === "synthmonster");
    expect(intermediateMonsterAllowed("synthmonster", 8)).toBe(true);
    expect(intermediateMonsterAllowed("synthmonster", 10)).toBe(true);
    expect(intermediateMonsterAllowed("synthmonster", 11)).toBe(false);
    expect(intermediateMonsterSpawnLevel(synth, 8)).toBe(1);
    expect(intermediateMonsterSpawnLevel(synth, 10)).toBe(1);
  });

  it("プールの種はデータ側の中級出現種と一致する", () => {
    const pooled = new Set(INTERMEDIATE_MONSTER_FLOOR_POOLS.flat());
    expect(pooled).toEqual(new Set(intermediateDataKinds()));
  });

  it("pickMonsterDef も同じ出現表に従う", () => {
    for (let i = 0; i < 40; i++) {
      expect(INTERMEDIATE_MONSTER_BAN).not.toContain(pickMonsterDef(11, "intermediate").base.baseKind);
      expect(INTERMEDIATE_MONSTER_BAN).not.toContain(pickMonsterDef(19, "intermediate").base.baseKind);
    }
    for (let floor = 1; floor <= 20; floor++) {
      for (let i = 0; i < 20; i++) {
        const { base } = pickMonsterDef(floor - 1, "intermediate");
        expect(intermediateMonsterAllowed(base.baseKind, floor)).toBe(true);
      }
    }
  });

  it("群れ抽選は同種が居るフロアで同種を重くする", () => {
    const wolfPack = [{ baseKind: "wolf", hp: 10 }];
    expect(INTERMEDIATE_PACK_KINDS.has("wolf")).toBe(true);
    expect(intermediateMonsterPackMultiplier("wolf", wolfPack)).toBe(3);
    expect(intermediateMonsterPackMultiplier("wolf", [])).toBe(1);
    expect(intermediateMonsterPackMultiplier("wolf", [{ baseKind: "wolf", hp: 0 }])).toBe(1);
    expect(intermediateMonsterPackMultiplier("wizard", wolfPack)).toBe(1);
    expect(intermediateMonsterPackMultiplier("slime", [{ baseKind: "slime", hp: 5 }])).toBe(3);
  });
});
