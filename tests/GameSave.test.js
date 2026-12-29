import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import {
  saveGameState,
  loadGameState,
  clearGameSave,
  hasGameSave,
} from "../GameSave.js";
import { clearSave } from "../SaveData.js";
import { makeEmptyDg } from "./helpers.js";
import { MW, MH } from "../utils.js";

const LEGACY_KEY = "roguelike_dungeon_save_v1";

function makeIndexedDb(initialSave) {
  const saved = new Map([["current", initialSave]]);
  const database = {
    close() { this.onclose?.(); },
    transaction() {
      const requests = [];
      const store = {
        get(key) {
          const request = {};
          requests.push(() => {
            request.result = structuredClone(saved.get(key));
            request.onsuccess?.();
          });
          return request;
        },
        put(value, key) {
          const snapshot = structuredClone(value);
          requests.push(() => saved.set(key, snapshot));
          return {};
        },
      };
      const tx = { objectStore: () => store };
      queueMicrotask(() => {
        for (const request of requests) request();
        tx.oncomplete?.();
      });
      return tx;
    },
  };
  return {
    failure: null,
    close: () => database.close(),
    open() {
      const request = {};
      queueMicrotask(() => {
        if (this.failure === "blocked") {
          request.onblocked();
        } else if (this.failure === "denied") {
          request.error = new DOMException("storage denied", "SecurityError");
          request.onerror();
        } else {
          request.result = database;
          request.onsuccess();
        }
      });
      return request;
    },
  };
}

function readLocalSave() {
  return JSON.parse(localStorage.getItem(LEGACY_KEY)).data;
}

function savedFloor(overrides = {}) {
  return makeEmptyDg({
    visible: Array.from({ length: MH }, () => Array(MW).fill(false)),
    explored: Array.from({ length: MH }, () => Array(MW).fill(false)),
    ...overrides,
  });
}

function makeSession() {
  const sword = { id: "w1", name: "短剣", type: "weapon", atk: 3 };
  const armor = { id: "a1", name: "皮の服", type: "armor", def: 2 };
  const inventory = [sword, armor];
  return {
    player: {
      hp: 80,
      maxHp: 100,
      x: 5,
      y: 5,
      inventory,
      weapon: sword,
      armor,
      arrow: null,
      rings: [],
    },
    dungeon: savedFloor({ depth: 3 }),
    floors: { 3: savedFloor({ depth: 3 }) },
    ident: new Set(["p:heal", "s:teleport"]),
    identifiedBigboxes: new Set(["refill"]),
    fakeNames: { "p:heal": "赤い液体" },
    bbFakeNames: {},
    nicknames: {},
    isDebugRun: false,
    dungeonType: "beginner",
    maxDepth: 10,
    allBcKnown: true,
    relicGuardianSpawnCount: 7,
    floorTurns: 42,
    runActiveMs: 12345,
    penSpriteMap: { holy: 3 },
    potionSpriteMap: { heal: 7 },
  };
}

