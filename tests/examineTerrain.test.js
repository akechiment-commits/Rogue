import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { pentacleExamineMessage, terrainExamineMessage } from "../lookDescription.js";
import { MW, MH, T, monsterAt } from "../utils.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";

const mapWith = (tile) => {
  const map = Array.from({ length: MH }, () => Array(MW).fill(T.FLOOR));
  map[5][6] = tile;
  return map;
};

describe("terrainExamineMessage（足元・正面を調べる）", () => {
  it.each([
    [{ vents: [{ x: 6, y: 5 }] }, "風穴"],
    [{ oilyTiles: [{ x: 6, y: 5 }] }, "油床"],
    [{ statues: [{ x: 6, y: 5 }] }, "石像"],
    [{ dimensionalVaults: [{ x: 6, y: 5 }] }, "次元宝物庫"],
    [{ pendingBombs: [{ x: 6, y: 5, turnsLeft: 3 }] }, "時限爆弾（あと3ターン）"],
    [{ map: mapWith(T.WATER) }, "深い水"],
    [{ map: mapWith(T.DOOR) }, "扉"],
    [{ map: mapWith(T.BWALL) }, "壊せる壁"],
    [{ map: mapWith(T.WALL) }, "壁"],
  ])("%o は足元・正面とも名称を言う", (dungeon, name) => {
    const feetSuffix = name.endsWith("壁") ? "の中にいる。" : "の上にいる。";
    expect(terrainExamineMessage(dungeon, 6, 5, { feet: true })).toBe(`${name}${feetSuffix}`);
    expect(terrainExamineMessage(dungeon, 6, 5)).toBe(`${name}がある。`);
  });

  it("重なった地形はまとめて言う", () => {
    const dungeon = { vents: [{ x: 6, y: 5 }], oilyTiles: [{ x: 6, y: 5 }] };
    expect(terrainExamineMessage(dungeon, 6, 5)).toBe("風穴と油床がある。");
  });

  it("何も無ければ null", () => {
    expect(terrainExamineMessage({}, 6, 5)).toBeNull();
    expect(terrainExamineMessage(null, 6, 5)).toBeNull();
    expect(terrainExamineMessage({ map: mapWith(T.FLOOR) }, 6, 5)).toBeNull();
  });
});

describe("正面を調べる（doExamineFront）の地形", () => {
  function examineFront(state) {
    const source = fs.readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    const start = source.indexOf("  const doExamineFront = useCallback(");
    const end = source.indexOf("  const doDash = useCallback(", start);
    const messages = [];
    const deps = {
      sr: { current: state },
      useCallback: (fn) => fn,
      act: vi.fn(),
      lookMode: false,
      mapMode: false,
      showFirstEncounterTip: vi.fn(),
      showSoundRef: { current: false },
      bigboxModeRef: { current: null },
      gachaModeRef: { current: null },
      nicknameModeRef: { current: null },
      setMsgs: (updater) => messages.push(...updater([])),
      pentacleExamineMessage,
      terrainExamineMessage,
      MW, MH, T, monsterAt,
    };
    const fn = new Function(...Object.keys(deps), `${source.slice(start, end)}; return doExamineFront;`)(...Object.values(deps));
    fn();
    return messages;
  }

  it.each([
    [{ vents: [{ x: 6, y: 5 }] }, "風穴がある。"],
    [{ oilyTiles: [{ x: 6, y: 5 }] }, "油床がある。"],
  ])("正面の地形を「何もない」と言わない: %s", (extra, message) => {
    const player = makePlayer({ facing: { dx: 1, dy: 0 } });
    const dungeon = makeEmptyDg(extra);
    expect(examineFront({ player, dungeon })).toEqual([message]);
  });

  it("正面が深い水なら「深い水がある。」と言う", () => {
    const player = makePlayer({ facing: { dx: 1, dy: 0 } });
    const dungeon = makeEmptyDg();
    dungeon.map[5][6] = T.WATER;
    expect(examineFront({ player, dungeon })).toEqual(["深い水がある。"]);
  });
});
