import { describe, expect, it } from "vitest";
import {
  bbAllowedInDungeon,
  bbPoolForDungeon,
  lootAllowedInDungeon,
  trapAllowedInDungeon,
  trapPoolForDungeon,
} from "../dungeonContent.js";
import {
  LEGEND_MONSTER_BANDS,
  LEGEND_MONSTER_FLOOR_POOLS,
  legendMonsterAllowed,
  legendMonsterSpawnLevel,
} from "../legendMonsterRules.js";
import { BB_TYPES, TRAPS } from "../dungeonCatalog.js";
import { ITEMS, SPELLBOOKS, WANDS } from "../items.js";
import { MONS, pickMonsterDef } from "../monsters.js";

const trap = (effect) => TRAPS.find((entry) => entry.effect === effect);
const box = (kind) => BB_TYPES.find((entry) => entry.kind === kind);

describe("超上級ダンジョンの出現段階", () => {
  it("1階は落石も地雷も出さない", () => {
    for (const effect of ["explode", "time_bomb", "rockfall"]) {
      expect(trapAllowedInDungeon(trap(effect), "legend", 1)).toBe(false);
      expect(trapAllowedInDungeon(trap(effect), "legend", 5)).toBe(false);
    }
    expect(trapAllowedInDungeon(trap("rockfall"), "legend", 6)).toBe(true);
    expect(trapAllowedInDungeon(trap("explode"), "legend", 11)).toBe(true);
  });

  it("大箱は1階から全種類を許可する", () => {
    expect(bbAllowedInDungeon(box("nitro"), "legend", 1)).toBe(true);
    expect(bbAllowedInDungeon(box("trash"), "legend", 1)).toBe(true);
    expect(bbAllowedInDungeon(box("curse"), "legend", 1)).toBe(true);
    expect(bbPoolForDungeon("legend", 1).map((entry) => entry.kind)).toEqual(BB_TYPES.map((entry) => entry.kind));
  });

  it("道具は超上級の階に関係なく全種類を許可する", () => {
    expect(lootAllowedInDungeon(ITEMS.find((item) => item.effect === "doping"), "legend", 1)).toBe(true);
    expect(lootAllowedInDungeon(WANDS.find((wand) => wand.effect === "wish"), "legend", 1)).toBe(true);
    expect(lootAllowedInDungeon(SPELLBOOKS.find((book) => book.spell === "time_stop_magic"), "legend", 50)).toBe(true);
  });
});

