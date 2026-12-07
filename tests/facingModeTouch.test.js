import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Per-instance persistent hook runtime (same mocking style as
   continuousWaitStop.test.js / mobileButtonPointers.test.js, extended so
   several components can be "rendered" side by side). */
const runtime = vi.hoisted(() => ({
  current: null,
  stores: new Map(),
}));

function store() {
  if (!runtime.stores.has(runtime.current)) {
    runtime.stores.set(runtime.current, { refs: [], states: [], effects: [], ri: 0, si: 0, ei: 0 });
  }
  return runtime.stores.get(runtime.current);
}

vi.mock("react", () => ({
  useRef: (init) => {
    const s = store();
    const i = s.ri++;
    if (!(i in s.refs)) s.refs[i] = { current: init };
    return s.refs[i];
  },
  useState: (init) => {
    const s = store();
    const i = s.si++;
    if (!(i in s.states)) s.states[i] = typeof init === "function" ? init() : init;
    const set = (v) => {
      s.states[i] = typeof v === "function" ? v(s.states[i]) : v;
    };
    return [s.states[i], set];
  },
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  useEffect: (fn, deps) => {
    const s = store();
    const i = s.ei++;
    const prev = s.effects[i];
    const changed =
      !prev ||
      !deps ||
      !prev.deps ||
      deps.length !== prev.deps.length ||
      deps.some((d, j) => !Object.is(d, prev.deps[j]));
    if (changed) {
      prev?.cleanup?.();
      const cleanup = fn();
      s.effects[i] = { deps, cleanup };
    }
  },
}));

import { useGamepad } from "../useGamepad.js";
import { DPad, B, MobileBtn } from "../GameButtons.jsx";
import { cycleFaceAdjacentSomething, listAdjacentSomethingDirs } from "../faceAdjacent.js";
import { BTN } from "../gamepadInput.js";
import { makeEmptyDg, makePlayer } from "./helpers.js";

function renderInstance(id, fn) {
  runtime.current = id;
  const s = store();
  s.ri = 0;
  s.si = 0;
  s.ei = 0;
  return fn();
}

function findButtons(el, out = []) {
  if (!el || typeof el !== "object") return out;
  if (el.type === B) out.push(el);
  const children = el.props?.children;
  if (Array.isArray(children)) children.forEach((c) => findButtons(c, out));
  else if (children) findButtons(children, out);
  return out;
}

