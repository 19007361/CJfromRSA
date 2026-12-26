import React, { useCallback, useEffect, useRef, useState } from 'react';
import './DiceDrawer.css';

// Shared pull-out dice generator for 6-Dice and Yahtzee.
// The drawer only opens when its handle is dragged past half the viewport;
// releasing earlier animates it back to the left edge. A plain tap does nothing.

const PIPS = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

const ROLL_MS = 650;
const TICK_MS = 70;
const DRAG_SLOP = 4; // px of movement before a press counts as a drag
const FARKLE_PAUSE_MS = 1200; // let the player see the dead roll before the Farkle prompt
const HOT_TOAST_MS = 2400;

const randomFace = () => {
  try {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  } catch {
    return Math.floor(Math.random() * 6) + 1;
  }
};

const panelWidth = () => Math.round(window.innerWidth * 0.8);

function Die({ value, state, animate, onClick, index }) {
  const held = state === 'pending' || state === 'locked';
  return (
    <button
      type="button"
      className={`dd-die ${held ? 'held' : ''} ${state === 'locked' ? 'locked' : ''} ${animate ? 'rolling' : ''} ${value ? '' : 'blank'}`}
      onClick={onClick}
      aria-pressed={held}
      aria-label={
        value
          ? `Die ${index + 1}: ${value}${state === 'locked' ? ', added' : state === 'pending' ? ', held' : ''}`
          : `Die ${index + 1}, not rolled`
      }
    >
      {value ? (
        <span className="dd-face">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((cell) => (
            <span key={cell} className={`dd-pip ${PIPS[value].includes(cell) ? 'on' : ''}`} />
          ))}
        </span>
      ) : (
        <span className="dd-question">?</span>
      )}
      {held && <span className="dd-held-tag">{state === 'locked' ? 'ADDED' : 'HELD'}</span>}
    </button>
  );
}

const HANDLE_H = 44;

