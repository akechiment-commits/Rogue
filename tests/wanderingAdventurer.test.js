import { describe, expect, it } from "vitest";
import { WANDERING_ADVENTURER_KNOWLEDGE, nextWanderingAdventurerDialogue } from "../wanderingAdventurer.js";

describe("WANDERING_ADVENTURER_KNOWLEDGE", () => {
  it("最新の4本・4枚合成と上位3種・神盾4種合成の正しいヒントを持つ", () => {
    const recipes = WANDERING_ADVENTURER_KNOWLEDGE.filter((entry) => entry.recipe);
    const byResult = new Map(recipes.map((entry) => [entry.result, entry.recipe]));

    expect(byResult.get("腹持ちの胴")).toContain("4枚");
    expect(byResult.get("ミスリルの胴着")).toContain("4枚");
    expect(byResult.get("猫の爪")).toContain("4本");
    expect(byResult.get("鬼棍棒")).toContain("4本");
    expect(byResult.get("アルテマソード")).toContain("フランベルジュ・アイスソード・千鳥");
    expect(byResult.get("全能キラー")).toContain("エクスカリバー・鉄塊・スナイパー");
    expect(byResult.get("神盾の鎧")).toContain("護盗");

    expect(recipes.some((entry) => /革の鎧3|鎖帷子3|短剣3|ゴブリンバット3/.test(entry.recipe))).toBe(false);
  });

  it("全ヒントが会話フォーマットで空文字なく出力できる", () => {
    const tips = WANDERING_ADVENTURER_KNOWLEDGE.filter((entry) => entry.tip);
    expect(tips.length).toBeGreaterThanOrEqual(20);

    for (let i = 0; i < WANDERING_ADVENTURER_KNOWLEDGE.length; i++) {
      const npc = {
        name: "テスト・冒険者",
        adventurerInfoIndex: i,
        adventurerPersonalityIndex: i % 11,
      };
      const line = nextWanderingAdventurerDialogue(npc, () => 0.5);
      expect(typeof line).toBe("string");
      expect(line.length).toBeGreaterThan(10);
    }
  });

  it("Game.jsx のとじこめ脱出・NPC/分身入れ替え地形・落とし穴後の参照が安全に処理される", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(src).toContain("if (_forcedTurn.exitPotAfterTurn && p.hp > 0)");
    expect(src).toContain("const _canSwapEntityTo = (entity, tx, ty) =>");
    expect((src.match(/_canSwapEntityTo\(attackMon, _oldPx, _oldPy\)/g) || []).length).toBe(3);
    expect(src).toContain("const _curDg = st.dungeon;");
    expect(src).toContain("applySoakedFromWaterWalk(p, _curDg, ml);");
    expect(src).toContain("const _noisyOldRoom = _floorChangedMove ? null : findRoom(_curDg.rooms, _oldPx, _oldPy);");
  });

  it("Game.jsx の冒険者ギフト同期と床杖/ペンキャンセル復元が配線されている", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../Game.jsx", import.meta.url), "utf8");
    expect(src).toContain("if (sr.current?.allBcKnown && !gift._hitokuibako) { gift.fullIdent = true; gift.bcKnown = true; }");
    expect(src).toContain("trackItem(gift);");
    expect(src).toContain("const floorCancelMetaRef = useRef(new WeakMap());");
    expect((src.match(/floorCancelMetaRef\.current\.set\(item,/g) || []).length).toBe(2);
    expect((src.match(/meta\.cancelShopCharge\?\.\(\);/g) || []).length).toBe(2);
  });
});
