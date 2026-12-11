import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { pentacleExamineMessage, terrainExamineMessage } from "../lookDescription.js";
import { MW, MH, T, monsterAt } from "../utils.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";

/* ペン20種＋固定転送。名称は useItemActions.js の描画時命名と fixtures.js の固定転送名。 */
const PENTACLE_KINDS = [
  ["sanctuary", "聖域の魔方陣"],
  ["vulnerability", "脆弱の魔方陣"],
  ["magic_seal", "魔封じの魔方陣"],
  ["thunder_trap", "雷の魔方陣"],
  ["farcast", "遠投の魔方陣"],
  ["light", "明かりの魔方陣"],
  ["teleport_trap", "テレポートの魔方陣"],
  ["trap_gen", "罠の魔方陣"],
  ["stone_throw", "石飛ばしの魔方陣"],
  ["knockback_aura", "吹き飛ばしの魔方陣"],
  ["explosion", "爆発の魔方陣"],
  ["decoy", "囮の魔方陣"],
  ["plain", "無の魔方陣"],
  ["gravity", "重力の魔方陣"],
  ["dodge", "みかわしの魔方陣"],
  ["equal_speed", "等速の魔方陣"],
  ["heal_aura", "回復の魔方陣"],
  ["revival", "復活の魔方陣"],
  ["portal", "ポータルの魔方陣"],
  ["gold", "黄金の魔方陣"],
  ["fixed_portal", "転送の魔法陣"],
];

describe("pentacleExamineMessage（足元・正面を調べる）", () => {
  it.each(PENTACLE_KINDS)("%s は足元・正面とも名称を言う", (kind, name) => {
    const dungeon = { pentacles: [{ x: 3, y: 4, kind, name }] };
    expect(pentacleExamineMessage(dungeon, 3, 4, { feet: true })).toBe(`${name}の上にいる。`);
    expect(pentacleExamineMessage(dungeon, 3, 4)).toBe(`${name}がある。`);
  });

  it("魔方陣が無ければ null（「何もない」側に倒れる）", () => {
    expect(pentacleExamineMessage({ pentacles: [] }, 3, 4, { feet: true })).toBeNull();
    expect(pentacleExamineMessage({}, 3, 4)).toBeNull();
    expect(pentacleExamineMessage(null, 3, 4)).toBeNull();
    const dungeon = { pentacles: [{ x: 3, y: 4, kind: "fixed_portal", name: "転送の魔法陣" }] };
    expect(pentacleExamineMessage(dungeon, 3, 5, { feet: true })).toBeNull();
  });

  it("未識別ペンの偽名・祝福・呪いの接頭辞は描画時の名称のまま出す", () => {
    const fake = { pentacles: [{ x: 1, y: 1, kind: "sanctuary", name: "朱色の魔方陣", penIK: "n:sanctuary" }] };
    expect(pentacleExamineMessage(fake, 1, 1)).toBe("朱色の魔方陣がある。");
    const cursed = { pentacles: [{ x: 1, y: 1, kind: "revival", name: "呪われた復活の魔方陣", cursed: true }] };
    expect(pentacleExamineMessage(cursed, 1, 1, { feet: true })).toBe("呪われた復活の魔方陣の上にいる。");
  });

  it("名称が無い旧データでも種類から補う", () => {
    expect(pentacleExamineMessage({ pentacles: [{ x: 0, y: 0, kind: "fixed_portal" }] }, 0, 0))
      .toBe("転送の魔法陣がある。");
    expect(pentacleExamineMessage({ pentacles: [{ x: 0, y: 0, kind: "heal_aura" }] }, 0, 0, { feet: true }))
      .toBe("魔方陣の上にいる。");
  });
});

describe("正面を調べる（doExamineFront）", () => {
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

  it("横から転送の魔法陣を調べると「転送の魔法陣がある。」と言う", () => {
    const player = makePlayer({ facing: { dx: 1, dy: 0 } });
    const dungeon = makeEmptyDg({
      pentacles: [{ x: 6, y: 5, kind: "fixed_portal", name: "転送の魔法陣", fixed: true }],
    });
    expect(examineFront({ player, dungeon })).toEqual(["転送の魔法陣がある。"]);
  });

  it("正面に何も無ければ従来どおり「何もない。」", () => {
    const player = makePlayer({ facing: { dx: 1, dy: 0 } });
    const dungeon = makeEmptyDg();
    expect(examineFront({ player, dungeon })).toEqual(["何もない。"]);
  });
});