describe("モバイル「向」ボタン（タッチで向きモード）", () => {
  let rafTick;
  let buttons;
  let padConnected;
  let nowMs;
  let facing;
  let facingCalls;
  let moves;
  let player;
  let dungeon;
  let sr;

  const setFacingMode = (v) => {
    facingCalls.push(v);
    facing = typeof v === "function" ? v(facing) : v;
  };
  const noop = () => {};

  function renderGamepad() {
    renderInstance("gamepad", () =>
      useGamepad({
        enabled: true,
        aRef: { current: false },
        shiftRef: { current: false },
        keyboardDashRef: { current: false },
        gamepadDashRef: { current: false },
        keyboardShiftRef: { current: false },
        gamepadShiftRef: { current: false },
        arrowHeldRef: { current: {} },
        sr,
        invActRef: { current: null },
        act: noop,
        doDash: noop,
        dead: false,
        showInvRef: { current: false },
        dropModeRef: { current: false },
        spellListModeRef: { current: false },
        spellConfirmRef: { current: null },
        msgsRef: { current: [] },
        facingMode: facing,
        setSpellListMode: noop,
        setSpellMenuSel: noop,
        setSpellPage: noop,
        setMapMode: noop,
        setNicknameMode: noop,
        setNicknameInput: noop,
        setShowSettings: noop,
        setShowSound: noop,
        setShowScores: noop,
        setShowTileEditor: noop,
        setExitHubConfirm: noop,
        setFacingMode,
        setGs: noop,
        setRbHeldUi: noop,
        getLookDesc: () => "",
        setMsgs: noop,
      }),
    );
  }

  /* Game.jsx の DPad 配線（7284-7332）をそのまま再現 */
  function renderDPad() {
    return renderInstance("dpad", () =>
      DPad({
        onClick: (dx, dy) => {
          if (facing) {
            sr.current.player.facing = { dx, dy };
            setFacingMode(false);
            return;
          }
          moves.push([dx, dy]);
        },
        throwMode: null,
        dashMode: false,
        facingMode: facing,
        setFacingMode,
        setThrowMode: noop,
        setDashMode: noop,
        setMsgs: noop,
        faceCycle: !!(facing && sr.current?.player && sr.current?.dungeon && listAdjacentSomethingDirs(sr.current.player, sr.current.dungeon).length > 0),
        onFaceCycle: () => {
          const s = sr.current;
          if (s?.player && s?.dungeon && cycleFaceAdjacentSomething(s.player, s.dungeon)) return true;
          return false;
        },
      }),
    );
  }

  function renderAll() {
    renderGamepad();
    return renderDPad();
  }

  function tapButton(label, instanceId) {
    const tree = renderAll();
    const el = findButtons(tree).find((b) => b.props.label === label);
    expect(el, `button ${label}`).toBeTruthy();
    const mbEl = renderInstance(instanceId, () => B(el.props));
    const btn = renderInstance(instanceId, () => MobileBtn(mbEl.props));
    const ev = (pointerId, pointerType) => ({ pointerId, pointerType, button: 0, preventDefault: () => {} });
    btn.props.onPointerDown(ev(1, "touch"));
    btn.props.onPointerUp(ev(1, "touch"));
    /* 実タップではこの後に click が来るが、ボタン要素に onClick は無く、
       ルート onClick は unlockAudio + focus のみで facingMode には触れない */
    expect(btn.props.onClick).toBeUndefined();
  }

  function frames(n = 3) {
    for (let i = 0; i < n; i++) rafTick(1000 + i * 16);
  }

  beforeEach(() => {
    runtime.stores = new Map();
    rafTick = null;
    buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    padConnected = false;
    nowMs = 10000;
    facing = false;
    facingCalls = [];
    moves = [];
    player = makePlayer({ x: 5, y: 5 });
    const monster = { id: 1, x: 6, y: 5, hp: 10 };
    dungeon = makeEmptyDg({ monsters: [monster] });
    sr = { current: { player, dungeon } };
    vi.stubGlobal("window", {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal("requestAnimationFrame", (fn) => {
      rafTick = fn;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("navigator", {
      getGamepads: () =>
        padConnected
          ? [{ connected: true, mapping: "standard", buttons, axes: [0, 0, 0, 0] }]
          : [null, null, null, null],
    });
    vi.stubGlobal("performance", { now: () => nowMs });
    /* GameButtons.jsx は classic JSX runtime（グローバル React.createElement）で
       コンパイルされるため、要素オブジェクトを組み立てる最小実装を差す */
    vi.stubGlobal("React", {
      createElement: (type, props, ...children) => ({
        type,
        props: {
          ...(props || {}),
          children: children.length <= 1 ? children[0] : children,
        },
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("パッド未接続の実機相当: 「向」を1回タップしたら向きモードに入ったままになる", () => {
    renderAll();
    tapButton("向", "centre");
    expect(facing).toBe(true);
    renderAll();
    frames(3);
    expect(facing).toBe(true);
    expect(facingCalls.filter((v) => v === false)).toHaveLength(0);
  });

  it("モード中に「向」をもう1回押すと、隣の何かの方向を向いてモードを維持する", () => {
    renderAll();
    tapButton("向", "centre");
    renderAll();
    frames(2);
    expect(facing).toBe(true);
    nowMs += 1000;
    tapButton("✕", "centre");
    expect(player.facing).toEqual({ dx: 1, dy: 0 });
    expect(facing).toBe(true);
    renderAll();
    frames(2);
    expect(facing).toBe(true);
  });

  it("モード中に方向ボタンを押すと、その方向を向いてモードを抜ける", () => {
    renderAll();
    tapButton("向", "centre");
    renderAll();
    frames(1);
    expect(facing).toBe(true);
    nowMs += 1000;
    tapButton("↓", "dir-down");
    expect(player.facing).toEqual({ dx: 0, dy: 1 });
    expect(facing).toBe(false);
  });

  it("モード中の連打（100ms間隔）でも、押すたびに向き直りが1段ずつ進む", () => {
    /* 隣接3方向に敵を置く（時計回り順: 東→南→西） */
    dungeon = makeEmptyDg({
      monsters: [
        { id: 1, x: 6, y: 5, hp: 10 },
        { id: 2, x: 5, y: 6, hp: 10 },
        { id: 3, x: 4, y: 5, hp: 10 },
      ],
    });
    sr = { current: { player, dungeon } };
    renderAll();
    tapButton("向", "centre");
    expect(facing).toBe(true);
    /* 初期 facing は南（デフォルト）。南の次は時計回りで西→東→南→西… */
    const expected = [
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
    ];
    for (const want of expected) {
      nowMs += 100;
      tapButton("✕", "centre");
      expect(player.facing).toEqual(want);
      expect(facing).toBe(true);
    }
    renderAll();
    frames(2);
    expect(facing).toBe(true);
  });

  it("ゲームパッドのX長押し中に切断されたら、向きモードは後片付けで解除される", () => {
    padConnected = true;
    renderAll();
    buttons[BTN.X] = { pressed: true, value: 1 };
    rafTick(2000);
    expect(facing).toBe(true);
    renderAll();
    rafTick(2100);
    padConnected = false;
    rafTick(2200);
    expect(facing).toBe(false);
  });
});
