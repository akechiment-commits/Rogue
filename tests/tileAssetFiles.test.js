import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { TILE_NAMES } from "../render.js";
import { TI } from "../utils.js";

/* 共通画像（public/tiles）で表示するタイルは、配信物に実ファイルが要る。
   以前は stone_projectile / ice_chunk が無く、◆/❄ 記号表示になっていた。 */
describe("shared tile asset files", () => {
  it("stone and ice projectile common images exist in public/tiles", () => {
    for (const id of [TI.STONE_PROJECTILE, TI.ICE_CHUNK]) {
      const file = path.join(process.cwd(), "public", "tiles", `${TILE_NAMES[id]}.png`);
      expect(fs.existsSync(file), file).toBe(true);
    }
  });

  it("wind hole and gacha common images exist in public/tiles", () => {
    for (const id of [118, 194, 195, 196, 197, 198, 199, 200, 201]) {
      const file = path.join(process.cwd(), "public", "tiles", `${TILE_NAMES[id]}.png`);
      expect(fs.existsSync(file), file).toBe(true);
    }
  });

  it("dedicated level tiles exist and their base species have no recolor files", () => {
    const mon1 = path.join(process.cwd(), "tiles", "sprites", "mon1");
    for (const id of [238, 239, 240, 241, 242, 243, 244, 245, 246]) {
      expect(fs.existsSync(path.join(mon1, `tile_${id}.png`)), `tile_${id}`).toBe(true);
    }
    for (const id of [238, 241, 244]) {
      for (const lv of [2, 3]) {
        expect(fs.existsSync(path.join(mon1, `tile_${id}_lv${lv}.png`))).toBe(false);
      }
    }
  });
});
