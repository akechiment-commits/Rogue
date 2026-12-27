import { useRef, useEffect, useCallback } from "react";

/* 長押しリピート対応モバイルボタン
 * 初回押下即時発火 → REPEAT_DELAY ms 後からリピート開始 → REPEAT_INTERVAL ms 間隔で連続発火
 * ※コンポーネント外で定義することで、ゲーム状態更新時のアンマウントを防ぎタイマーを維持する */
const REPEAT_DELAY = 350;
const REPEAT_INTERVAL = 110;
export function MobileBtn({ label, sub, onClick, onRelease, w, h, fs, color, repeat = false, pressGuardMs = 0, style: s = {} }) {
  const timers = useRef({ delay: null, interval: null });
  const activePointer = useRef(null);
  const lastPress = useRef({ type: null, endedAt: 0 });
  const lastAcceptedAt = useRef(Number.NEGATIVE_INFINITY);
  const cbRef  = useRef(onClick);
  cbRef.current = onClick;
  const onReleaseRef = useRef(onRelease);
  onReleaseRef.current = onRelease;
  const stop = useCallback((e) => {
    if (e && e.pointerId !== activePointer.current) return;
    if (activePointer.current !== null) lastPress.current.endedAt = performance.now();
    clearTimeout(timers.current.delay);
    clearInterval(timers.current.interval);
    timers.current.delay = timers.current.interval = null;
    activePointer.current = null;
    onReleaseRef.current?.();
  }, []);
  /* アンマウント時にタイマーをクリア（画面遷移でリピートが残る問題の防止） */
  useEffect(() => stop, [stop]);
  const start = (e) => {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    if (activePointer.current !== null) return;
    /* Toggle-type buttons: ignore any second press (any pointerType) within pressGuardMs of the last accepted press. Covers delayed compatibility-mouse presses (~300ms after touchend) that slip past both the 300ms cross-type window and a 200ms handler debounce. */
    if (pressGuardMs > 0 && performance.now() - lastAcceptedAt.current < pressGuardMs) return;
    /* タッチ直後に届く別種ポインタ（互換マウス等）による二重発火を無視する */
    if (e.pointerType && lastPress.current.type && e.pointerType !== lastPress.current.type
      && performance.now() - lastPress.current.endedAt < 300) return;
    if (e.pointerType) lastPress.current.type = e.pointerType;
    if (pressGuardMs > 0) lastAcceptedAt.current = performance.now();
    activePointer.current = e.pointerId;
    cbRef.current();
    if (!repeat) return;
    timers.current.delay = setTimeout(() => {
      timers.current.interval = setInterval(() => cbRef.current(), REPEAT_INTERVAL);
    }, REPEAT_DELAY);
  };
  return (
    <button
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      style={{
        width: w, height: h,
        background: "#181828", color: color ?? "#8f8",
        border: "1px solid #3a3a4a", borderRadius: 8,
        fontSize: fs ?? 15, fontWeight: "bold",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        cursor: "pointer", touchAction: "manipulation",
        userSelect: "none", WebkitTapHighlightColor: "transparent",
        padding: sub ? "2px 3px" : undefined,
        ...s,
      }}
    >
      {sub ? <><span style={{ fontSize: 17 }}>{label}</span><span style={{ fontSize: 9, opacity: 0.5 }}>{sub}</span></> : label}
    </button>
  );
}
export function B({ label, onClick, w = 52, h = 52, fs = 18, repeat = true, pressGuardMs = 0, style: s = {} }) {
  return <MobileBtn label={label} onClick={onClick} w={w} h={h} fs={fs} repeat={repeat} pressGuardMs={pressGuardMs} style={s} />;
}
export function AB({ label, sub, onClick, onRelease, color = "#8f8", small, repeat = false }) {
  return <MobileBtn label={label} sub={sub} onClick={onClick} onRelease={onRelease} color={color} repeat={repeat}
    style={{ flex: 1, minWidth: small ? 36 : 44, height: small ? 40 : 48, fontSize: small ? 13 : 15 }} />;
}

/* モバイルパッドの「袋／足／前」位置ボタンの見た目（ラベル・サブ・色）。
 * 押した時の実際の動き（Game.jsx の onClick 分岐順）と一致させるための単一の情報源。
 * 状態ごとにラベルが切り替わらないと、店の会話中に「袋」と表示されたまま
 * 実際はキャンセルになる、といった食い違いが起きる。 */
/* タッチパッドはモバイルレイアウトかつ粗いポインタ（タッチ）の時だけ表示する。
 * PLiCy等の固定枠ではPCでも短辺700px未満でモバイル判定になるため、
 * 画面サイズだけで出すとPCでパッドがメイン画面を圧迫する。 */
export function shouldShowTouchPad(mobile, coarsePointer) {
  return !!mobile && !!coarsePointer;
}

