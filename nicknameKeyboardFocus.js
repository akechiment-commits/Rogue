/* 名前付けの直接入力へモバイルパッドで進んだ時のソフトウェアキーボード対策。
 *
 * パッドの決定は pointerdown で発火する。その時点で入力画面へ切り替わり
 * autoFocus が入力欄へフォーカスしても、Android Chrome はキーボードを
 * 開かないことがある（直接タップの click 経由では開く）。
 * しかも入力欄はフォーカス済みのままになるため、その後入力欄を
 * タップしてもキーボードが開かず、入力できない状態になる。
 *
 * 対策として、パッドを離す pointerup（直接タップの click と同じ
 * タップ完了のタイミング）で blur→focus をやり直し、フォーカス変化を
 * 作ってキーボードを開かせる。 */
export function refocusNicknameInput(input) {
  if (!input || typeof input.focus !== "function") return false;
  /* 既にフォーカス済みだと focus() だけではキーボードが開かないため、
   * 一度 blur してフォーカス変化を作る。 */
  if (input.ownerDocument?.activeElement === input && typeof input.blur === "function") {
    input.blur();
  }
  try {
    input.focus({ preventScroll: true });
  } catch {
    input.focus();
  }
  return true;
}

/* 次の pointerup で一度だけ入力欄へ再フォーカスする。
 * pointercancel・時間切れでは何もせず解除する。解除関数を返す。 */
export function armNicknameInputRefocusOnPointerUp({ eventTarget, getInput, timeoutMs = 5000 } = {}) {
  if (!eventTarget || typeof eventTarget.addEventListener !== "function") return () => {};
  let done = false;
  let timer = null;
  const cleanup = () => {
    if (done) return;
    done = true;
    eventTarget.removeEventListener("pointerup", onPointerUp, true);
    eventTarget.removeEventListener("pointercancel", cleanup, true);
    if (timer !== null) clearTimeout(timer);
  };
  const onPointerUp = () => {
    cleanup();
    refocusNicknameInput(typeof getInput === "function" ? getInput() : null);
  };
  eventTarget.addEventListener("pointerup", onPointerUp, true);
  eventTarget.addEventListener("pointercancel", cleanup, true);
  timer = setTimeout(cleanup, timeoutMs);
  return cleanup;
}