describe("GameSave", () => {
  let indexedDb;

  afterEach(() => {
    indexedDb?.close();
    indexedDb = null;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("ブラウザがストレージへのアクセスを拒否しても拠点と初期化処理を落とさない", async () => {
    indexedDb = makeIndexedDb();
    indexedDb.failure = "denied";
    vi.stubGlobal("indexedDB", indexedDb);
    vi.stubGlobal("localStorage", {
      getItem() { throw new Error("storage denied"); },
      setItem() { throw new Error("storage denied"); },
      removeItem() { throw new Error("storage denied"); },
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await hasGameSave()).toBe(false);
    await expect(saveGameState(makeSession(), [], null, null)).resolves.toBe(false);
    await expect(clearGameSave()).resolves.toBe(false);
    expect(() => clearSave()).not.toThrow();
  });

  beforeEach(() => {
    vi.stubGlobal("indexedDB", undefined);
    vi.stubGlobal("localStorage", {
      _data: {},
      getItem(k) { return this._data[k] ?? null; },
      setItem(k, v) { this._data[k] = v; },
      removeItem(k) { delete this._data[k]; },
    });
  });

  it("セッションを保存して復元できる", async () => {
    const session = makeSession();
    const msgs = ["テストメッセージ"];
    expect(await saveGameState(session, msgs, { type: "beginner" }, null)).toBe(true);
    expect(await hasGameSave()).toBe(true);

    const loaded = await loadGameState();
    expect(loaded.player.hp).toBe(80);
    expect(loaded.player.weapon).toBe(loaded.player.inventory[0]);
    expect(loaded.player.armor).toBe(loaded.player.inventory[1]);
    expect(loaded.ident).toEqual(new Set(["p:heal", "s:teleport"]));
    expect(loaded.identifiedBigboxes).toEqual(new Set(["refill"]));
    expect(loaded.relicGuardianSpawnCount).toBe(7);
    expect(loaded.floorTurns).toBe(42);
    expect(loaded.runActiveMs).toBe(12345);
    expect(loaded.penSpriteMap).toEqual({ holy: 3 });
    expect(loaded.potionSpriteMap).toEqual({ heal: 7 });
    expect(loaded.msgs).toEqual(["テストメッセージ"]);
    expect(loaded.dungeonConfig).toEqual({ type: "beginner" });
    expect(readLocalSave().version).toBe(2);
  });

  it("登録アイテム（種類キー＋祝呪判明状態）を保存して復元し、旧 registeredIdx は捨てる", async () => {
    const session = makeSession();
    session.player.registeredItem = {
      kindKey: "potion:heal", type: "potion", bc: "blessed",
      displayName: "赤い液体", realName: "回復薬", identKey: "p:heal",
    };
    session.player.registeredIdx = 1;
    expect(await saveGameState(session, [], null, null)).toBe(true);
    const saved = readLocalSave();
    expect(saved.player.registeredItem).toEqual(session.player.registeredItem);
    expect(saved.player.registeredIdx).toBeUndefined();
    const loaded = await loadGameState();
    expect(loaded.player.registeredItem).toEqual(session.player.registeredItem);
    expect(loaded.player.registeredIdx).toBeUndefined();
  });

  it("旧価格で店に並んでいる買い戻し用の宝石は、再開した階と訪問済みの階で新価格になる", async () => {
    const session = makeSession();
    session.player.depth = 12;
    const gem = { type: "gem", name: "トパーズ", basePrice: 500, originDepth: 2, _gemBuyPrice: 500 };
    session.dungeon.items = [
      { ...gem, id: "current", shopPrice: 2750 },
      { ...gem, id: "escalated", _gemBuyPrice: 6750, shopPrice: 9000 },
      { type: "gem", id: "fresh", basePrice: 500, originDepth: 12, shopPrice: 500 },
    ];
    session.floors = { 10: savedFloor({ items: [{ ...gem, id: "visited", shopPrice: 2400 }] }) };
    session.player.inventory.push({ ...gem, id: "labeled", shopPrice: 2750, _shopCharge: 2250 });
    await saveGameState(session, [], null, null);
    const loaded = await loadGameState();
    expect(loaded.dungeon.items.map(item => item.shopPrice)).toEqual([4500, 4500, 500]);
    expect(loaded.floors[10].items[0].shopPrice).toBe(3800);
    expect(loaded.player.inventory.find(item => item.id === "labeled")._shopCharge).toBe(2250);
    await saveGameState(loaded, [], null, null);
    expect((await loadGameState()).dungeon.items[0].shopPrice).toBe(4500);
  });

  it("v1 の途中セーブを v2 として読み込める", async () => {
    await saveGameState(makeSession(), ["以前のメッセージ"], null, null);
    const legacy = readLocalSave();
    legacy.version = 1;
    delete legacy.nicknames;
    delete legacy.identifiedBigboxes;
    delete legacy.penSpriteMap;
    delete legacy.potionSpriteMap;
    legacy.dungeon.bigboxes = [{ kind: "refill", name: "充填の大箱", revealed: true }];
    localStorage._data.roguelike_dungeon_save_v1 = JSON.stringify(legacy);

    const loaded = await loadGameState();
    expect(loaded.player.weapon).toBe(loaded.player.inventory[0]);
    expect(loaded.nicknames).toEqual({});
    expect(loaded.identifiedBigboxes).toEqual(new Set(["refill"]));
    expect(loaded.penSpriteMap).toEqual({});
    expect(loaded.potionSpriteMap).toEqual({});
  });

  it("内部用の重力の力を途中セーブから除去する", async () => {
    const session = makeSession();
    const gravityTrigger = { name: "重力の力", type: "misc" };
    const ring = { id: "r1", name: "力の指輪", type: "ring" };
    session.player.inventory = [gravityTrigger, ...session.player.inventory, ring];
    session.player.weapon = session.player.inventory[1];
    session.player.armor = session.player.inventory[2];
    session.player.rings = [ring];
    session.dungeon.items = [{ ...gravityTrigger, x: 5, y: 5 }];
    session.floors[2] = savedFloor({ depth: 2, items: [{ ...gravityTrigger, x: 3, y: 3 }] });

    expect(await saveGameState(session, [], null, null)).toBe(true);
    const loaded = await loadGameState();

    expect(loaded.player.inventory.some(item => item.name === "重力の力")).toBe(false);
    expect(loaded.player.weapon?.name).toBe("短剣");
    expect(loaded.player.armor?.name).toBe("皮の服");
    expect(loaded.player.rings).toEqual([loaded.player.inventory[2]]);
    expect(loaded.dungeon.items).toEqual([]);
    expect(loaded.floors[2].items).toEqual([]);
  });

  it("未知の版または壊れた途中セーブは読み込まない", async () => {
    localStorage.setItem("roguelike_dungeon_save_v1", JSON.stringify({ version: 99 }));
    expect(await hasGameSave()).toBe(false);
    expect(await loadGameState()).toBeNull();

    localStorage.setItem("roguelike_dungeon_save_v1", JSON.stringify({ version: 2, player: {} }));
    expect(await loadGameState()).toBeNull();
  });

  it.each([
    data => { delete data.dungeon; },
    data => { data.dungeon.map = []; },
    data => { data.dungeon.explored[0] = []; },
    data => { data.dungeon.monsters = [null]; },
    data => { data.floors[3] = null; },
    data => { data.player.x = MW; },
    data => { data.player.inventory.push(null); },
  ])("復元後に描画や階移動を落とす構造のセーブを拒否する %#", async corrupt => {
    await saveGameState(makeSession(), [], null, null);
    const data = readLocalSave();
    corrupt(data);
    localStorage.setItem("roguelike_dungeon_save_v1", JSON.stringify(data));
    expect(await loadGameState()).toBeNull();
  });

  it("途中セーブ内の旧名モンスター図鑑も読み込み時に移行する", async () => {
    const discoveries = {
      monsters: {
        "解装士": { name: "解装士", tile: 156, count: 1 },
        "強引タヌキ": { name: "強引タヌキ", tile: 214, count: 2 },
      },
    };
    expect(await saveGameState(makeSession(), [], null, discoveries)).toBe(true);
    const monsters = (await loadGameState()).discoveries.monsters;
    expect(monsters["強引タヌキ"].count).toBe(3);
    expect(monsters["解装士"]).toBeUndefined();
  });

  it("clearGameSave で削除される", async () => {
    await saveGameState(makeSession(), [], null, null);
    await clearGameSave();
    expect(await hasGameSave()).toBe(false);
    expect(await loadGameState()).toBeNull();
  });

  it("IndexedDB が開けない間は旧セーブを更新し、復旧時に新しい進行を移す", async () => {
    const session = makeSession();
    expect(await saveGameState(session, [], null, null)).toBe(true);
    const legacy = readLocalSave();
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy));
    indexedDb = makeIndexedDb(legacy);
    indexedDb.failure = "denied";
    vi.stubGlobal("indexedDB", indexedDb);

    const loaded = await loadGameState();
    expect(loaded.floorTurns).toBe(42);
    loaded.floorTurns = 43;
    expect(await saveGameState(loaded, [], null, null)).toBe(true);
    expect((await loadGameState()).floorTurns).toBe(43);

    indexedDb.failure = null;
    expect(await hasGameSave()).toBe(true);
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
    expect((await loadGameState()).floorTurns).toBe(43);
  });

  it("IndexedDB が開けない間に削除したセーブは復旧後も再開できない", async () => {
    indexedDb = makeIndexedDb();
    vi.stubGlobal("indexedDB", indexedDb);
    expect(await saveGameState(makeSession(), [], null, null)).toBe(true);
    indexedDb.close();
    indexedDb.failure = "blocked";

    expect(await clearGameSave()).toBe(true);
    expect(await hasGameSave()).toBe(false);

    indexedDb.failure = null;
    expect(await hasGameSave()).toBe(false);
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
    expect(await loadGameState()).toBeNull();
  });

  it("同期済みの代替セーブが残っても IndexedDB の新しい進行を巻き戻さない", async () => {
    const session = makeSession();
    expect(await saveGameState(session, [], null, null)).toBe(true);
    indexedDb = makeIndexedDb();
    vi.stubGlobal("indexedDB", indexedDb);
    vi.spyOn(localStorage, "removeItem").mockImplementation(() => { throw new Error("storage denied"); });

    expect((await loadGameState()).floorTurns).toBe(42);
    expect(readLocalSave().floorTurns).toBe(42);
    const blockedRead = vi.spyOn(localStorage, "getItem").mockImplementation(() => { throw new Error("storage denied"); });
    session.floorTurns = 43;
    expect(await saveGameState(session, [], null, null)).toBe(true);
    blockedRead.mockRestore();
    expect((await loadGameState()).floorTurns).toBe(43);
  });

  it("連続する保存は最後のターンのスナップショットを残す", async () => {
    const session = makeSession();
    session.player.turns = 10;
    const first = saveGameState(session, [], null, null);
    session.player.turns = 11;
    const second = saveGameState(session, [], null, null);
    session.player.turns = 12;
    await Promise.all([first, second]);
    expect((await loadGameState()).player.turns).toBe(11);
  });

  it("消去より前の保留中セーブを破棄し、消去後は新しい冒険を保存できる", async () => {
    const prior = saveGameState(makeSession(), [], null, null);
    const cleared = clearGameSave();
    const afterClear = loadGameState();
    const newRun = makeSession();
    newRun.player.turns = 0;
    const next = saveGameState(newRun, [], null, null);
    await Promise.all([prior, cleared, next]);
    expect(await afterClear).toBeNull();
    expect((await loadGameState()).player.turns).toBe(0);
  });
});