// Two rule sets share this component:
//  * Yahtzee: pass maxRolls. Tap a die to hold it (stays in place); ROLL rerolls the rest, N left.
//  * Farkle:  pass scoreHold. Tap dice to set them aside (they move to the end); "Hold then ROLL" is only
//             enabled when every held die scores, hands them to onHold(), then rerolls the rest.
//             A dead roll calls onFarkle() and closes the drawer. If every die still in play can
//             score, a HOT DICE! toast shows; holding them all rolls a fresh six straight away.
// getAnchorTop(handleHeight) -> viewport px for the handle's top edge, or null to use the CSS default.
function DiceDrawer({
  diceCount = 6,
  holdLabel = 'Tap a die to hold it',
  getAnchorTop = null,
  onAddDice = null, // (values:number[]) => void — shows an "Add dice" button when given
  maxRolls = null, // Yahtzee: rolls per turn
  scoreHold = null, // Farkle: (values:number[]) => points | null (null = not every die scores)
  onHold = null, // Farkle: (values:number[]) => void, called when "Hold then ROLL" is pressed
  isFarkle = null, // Farkle: (rolledValues:number[]) => boolean, true when nothing scores
  onFarkle = null, // Farkle: called after a dead roll
  resetKey = null, // change this (e.g. the active player) to start the generator over
}) {
  const count = diceCount;
  const farkleMode = !!scoreHold;
  const propsRef = useRef({});
  propsRef.current = { scoreHold, onHold, isFarkle, onFarkle };
  const handleRef = useRef(null);
  const panelRef = useRef(null);
  const widthRef = useRef(panelWidth());
  const anchorRef = useRef(getAnchorTop);
  anchorRef.current = getAnchorTop;

  const [width, setWidth] = useState(panelWidth);
  const [open, setOpen] = useState(false);
  const [dragX, setDragX] = useState(null); // px the panel is pulled out while dragging, else null
  const [values, setValues] = useState([]);
  const [pendingOrder, setPendingOrder] = useState([]); // held dice, in the order they were tapped
  const [lockedOrder, setLockedOrder] = useState([]); // Farkle: dice already handed to the game this turn
  const [rolling, setRolling] = useState(false);
  const [rollingIdx, setRollingIdx] = useState([]);
  const [farkling, setFarkling] = useState(false);
  const [hotToast, setHotToast] = useState(false);
  const [rollNo, setRollNo] = useState(0);
  const drag = useRef(null);
  const rollTimer = useRef(null);
  const farkleTimer = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    const onResize = () => setWidth(panelWidth());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(
    () => () => {
      clearInterval(rollTimer.current);
      clearTimeout(farkleTimer.current);
      clearTimeout(toastTimer.current);
    },
    []
  );

  // Keep the handle glued to the game's anchor element (it moves with scrolling and layout changes).
  // The panel is a compact card, not a full-height sidebar: it sits as close to the anchor as the
  // viewport allows, and the handle stays level with the anchor even when the card had to shift.
  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const panel = panelRef.current;
      const handle = handleRef.current;
      if (panel && handle) {
        const w = panelWidth();
        if (w !== widthRef.current) {
          widthRef.current = w;
          setWidth(w);
        }
        const panelH = panel.offsetHeight;
        const vh = window.innerHeight;
        const raw = anchorRef.current ? anchorRef.current(HANDLE_H) : null;
        const anchor = raw != null && Number.isFinite(raw) ? raw : vh * 0.38;
        const maxTop = Math.max(8, vh - panelH - 8);
        const panelTop = Math.round(Math.max(8, Math.min(maxTop, anchor - 8)));
        const handleTop = Math.round(Math.max(8, Math.min(panelH - HANDLE_H - 8, anchor - panelTop)));
        const key = `${panelTop}/${handleTop}`;
        if (key !== last) {
          last = key;
          panel.style.top = `${panelTop}px`;
          handle.style.top = `${handleTop}px`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Esc closes an open drawer.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const x = dragX != null ? dragX : open ? width : 0;
  const clamp = useCallback((v) => Math.max(0, Math.min(width, v)), [width]);

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.current = {
      id: e.pointerId,
      startClientX: e.clientX,
      startX: open ? width : 0,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.startClientX;
    if (!d.moved && Math.abs(dx) < DRAG_SLOP) return;
    d.moved = true;
    // Handle sticks to the finger: panel offset = where it started + how far the pointer moved.
    setDragX(clamp(d.startX + dx));
  };

  const finishDrag = (e, cancelled) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!d.moved) {
      // Plain tap: only closes an already-open drawer, never opens it.
      if (!cancelled && open) setOpen(false);
      return;
    }
    const finalX = clamp(d.startX + (e.clientX - d.startClientX));
    setDragX(null);
    // Pulled out at least half the viewport -> stays open, otherwise it slides back.
    setOpen(!cancelled && finalX >= window.innerWidth / 2);
  };

  // Keyboard users (Enter/Space fire click with detail 0) can toggle it; mouse/touch clicks never do.
  const onHandleClick = (e) => {
    if (e.detail === 0) setOpen((o) => !o);
  };

  const resetDice = () => {
    clearInterval(rollTimer.current);
    clearTimeout(farkleTimer.current);
    clearTimeout(toastTimer.current);
    setRolling(false);
    setRollingIdx([]);
    setFarkling(false);
    setValues([]);
    setPendingOrder([]);
    setLockedOrder([]);
    setRollNo(0);
    setHotToast(false);
  };

  // New turn (e.g. the active player changed) -> start over.
  const firstKey = useRef(true);
  useEffect(() => {
    if (firstKey.current) {
      firstKey.current = false;
      return;
    }
    resetDice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  // Randomises `idxs` on top of `base` with a short tumble, then calls afterLand(finalValues).
  const startRoll = (idxs, base, afterLand) => {
    const final = base.slice();
    idxs.forEach((i) => {
      final[i] = randomFace();
    });
    setRollingIdx(idxs);
    setRolling(true);
    const start = Date.now();
    clearInterval(rollTimer.current);
    rollTimer.current = setInterval(() => {
      if (Date.now() - start >= ROLL_MS) {
        clearInterval(rollTimer.current);
        setValues(final);
        setRolling(false);
        setRollingIdx([]);
        afterLand(final);
        return;
      }
      const frame = base.slice();
      idxs.forEach((i) => {
        frame[i] = randomFace();
      });
      setValues(frame);
    }, TICK_MS);
  };

  const showHotToast = () => {
    setHotToast(true);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setHotToast(false), HOT_TOAST_MS);
  };

  // After a Farkle-mode roll lands: dead roll -> Farkle; every rolled die can score -> hot dice.
  const checkFarkle = (final, idxs) => {
    const { isFarkle: dead, onFarkle: press, scoreHold: score } = propsRef.current;
    const rolled = idxs.map((i) => final[i]);
    if (!dead || !dead(rolled)) {
      if (score && score(rolled) != null) showHotToast();
      return;
    }
    setFarkling(true);
    farkleTimer.current = setTimeout(() => {
      setOpen(false);
      if (press) press(); // same as pressing the red Farkle! button on the game screen
      resetDice();
    }, FARKLE_PAUSE_MS);
  };

  const allIdx = () => Array.from({ length: count }, (_, i) => i);
  const busy = rolling || farkling;

  const roll = () => {
    if (busy) return;
    if (farkleMode) {
      const freshSix = () => {
        setPendingOrder([]);
        setLockedOrder([]);
        setRollNo((n) => n + 1);
        const idxs = allIdx();
        startRoll(idxs, Array(count).fill(0), (final) => checkFarkle(final, idxs));
      };
      if (!values.length) {
        freshSix();
        return;
      }
      const pv = pendingOrder.map((i) => values[i]);
      if (!pendingOrder.length || propsRef.current.scoreHold(pv) == null) return;
      if (propsRef.current.onHold) propsRef.current.onHold(pv); // adds the melds like the main-screen buttons
      const nextLocked = [...lockedOrder, ...pendingOrder];
      if (nextLocked.length >= count) {
        // Hot dice used up: carry straight on with a fresh six.
        setHotToast(false);
        freshSix();
        return;
      }
      setLockedOrder(nextLocked);
      setPendingOrder([]);
      const idxs = allIdx().filter((i) => !nextLocked.includes(i));
      setRollNo((n) => n + 1);
      startRoll(idxs, values, (final) => checkFarkle(final, idxs));
      return;
    }
    // Yahtzee: hold = keep, roll the rest.
    if (maxRolls != null && rollNo >= maxRolls) return;
    const idxs = values.length ? allIdx().filter((i) => !pendingOrder.includes(i)) : allIdx();
    if (!idxs.length) return;
    setRollNo((n) => n + 1);
    startRoll(idxs, values.length ? values : Array(count).fill(0), () => {});
  };

  const toggleHold = (i) => {
    if (busy || !values[i] || lockedOrder.includes(i)) return;
    setPendingOrder((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));
  };

  const addToGame = () => {
    if (!onAddDice || !values.length || busy) return;
    onAddDice(values.slice(0, count));
    setOpen(false); // get the card out of the way so the scorecard is visible
  };

  const pendingValues = pendingOrder.map((i) => values[i]);
  const holdPoints = farkleMode && pendingOrder.length ? scoreHold(pendingValues) : null;
  const rollsLeft = maxRolls != null ? Math.max(0, maxRolls - rollNo) : null;
  const freeIdx = allIdx().filter((i) => !lockedOrder.includes(i) && !pendingOrder.includes(i));
  // Farkle puts dice you set aside at the end of the tray; Yahtzee keeps them where they are.
  const order = farkleMode ? [...freeIdx, ...lockedOrder, ...pendingOrder] : allIdx();
  const total = values.slice(0, count).reduce((s, v) => s + (v || 0), 0);

  let rollDisabled = busy;
  let rollContent = 'ROLL';
  if (busy) {
    rollContent = rolling ? 'Rolling…' : 'ROLL';
  } else if (farkleMode) {
    if (values.length) {
      rollContent = 'Hold then ROLL';
      rollDisabled = holdPoints == null;
    }
  } else {
    if (maxRolls != null) {
      rollDisabled = rollsLeft === 0 || (values.length > 0 && pendingOrder.length >= count);
      rollContent = (
        <>
          ROLL <span className="dd-left">({rollsLeft} left)</span>
        </>
      );
    } else {
      rollDisabled = values.length > 0 && pendingOrder.length >= count;
    }
  }

  let summary;
  if (!values.length) summary = <span className="dd-hint">{holdLabel}</span>;
  else if (farkleMode) {
    if (farkling) summary = <span className="dd-farkle-msg">Farkle!</span>;
    else if (rolling) summary = null;
    else if (!pendingOrder.length) summary = <span className="dd-hint">Tap the dice that score</span>;
    else if (holdPoints == null) summary = <span className="dd-hint bad">Every held die must score</span>;
    else
      summary = (
        <span>
          Holding <strong>+{holdPoints}</strong>
        </span>
      );
  } else {
    summary = (
      <>
        <span>
          Total <strong>{total}</strong>
        </span>
        {pendingOrder.length > 0 && <span>{pendingOrder.length} held</span>}
      </>
    );
  }
  const dragging = dragX != null;
  const progress = width ? x / width : 0;

  return (
    <>
      <div
        className={`dd-backdrop ${open ? 'open' : ''}`}
        style={{ opacity: progress * 0.55, transition: dragging ? 'none' : undefined }}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        className={`dd-panel ${dragging ? 'dragging' : ''}`}
        style={{ width, transform: `translateX(${x - width}px)` }}
        aria-label="Dice generator"
        aria-hidden={!open && !dragging}
      >
        <div className="dd-inner" inert={!open ? '' : undefined}>
          <div className="dd-tray">
            {order.map((i) => (
              <Die
                key={i}
                index={i}
                value={values[i]}
                state={lockedOrder.includes(i) ? 'locked' : pendingOrder.includes(i) ? 'pending' : 'free'}
                animate={rollingIdx.includes(i)}
                onClick={() => toggleHold(i)}
              />
            ))}
          </div>

          <div className="dd-summary">{summary}</div>

          <div className="dd-actions">
            <button type="button" className="dd-roll" onClick={roll} disabled={rollDisabled}>
              {rollContent}
            </button>
            <button type="button" className="dd-reset" onClick={resetDice} disabled={busy || !values.length}>
              Reset
            </button>
          </div>

          {onAddDice && (
            <button type="button" className="dd-add" onClick={addToGame} disabled={busy || !values.length}>
              <span className="dd-add-plus" aria-hidden="true">+</span>
              <span>Add dice</span>
            </button>
          )}
        </div>

        <button
          ref={handleRef}
          type="button"
          className="dd-handle"
          aria-label={open ? 'Dice generator: drag left to close' : 'Dice generator: drag right to pull out'}
          aria-expanded={open}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          onClick={onHandleClick}
        >
          <span className="dd-handle-icon" aria-hidden="true">🎲</span>
          <span className={`dd-handle-caret ${open ? 'open' : ''}`} aria-hidden="true">›</span>
        </button>
      </aside>

      {hotToast && (
        <div className="dd-hot" role="status">
          <div className="dd-hot-fire" aria-hidden="true">🔥</div>
          <div className="dd-hot-title">HOT DICE!</div>
          <div className="dd-hot-sub">You can keep rolling!</div>
        </div>
      )}
    </>
  );
}

export default DiceDrawer;
