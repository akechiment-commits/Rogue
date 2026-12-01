import { describe, expect, it } from "vitest";
import { applyEquipmentForgeScroll } from "../equipmentScrollEffects.js";
import { removeForgeAbility } from "../forgeAbilityRules.js";
import { WEAPON_ABILITIES, ARMOR_ABILITIES } from "../items.js";

describe("applyEquipmentForgeScroll", () => {
  it("通常・祝福とも全有効能力を所持している場合に呪い専用能力や祝福専用能力へフォールバックしない", () => {
    const normalWeaponAbilities = WEAPON_ABILITIES
      .filter(a => !a.specialOnly && !a.curseOnly && !a.blessedOnly)
      .map(a => a.id);
    const weapon = { name: "鉄の剣", type: "weapon", abilities: [...normalWeaponAbilities] };

    const msgNormal = applyEquipmentForgeScroll(weapon, { blessed: false, cursed: false });
    expect(msgNormal).toBe("鉄の剣はもうこれ以上能力を宿せない。");
    expect(weapon.abilities.some(id => WEAPON_ABILITIES.find(a => a.id === id)?.curseOnly)).toBe(false);
    expect(weapon.abilities.some(id => WEAPON_ABILITIES.find(a => a.id === id)?.blessedOnly)).toBe(false);

    const allNonCurseArmorAbilities = ARMOR_ABILITIES
      .filter(a => !a.specialOnly && !a.curseOnly)
      .map(a => a.id);
    const armor = { name: "鉄の鎧", type: "armor", abilities: [...allNonCurseArmorAbilities] };

    const msgBlessed = applyEquipmentForgeScroll(armor, { blessed: true, cursed: false });
    expect(msgBlessed).toBe("鉄の鎧はもうこれ以上能力を宿せない。");
    expect(armor.abilities.some(id => ARMOR_ABILITIES.find(a => a.id === id)?.curseOnly)).toBe(false);
  });

  it("油膜能力が付与された場合は使用回数3回を初期化する", () => {
    const otherWeaponAbilities = WEAPON_ABILITIES
      .filter(a => !a.specialOnly && !a.curseOnly && !a.blessedOnly && a.id !== "oil_proof")
      .map(a => a.id);
    const weapon = { name: "鉄の剣", type: "weapon", abilities: [...otherWeaponAbilities] };

    const msg = applyEquipmentForgeScroll(weapon, { blessed: false, cursed: false }, "鉄の剣", () => 0);
    expect(msg).toBe("鉄の剣に「油膜」が宿った！");
    expect(weapon.oilProofUses).toBe(3);
  });

  it("abilities未設定の固有能力付き装備に錬成しても元のabilityをabilitiesに保持する", () => {
    const weapon = { name: "鬼棍棒", type: "weapon", ability: "critical_oni_club" };
    applyEquipmentForgeScroll(weapon, { blessed: false, cursed: false }, "鬼棍棒", () => 0);
    expect(weapon.abilities).toContain("critical_oni_club");
    expect(weapon.abilities.length).toBe(2);
  });

  it("呪われた錬成の巻物で油膜を外した場合はoilProofUsesも削除する", () => {
    const weapon = { name: "鉄の剣", type: "weapon", ability: "oil_proof", abilities: ["oil_proof"], oilProofUses: 2 };
    expect(removeForgeAbility(weapon, "oil_proof")).toBe(true);
    expect(weapon.ability).toBeUndefined();
    expect(weapon.abilities).toBeUndefined();
    expect("oilProofUses" in weapon).toBe(false);
  });
});