export function getMobilePadAppearance(st = {}) {
  const dim = "#334455";
  const close = (() => {
    const active = (label, sub) => ({ label, sub, color: "#f88" });
    if (st.debugSpellMode) return st.debugSpellMode.category ? active("戻", "戻る") : active("閉", "閉じる");
    if (st.gamepadQuickOpen || st.miniTip || st.showSign || st.spellListMode) return active("閉", "閉じる");
    if (st.nicknameMode) return active("戻", "キャンセル");
    if (st.shopMode) return active("閉", "閉じる");
    if (st.putMode) return active("戻", st.putMode.action === "take" && st.putMode.selectedIdx != null ? "戻る" : "キャンセル");
    if (st.bigboxMode === "put") return active("戻", "キャンセル");
    if (st.bigboxMode === "menu" || st.gachaMode || st.altarMode || st.priestMode || st.merchantMode) return active("閉", "閉じる");
    if (st.showInv && st.invMenuSel !== null && st.invMenuSel !== undefined) return active("戻", "戻る");
    if (st.springMode === "soak") return active("戻", "戻る");
    if (st.springMode || st.identifyMode) return active("閉", "閉じる");
    if (st.mapMode) return active("閉", "閉じる");
    if (st.wishMode) return active("閉", "キャンセル");
    if (st.msgLogMode || st.showScores || st.showSettings || st.showSound || st.showTileEditor) return active("閉", "閉じる");
    if (st.showInv) return active("閉", "閉じる");
    return { label: "袋", sub: "道具", color: st.isAnyModalActive ? dim : "#ff0" };
  })();
  const confirmActive = !!(st.debugSpellMode || st.shopMode || st.spellListMode || st.showInv || st.nicknameMode ||
    st.bigboxMode === "menu" || st.gachaMode || st.altarMode || st.priestMode || st.merchantMode ||
    st.putMode || st.springMode || st.identifyMode);
  const confirm = confirmActive
    ? { label: "決", sub: st.spellListMode ? "詠唱" : "決定", color: "#fc0" }
    : { label: "足", sub: "足元", color: st.isAnyModalActive ? dim : "#0ff" };
  const front = (() => {
    if (st.bigboxMode === "put") return { label: "決", sub: "決定", color: "#fc0" };
    if (st.gachaMode || st.altarMode || st.priestMode || st.merchantMode) return { label: "戻", sub: "閉じる", color: "#f88" };
    if (st.showInv) return { label: "置", sub: "置く", color: st.dropMode ? "#f88" : "#fa8" };
    return { label: "前", sub: "調べる", color: st.isAnyModalActive ? dim : "#4af" };
  })();
  return { close, confirm, front };
}

const TBS = { background: "#2a1a1a", border: "1px solid #5a3a3a", color: "#f88" };
const DBS = { background: "#1a1a2a", border: "1px solid #4a3a6a", color: "#c8f" };
export function DPad({ onClick, throwMode, dashMode, facingMode, setFacingMode, setThrowMode, setDashMode, setMsgs, onFaceCycle, faceCycle, arrowsDimmed = false }) {
  const ds = throwMode ? TBS : dashMode ? DBS : arrowsDimmed ? { opacity: 0.35, color: "#334455" } : {};
  const fs = facingMode ? { background: "#2a2a0a", border: "1px solid #aa0" } : ds;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, flexShrink: 0 }}>
      <div style={{ display: "flex", gap: 2 }}>
        <B label="↖" onClick={() => onClick(-1, -1)} style={fs} />
        <B label="↑"  onClick={() => onClick(0, -1)} style={fs} />
        <B label="↗" onClick={() => onClick(1, -1)}  style={fs} />
      </div>
      <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
        <B label="←" onClick={() => onClick(-1, 0)} style={fs} />
        <B
          label={facingMode ? "✕" : throwMode ? "✕" : dashMode ? "⇒" : "向"}
          fs={facingMode || throwMode || dashMode ? 18 : 13}
          repeat={false}
          onClick={() => {
            /* 連打にそのまま応答する（向き直りの順送り用）。
               かつて入れていた500msガード＋500msデバウンスは、二重発火説が
               誤りだった（真因は useGamepad の毎フレーム解除）ため撤去した。
               同一イベントの互換マウス二重発火は MobileBtn 側の
               「別種ポインタ300ms以内」ガードが引き続き防ぐ。 */
            if (facingMode) {
              /* 周りに何かある間は、押すたびに順番に向き直ってモードを維持する */
              if (onFaceCycle && onFaceCycle()) return;
              setFacingMode(false);
            }
            else if (throwMode) { setThrowMode(null); setMsgs(prev => [...prev.slice(-80), "やめた。"]); }
            else if (dashMode) { setDashMode(false); }
            else { setFacingMode(f => !f); }
          }}
          style={
            facingMode ? { background: "#2a2a0a", border: "1px solid #aa0", color: "#ff4" }
            : throwMode ? { background: "#1a1a1a", border: "1px solid #555", color: "#888" }
            : dashMode  ? { background: "#1a1a2a", border: "1px solid #4a3a6a", color: "#c8f" }
            : { opacity: 0.7 }
          }
        />
        <B label="→" onClick={() => onClick(1, 0)} style={fs} />
      </div>
      <div style={{ display: "flex", gap: 2 }}>
        <B label="↙" onClick={() => onClick(-1, 1)} style={fs} />
        <B label="↓"  onClick={() => onClick(0, 1)} style={fs} />
        <B label="↘" onClick={() => onClick(1, 1)}  style={fs} />
      </div>
    </div>
  );
}
