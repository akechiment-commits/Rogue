import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CLOSE_BUTTON_RIGHT_MARGIN } from "../GameModals.jsx";
import { createWaitHoldState, stepContinuousWaitHold } from "../gamepadInput.js";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

describe("罠探る長押し（足踏みと同じ停止規則）", () => {
  const dungeon = (mx) => ({ monsters: [{ x: mx, y: 0, hp: 10, aware: true }] });
  const player = { x: 0, y: 0 };

  it("敵が遠ければ連続実行できる", () => {
    const st = createWaitHoldState();
    expect(stepContinuousWaitHold(st, { active: true, player, dungeon: dungeon(10) }).shouldAct).toBe(true);
    expect(stepContinuousWaitHold(st, { active: true, player, dungeon: dungeon(10) }).shouldAct).toBe(true);
  });

  it("敵が距離3以内に入ったら止まり、離すまで再開しない", () => {
    const st = createWaitHoldState();
    expect(stepContinuousWaitHold(st, { active: true, player, dungeon: dungeon(10) }).shouldAct).toBe(true);
    expect(stepContinuousWaitHold(st, { active: true, player, dungeon: dungeon(3) }).shouldAct).toBe(false);
    expect(stepContinuousWaitHold(st, { active: true, player, dungeon: dungeon(10) }).shouldAct).toBe(false);
    stepContinuousWaitHold(st, { active: false });
    expect(stepContinuousWaitHold(st, { active: true, player, dungeon: dungeon(10) }).shouldAct).toBe(true);
  });

  it("罠ボタンに repeat と停止判定が配線されている", () => {
    const game = read("Game.jsx");
    expect(game).toContain('label="罠"');
    expect(game).toContain("trapHoldRef");
    expect(game).toContain('act("search_traps")');
    expect(game).toContain("onRelease={() => stepContinuousWaitHold(trapHoldRef.current");
    const buttons = read("GameButtons.jsx");
    expect(buttons).toContain("repeat={repeat}");
    expect(buttons).toContain("onReleaseRef.current?.()");
  });
});

describe("右上✕がオーバーレイに隠れない", () => {
  it("逃がし幅は76px", () => {
    expect(CLOSE_BUTTON_RIGHT_MARGIN).toBe(76);
  });

  it("上部モーダル16画面の✕に右余白がある", () => {
    const modals = read("GameModals.jsx");
    expect(modals.split("marginRight: CLOSE_BUTTON_RIGHT_MARGIN").length - 1).toBe(16);
    expect(read("FloorMapOverlay.jsx")).toContain("marginRight: 76");
  });

  it("メッセージログとタイル設定に下部閉じるがあり、ログはパッドを隠さない", () => {
    const modals = read("GameModals.jsx");
    expect(modals).toContain("showPad ? 190 : 4");
    expect(modals.split(">閉じる</button>").length - 1).toBeGreaterThanOrEqual(2);
  });

  it("拠点パネルの✕はタイトルより前（左）にある", () => {
    const hub = read("HubScreen.jsx");
    const panel = hub.slice(hub.indexOf("function Panel"), hub.indexOf("function Panel") + 1600);
    expect(panel.indexOf("✕")).toBeLessThan(panel.indexOf("{title}"));
  });
});