describe("超上級ダンジョンの敵分布", () => {
  it("1階はレベル1の雑魚からで、盗賊や錆は出さない", () => {
    expect(LEGEND_MONSTER_FLOOR_POOLS[1]).toEqual(["rat", "bat", "centipede"]);
    for (let floor = 1; floor <= 4; floor++) {
      for (const kind of LEGEND_MONSTER_FLOOR_POOLS[floor]) {
        const base = MONS.find((monster) => monster.baseKind === kind);
        expect(legendMonsterSpawnLevel(base, floor)).toBe(1);
      }
    }
    for (let floor = 1; floor <= 16; floor++) {
      expect(legendMonsterAllowed("thief", floor)).toBe(false);
      expect(legendMonsterAllowed("rustbug", floor)).toBe(false);
      expect(legendMonsterAllowed("dragon", floor)).toBe(false);
      expect(legendMonsterAllowed("daemon", floor)).toBe(false);
    }
  });

  it("各階の候補数を抑え、同じ種族のLv帯は空ける", () => {
    for (let floor = 1; floor <= 50; floor++) {
      expect(LEGEND_MONSTER_FLOOR_POOLS[floor].length).toBeGreaterThanOrEqual(floor <= 4 ? 3 : 6);
      const extraNonLand = ["hauntedWillow", "sleepingLion", "badFish", "wateri", "waterFlower", "giantEel", "seaDevil"].filter(kind => LEGEND_MONSTER_FLOOR_POOLS[floor].includes(kind)).length;
      // 49〜50階は特技敵（大シャーマン・焼き土下座・ラクガキバンシー）を残すため候補上限+1の明示例外
      expect(LEGEND_MONSTER_FLOOR_POOLS[floor].length).toBeLessThanOrEqual(13 + extraNonLand + (floor >= 49 ? 1 : 0));
    }
    const byKind = new Map();
    for (const band of LEGEND_MONSTER_BANDS) {
      for (const kind of band.kinds) {
        if (!byKind.has(kind)) byKind.set(kind, []);
        byKind.get(kind).push({ min: band.min, max: band.max, level: band.level });
      }
    }
    for (const [, bands] of byKind) {
      bands.sort((a, b) => a.min - b.min);
      expect(bands[0].level).toBeGreaterThanOrEqual(1);
      expect(bands[0].level).toBeLessThanOrEqual(2);
      for (let i = 1; i < bands.length; i++) {
        expect(bands[i].min - bands[i - 1].max).toBeGreaterThanOrEqual(4);
        expect(bands[i].level).toBeGreaterThan(bands[i - 1].level);
      }
    }
  });

  it("ドラゴンの初登場はLv1、後半登場のデーモンはLv2からLv3へ進む", () => {
    const dragon = MONS.find((monster) => monster.baseKind === "dragon");
    const daemon = MONS.find((monster) => monster.baseKind === "daemon");
    expect(legendMonsterSpawnLevel(dragon, 28)).toBe(1);
    expect(legendMonsterSpawnLevel(dragon, 38)).toBe(2);
    expect(legendMonsterSpawnLevel(dragon, 48)).toBe(3);
    expect(legendMonsterSpawnLevel(daemon, 40)).toBe(2);
    expect(legendMonsterAllowed("daemon", 42)).toBe(true);
    expect(legendMonsterAllowed("daemon", 48)).toBe(true);
    expect(legendMonsterSpawnLevel(daemon, 48)).toBe(3);
  });

  it("眠れる獅子系はレベル帯の間を空けて自然出現する", () => {
    const lion = MONS.find(monster => monster.baseKind === "sleepingLion");
    expect(legendMonsterAllowed("sleepingLion", 26)).toBe(false);
    expect(legendMonsterAllowed("sleepingLion", 28)).toBe(true);
    expect(legendMonsterAllowed("sleepingLion", 31)).toBe(false);
    expect(legendMonsterSpawnLevel(lion, 28)).toBe(1);
    expect(legendMonsterSpawnLevel(lion, 37)).toBe(2);
    expect(legendMonsterSpawnLevel(lion, 46)).toBe(3);
  });

  it("合成獣は序盤Lv1・中盤Lv2・後半Lv3で出現する", () => {
    const synth = MONS.find(monster => monster.baseKind === "synthmonster");
    expect(legendMonsterAllowed("synthmonster", 8)).toBe(true);
    expect(legendMonsterAllowed("synthmonster", 10)).toBe(true);
    expect(legendMonsterSpawnLevel(synth, 8)).toBe(1);
    expect(legendMonsterAllowed("synthmonster", 26)).toBe(true);
    expect(legendMonsterAllowed("synthmonster", 28)).toBe(true);
    expect(legendMonsterSpawnLevel(synth, 26)).toBe(2);
    expect(legendMonsterAllowed("synthmonster", 44)).toBe(true);
    expect(legendMonsterAllowed("synthmonster", 46)).toBe(true);
    expect(legendMonsterSpawnLevel(synth, 44)).toBe(3);
  });

  it("睡眠コンボと催眠、火竜と氷竜は同じ階に重ねず、水中敵は複数種を混在させる", () => {
    for (let floor = 1; floor <= 50; floor++) {
      const kinds = LEGEND_MONSTER_FLOOR_POOLS[floor];
      const hasSleep = kinds.includes("dangerousPetal") || kinds.includes("dreamEater");
      expect(hasSleep && kinds.includes("hypnotist")).toBe(false);
      expect(kinds.includes("dragon") && kinds.includes("icedragon")).toBe(false);
      expect(kinds.includes("sylph") && kinds.includes("potionthrower")).toBe(false);
    }
    const midWater = ["badFish", "wateri", "waterFlower", "giantEel", "seaDevil"].filter((kind) => LEGEND_MONSTER_FLOOR_POOLS[18].includes(kind));
    expect(midWater.length).toBeGreaterThanOrEqual(3);
    for (const floor of [16, 17, 18]) expect(legendMonsterAllowed("sylph", floor)).toBe(true);
    for (const floor of [19, 20, 21]) expect(legendMonsterAllowed("sylph", floor)).toBe(false);
  });

  it("出る種族は最低3階に候補になる", () => {
    const counts = new Map();
    for (const kinds of LEGEND_MONSTER_FLOOR_POOLS) {
      for (const kind of kinds) counts.set(kind, (counts.get(kind) || 0) + 1);
    }
    for (const [, count] of counts) expect(count).toBeGreaterThanOrEqual(3);
  });

  it("pickMonsterDefも階別プールと指定レベル以外を返さない", () => {
    for (let floor = 1; floor <= 50; floor++) {
      for (let i = 0; i < 16; i++) {
        const { base, spawnLevel } = pickMonsterDef(floor - 1, "legend");
        expect(legendMonsterAllowed(base.baseKind, floor)).toBe(true);
        expect(spawnLevel).toBe(legendMonsterSpawnLevel(base, floor));
      }
    }
  });
});
