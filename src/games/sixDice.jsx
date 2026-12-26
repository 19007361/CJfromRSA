import React, { useEffect, useRef, useState } from 'react';
import './sixDice.css';
import DiceDrawer from './DiceDrawer';

const MELDS = [
  { label: 'A one', value: 100, dice: '⚀' },
  { label: 'A five', value: 50, dice: '⚄' },
  { label: 'Triple one', value: 1000, dice: '⚀⚀⚀' },
  { label: 'Triple two', value: 200, dice: '⚁⚁⚁' },
  { label: 'Triple three', value: 300, dice: '⚂⚂⚂' },
  { label: 'Triple four', value: 400, dice: '⚃⚃⚃' },
  { label: 'Triple five', value: 500, dice: '⚄⚄⚄' },
  { label: 'Triple six', value: 600, dice: '⚅⚅⚅' },
  { label: 'Four of a kind', value: 1000, dice: '🎲×4' },
  { label: 'Five of a kind', value: 2000, dice: '🎲×5' },
  { label: 'Six of a kind', value: 3000, dice: '🎲×6' },
  { label: 'Three pairs', value: 1500, dice: '👯×3' },
  { label: 'Full run', value: 2500, dice: '⚀⚁⚂⚃⚄⚅' },
];

// ---- Dice-generator scoring (Farkle). Uses the same MELDS the main-screen chips add. ----
const MELD_BY_LABEL = Object.fromEntries(MELDS.map((m) => [m.label, m]));
const TRIPLE_LABEL = { 1: 'Triple one', 2: 'Triple two', 3: 'Triple three', 4: 'Triple four', 5: 'Triple five', 6: 'Triple six' };
const KIND_LABEL = { 4: 'Four of a kind', 5: 'Five of a kind', 6: 'Six of a kind' };
const SINGLE_LABEL = { 1: 'A one', 5: 'A five' };

const faceCounts = (values) => {
  const c = [0, 0, 0, 0, 0, 0, 0];
  values.forEach((v) => {
    c[v] += 1;
  });
  return c;
};

// Every way to use exactly n dice showing `face`, as lists of meld labels.
const faceOptions = (face, n) => {
  if (n === 0) return [[]];
  const opts = [];
  const single = SINGLE_LABEL[face];
  if (single) opts.push(Array(n).fill(single));
  if (n >= 3) {
    opts.push([n === 3 ? TRIPLE_LABEL[face] : KIND_LABEL[n]]);
    if (single && n > 3) opts.push([TRIPLE_LABEL[face], ...Array(n - 3).fill(single)]);
  }
  return opts;
};

const meldsScore = (labels) => labels.reduce((s, l) => s + MELD_BY_LABEL[l].value, 0);

// Best way to score ALL of `values` as melds, or null if any die would be left over.
export const scoreHeldDice = (values) => {
  if (!values.length) return null;
  const c = faceCounts(values);
  const candidates = [];
  let perFace = [];
  for (let f = 1; f <= 6; f += 1) {
    const opts = faceOptions(f, c[f]);
    if (!opts.length) {
      perFace = null;
      break;
    }
    perFace.push(opts.reduce((best, o) => (meldsScore(o) > meldsScore(best) ? o : best)));
  }
  if (perFace) candidates.push(perFace.flat());
  if (values.length === 6) {
    const nonZero = c.slice(1).filter((n) => n > 0);
    if (nonZero.length === 6) candidates.push(['Full run']);
    if (nonZero.length === 3 && nonZero.every((n) => n === 2)) candidates.push(['Three pairs']);
  }
  if (!candidates.length) return null;
  const labels = candidates.reduce((best, o) => (meldsScore(o) > meldsScore(best) ? o : best));
  return { score: meldsScore(labels), melds: labels.map((l) => MELD_BY_LABEL[l]) };
};

// True when a roll has nothing that scores (a Farkle).
export const isFarkleRoll = (values) => {
  const c = faceCounts(values);
  if (c[1] > 0 || c[5] > 0) return false;
  if (c.some((n) => n >= 3)) return false;
  if (values.length === 6 && c.slice(1).filter((n) => n === 2).length === 3) return false;
  return true;
};

const MAX_PLAYERS = 6;
const MIN_PLAYERS = 1; // solo play allowed; going from 2 to 1 asks first
const STORAGE_KEY = 'sixdice-players-v1';

const genId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const makePlayer = (name) => ({ id: genId(), name, total: 0, round: [] });

const loadPlayers = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= MIN_PLAYERS) {
        return parsed.slice(0, MAX_PLAYERS).map((p, i) => ({
          id: String(p?.id || genId()),
          name: String(p?.name || `Player ${i + 1}`).slice(0, 20),
          total: Math.max(0, Number(p?.total) || 0),
          round: Array.isArray(p?.round)
            ? p.round
                .filter((e) => e && Number(e.value) > 0)
                .map((e, j) => ({
                  id: e.id || `${Date.now()}-${i}-${j}`,
                  label: String(e.label || ''),
                  value: Number(e.value) || 0,
                }))
            : [],
        }));
      }
    }
  } catch {
    // fall through to defaults
  }
  return [makePlayer('Player 1'), makePlayer('Player 2')];
};

const roundSum = (round) => round.reduce((s, e) => s + (Number(e.value) || 0), 0);

const ACTIVE_KEY = 'sixdice-active-v1';

function SixDice() {
  const [players, setPlayers] = useState(loadPlayers);
  const [activeIndex, setActiveIndex] = useState(() => {
    try {
      const n = Number(localStorage.getItem(ACTIVE_KEY));
      return Number.isInteger(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  });
  const [pendingRemove, setPendingRemove] = useState(null); // { playerIndex, entryId }
  const [rulesOpen, setRulesOpen] = useState(false);
  const [pendingFarkle, setPendingFarkle] = useState(null); // playerIndex
  const [resultToast, setResultToast] = useState(null); // message string
  const [milestone, setMilestone] = useState(null); // { playerIndex, name, total }
  const [isFullscreen, setIsFullscreen] = useState(false);
  const toastTimer = useRef(null);
  const undoTimer = useRef(null);
  const [lastBank, setLastBank] = useState(null); // { id, name, sum, round, at } — survives the toast for late undo
  const [undoVisible, setUndoVisible] = useState(false);
  const [pendingUndo, setPendingUndo] = useState(null); // playerIndex awaiting undo confirm
  const [pendingReset, setPendingReset] = useState(false);
  const [turnNo, setTurnNo] = useState(0);
  const [pendingSolo, setPendingSolo] = useState(null); // index to remove when going solo
  const countRef = useRef(players.length);
  countRef.current = players.length;
  const crumbRef = useRef(null);
  const [crumbNav, setCrumbNav] = useState({ left: false, right: false });

  const updateCrumbNav = () => {
    const el = crumbRef.current;
    if (!el) {
      setCrumbNav({ left: false, right: false });
      return;
    }
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const pos = Math.min(el.scrollLeft, max);
    setCrumbNav({ left: pos > 2, right: pos < max - 2 });
  };

  const scrollCrumb = (dir) => {
    const el = crumbRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(80, el.clientWidth * 0.8), behavior: 'smooth' });
  };

  const activeRoundLen = players[activeIndex]?.round.length ?? 0;

  // Keep the crumb pinned to the newest (rightmost) meld; recompute arrows
  // immediately too so removing chips can't leave a stale arrow behind
  useEffect(() => {
    updateCrumbNav();
    const el = crumbRef.current;
    if (!el) return;
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, activeRoundLen]);

  useEffect(() => {
    updateCrumbNav();
    window.addEventListener('resize', updateCrumbNav);
    return () => window.removeEventListener('resize', updateCrumbNav);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tabRefsTop = useRef([]);
  const tabRefsBottom = useRef([]);
  const suppressCentre = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(players));
    } catch {
      // storage full / private mode — game still works in memory
    }
  }, [players]);

  useEffect(() => {
    setActiveIndex((i) => Math.min(i, players.length - 1));
  }, [players.length]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_KEY, String(activeIndex));
    } catch {
      // ignore
    }
  }, [activeIndex]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);

  const goLeft = () => setActiveIndex((i) => (i - 1 + players.length) % players.length);
  const goRight = () => setActiveIndex((i) => (i + 1) % players.length);

  // Keep the active tab centred in the strip so the previous/next tabs stay visible
  // (skipped while a drag-reorder is in flight so the page doesn't jump away)
  useEffect(() => {
    if (suppressCentre.current) {
      suppressCentre.current = false;
      return;
    }
    tabRefsTop.current[activeIndex]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    tabRefsBottom.current[activeIndex]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeIndex, players.length]);

  const enterFullscreen = () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        const p = el.requestFullscreen({ navigationUI: 'hide' });
        if (p && p.catch) p.catch(() => {});
      }
    } catch {
      // fall back to CSS-only fullscreen
    }
    setIsFullscreen(true);
  };

  const exitFullscreen = () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        const p = document.exitFullscreen();
        if (p && p.catch) p.catch(() => {});
      }
    } catch {
      // ignore
    }
    setIsFullscreen(false);
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    document.body.classList.add('sixdice-fs-on');
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') exitFullscreen();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('sixdice-fs-on');
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen]);

  const addMeld = (playerIndex, meld) => {
    const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, label: meld.label, value: meld.value };
    setPlayers((prev) => prev.map((p, i) => (i === playerIndex ? { ...p, round: [...p.round, entry] } : p)));
  };

  const confirmRemove = () => {
    if (!pendingRemove) return;
    const { playerIndex, entryId } = pendingRemove;
    setPlayers((prev) => prev.map((p, i) => (i === playerIndex ? { ...p, round: p.round.filter((e) => e.id !== entryId) } : p)));
    setPendingRemove(null);
  };

  const flashResultAndAdvance = (playerIndex, toast) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setPendingRemove(null);
    setPendingFarkle(null);
    setTurnNo((n) => n + 1); // new turn: resets the dice drawer even when the same (solo) player goes again
    const next = (playerIndex + 1) % Math.max(1, countRef.current);
    setActiveIndex(next);
    setResultToast(toast);
    toastTimer.current = setTimeout(() => {
      setResultToast(null);
      toastTimer.current = null;
    }, 2400);
  };

  const bankPoints = (playerIndex) => {
    const p = players[playerIndex];
    if (!p) return;
    const sum = roundSum(p.round);
    if (sum === 0) return;
    const newTotal = p.total + sum;
    const name = p.name || `Player ${playerIndex + 1}`;
    const roundCopy = [...p.round];
    setPlayers((prev) =>
      prev.map((q, j) => (j === playerIndex ? { ...q, total: q.total + sum, round: [] } : q))
    );
    setPendingRemove(null);
    setPendingFarkle(null);
    if (undoTimer.current) {
      clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
    setLastBank({ id: p.id, name, sum, round: roundCopy, at: Date.now() });
    setUndoVisible(true);
    undoTimer.current = setTimeout(() => {
      setUndoVisible(false);
      undoTimer.current = null;
    }, 5000);
    if (p.total < 10000 && newTotal >= 10000) {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      setResultToast(null);
      setMilestone({ playerIndex, name, total: newTotal });
    } else {
      flashResultAndAdvance(playerIndex, { name, sub: `banked ${sum.toLocaleString()} points!`, total: newTotal });
    }
  };

  const revertBank = (idx, record) => {
    setPlayers((prev) =>
      prev.map((q, j) =>
        j === idx ? { ...q, total: Math.max(0, q.total - record.sum), round: [...record.round, ...q.round] } : q
      )
    );
    setActiveIndex(idx);
  };

  const clearBankTimers = () => {
    if (undoTimer.current) {
      clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    setResultToast(null);
    setUndoVisible(false);
  };

  const undoLastBank = () => {
    if (!lastBank) return;
    const idx = players.findIndex((q) => q.id === lastBank.id);
    clearBankTimers();
    setLastBank(null);
    setPendingUndo(null);
    if (idx === -1) return;
    revertBank(idx, lastBank);
  };

  // Tapping the last banker's tab offers a late undo; any other tab just switches.
  const tapTab = (i) => {
    const tapped = players[i];
    if (tapped && lastBank && lastBank.id === tapped.id && i !== activeIndex) {
      setPendingUndo(i);
      return;
    }
    setActiveIndex(i);
  };

  const confirmTabUndo = () => {
    if (pendingUndo == null || !lastBank) {
      setPendingUndo(null);
      return;
    }
    const idx = players.findIndex((q) => q.id === lastBank.id);
    setPendingUndo(null);
    clearBankTimers();
    setLastBank(null);
    if (idx === -1) return;
    revertBank(idx, lastBank);
  };

  const declineTabUndo = () => {
    if (pendingUndo == null) return;
    const idx = pendingUndo;
    setPendingUndo(null);
    clearBankTimers();
    setLastBank(null);
    if (idx >= 0 && idx < players.length) setActiveIndex(idx);
  };

  const dismissMilestone = () => {
    if (milestone == null) return;
    const next = (milestone.playerIndex + 1) % Math.max(1, countRef.current);
    setMilestone(null);
    setActiveIndex(next);
  };

  const farkleRound = (playerIndex) => {
    const p = players[playerIndex];
    if (!p) return;
    setPlayers((prev) => prev.map((q, j) => (j === playerIndex ? { ...q, round: [] } : q)));
    flashResultAndAdvance(playerIndex, { name: p.name || `Player ${playerIndex + 1}`, sub: 'got 0 points due to a Farkle!', total: null });
  };

  const addPlayer = () => {
    setPlayers((prev) => {
      if (prev.length >= MAX_PLAYERS) return prev;
      return [...prev, makePlayer(`Player ${prev.length + 1}`)];
    });
    setActiveIndex(players.length < MAX_PLAYERS ? players.length : players.length - 1);
  };

  const removePlayer = (index) => {
    if (players.length <= MIN_PLAYERS) return;
    const removedId = players[index]?.id;
    if (lastBank && lastBank.id === removedId) {
      setLastBank(null);
      setUndoVisible(false);
    }
    setPendingUndo(null);
    setPlayers((prev) => prev.filter((_, i) => i !== index));
    setActiveIndex((ai) => {
      if (ai === index) return Math.max(0, Math.min(ai, players.length - 2));
      if (ai > index) return ai - 1;
      return ai;
    });
    if (pendingFarkle === index) setPendingFarkle(null);
    else if (pendingFarkle != null && pendingFarkle > index) setPendingFarkle(pendingFarkle - 1);
    if (pendingRemove) {
      if (pendingRemove.playerIndex === index) setPendingRemove(null);
      else if (pendingRemove.playerIndex > index) {
        setPendingRemove({ ...pendingRemove, playerIndex: pendingRemove.playerIndex - 1 });
      }
    }
  };

  const rename = (index, name) => {
    const clean = String(name).slice(0, 20);
    setPlayers((prev) => prev.map((p, i) => (i === index ? { ...p, name: clean } : p)));
  };

  const [dragState, setDragState] = useState(null); // { id, overId }

  const movePlayer = (fromIdx, toIdx) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    suppressCentre.current = true;
    setPlayers((prev) => {
      if (fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setActiveIndex((ai) => {
      if (ai === fromIdx) return toIdx;
      if (fromIdx < ai && toIdx >= ai) return ai - 1;
      if (fromIdx > ai && toIdx <= ai) return ai + 1;
      return ai;
    });
  };

  const resetAll = () => {
    setActiveIndex(0); // clearing scores starts again from the first player
    setPlayers((prev) => prev.map((p) => ({ ...p, total: 0, round: [] })));
    setPendingRemove(null);
    setLastBank(null);
    setUndoVisible(false);
    setPendingUndo(null);
  };

  const renderPlayerTabs = (id, refs) => (
    <div className={`sixdice-tabs sixdice-tabs-${id}${players.length === 2 ? ' sixdice-tabs-duo' : ''}`} role="tablist" aria-label="Players">
      <button className="sixdice-arrow" onClick={goLeft} aria-label="Previous player">
        ‹
      </button>
      <div className="sixdice-tab-strip">
        {players.map((p, i) => (
          <button
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            aria-selected={i === activeIndex}
            className={`sixdice-tab ${i === activeIndex ? 'active' : ''}`}
            onClick={() => tapTab(i)}
          >
            <span className="sixdice-tab-name">{p.name || `Player ${i + 1}`}</span>
            <span className="sixdice-tab-total">{p.total.toLocaleString()}</span>
          </button>
        ))}
      </div>
      <button className="sixdice-arrow" onClick={goRight} aria-label="Next player">
        ›
      </button>
    </div>
  );

  return (
    <div className={`sixdice-page ${isFullscreen ? 'sixdice-fullscreen' : ''}`}>
      <button className="sixdice-exit-fullscreen" onClick={exitFullscreen} aria-label="Exit fullscreen">
        <span className="material-symbols-outlined" aria-hidden="true">fullscreen_exit</span>
      </button>
      <DiceDrawer
        diceCount={6}
        holdLabel="Roll, then tap the dice that score"
        resetKey={`${activeIndex}-${turnNo}`}
        scoreHold={(vals) => {
          const r = scoreHeldDice(vals);
          return r ? r.score : null;
        }}
        onHold={(vals) => {
          // Same as tapping each matching meld chip on the main screen.
          const r = scoreHeldDice(vals);
          if (r) r.melds.forEach((m) => addMeld(activeIndex, m));
        }}
        isFarkle={isFarkleRoll}
        onFarkle={() => setPendingFarkle(activeIndex)}
        getAnchorTop={() => {
          // In the white gap just below the "Full run" meld chip.
          const chip = [...document.querySelectorAll('.sixdice-chip')].find((c) =>
            c.textContent.includes('Full run')
          );
          return chip ? chip.getBoundingClientRect().bottom + 2 : null;
        }}
      />
      <h1 className="sixdice-title">🎲 6-Dice Game</h1>

      <div className="sixdice-rules">
        <button
          className="sixdice-rules-toggle"
          aria-expanded={rulesOpen}
          onClick={() => setRulesOpen((o) => !o)}
        >
          <span>Rules</span>
          <span className={`sixdice-rules-caret ${rulesOpen ? 'open' : ''}`} aria-hidden="true">
            ▾
          </span>
        </button>
        {rulesOpen && (
          <div className="sixdice-rules-body">
            <ul>
              <li><i>Meld: A combination of dice that scores points.</i></li>
              <li>Goal: first player past <strong>10,000 points</strong> wins!</li>
              <li>On your turn, roll all six dice, then set aside <strong>at least one scoring meld</strong> from the table below e.g. a single 1, three of a kind, three pairs, etc.</li>
              <li>After setting melds aside, either <strong>Bank</strong> to keep the round&apos;s points and pass on to the next player, or risk it and re-roll the remaining dice to grow the round total.</li>
              <li><strong>Farkle!</strong> If a roll scores nothing, you lose <i>all your points</i> this round and your turn ends.</li>
              <li><strong>Hot dice!</strong> if all six dice score, you may roll all six again and keep adding to the same round.</li>
              <li>After you <strong>Bank</strong> your points, play passes to the next player</li>
            </ul>
            <div className="sixdice-meld-card">
        <table className="sixdice-meld-table">
          <thead>
            <tr>
              <th>Meld</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {MELDS.map((m) => (
              <tr key={m.label}>
                <td>{m.label}</td>
                <td>{m.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
            </div>
          </div>
        )}
      </div>

      {renderPlayerTabs('top', tabRefsTop)}

      <div className="sixdice-board">
        {(() => {
          const p = players[activeIndex];
          if (!p) return null;
          const roundTotal = roundSum(p.round);
          return (
            <div className="sixdice-player">
              <div className="sixdice-sheet-top">
                <span className="sixdice-name-badge">{p.name || `Player ${activeIndex + 1}`}</span>
                <button
                  className="sixdice-fullscreen-btn"
                  onClick={enterFullscreen}
                  aria-label="Fullscreen scoreboard"
                >
                  <span className="sixdice-fullscreen-icon" aria-hidden="true">⛶</span>
                  <span>Full screen</span>
                </button>
                <span className="sixdice-total-badge" title="Banked total">
                  <span className="sixdice-total-eyebrow">TOTAL</span>
                  <span>{p.total.toLocaleString()}</span>
                </span>
              </div>

              <div className="sixdice-round-row">
                <button
                  className="sixdice-farkle"
                  onClick={() => setPendingFarkle(activeIndex)}
                  disabled={p.round.length === 0}
                >
                  Farkle!
                </button>
                <div className="sixdice-round-hero">
                  <span className="sixdice-round-eyebrow">Round</span>
                  <span className="sixdice-round-number">+{roundTotal.toLocaleString()}</span>
                </div>
                <button
                  className="sixdice-bank"
                  onClick={() => bankPoints(activeIndex)}
                  disabled={p.round.length === 0}
                >
                  Bank points
                </button>
              </div>

              {p.round.length > 0 && (
                <div className="sixdice-crumb-wrap">
                  <div
                    className="sixdice-crumb"
                    ref={crumbRef}
                    onScroll={updateCrumbNav}
                    aria-label={`Points added this round by ${p.name}`}
                  >
                    {p.round.map((e) => (
                      <span key={e.id} className="sixdice-crumb-item">
                        +{e.value} {e.label}
                        <button
                          className="sixdice-crumb-x"
                          aria-label={`Remove +${e.value} ${e.label}`}
                          onClick={() => setPendingRemove({ playerIndex: activeIndex, entryId: e.id })}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                  {crumbNav.left && (
                    <button className="sixdice-crumb-nav left" onClick={() => scrollCrumb(-1)} aria-label="Scroll to earlier melds">
                      ‹
                    </button>
                  )}
                  {crumbNav.right && (
                    <button className="sixdice-crumb-nav right" onClick={() => scrollCrumb(1)} aria-label="Scroll to later melds">
                      ›
                    </button>
                  )}
                </div>
              )}

              <div className="sixdice-chips">
                {MELDS.map((m) => {
                  const hasCross = m.dice.includes('×');
                  const isLong = [...m.dice].length > 3;
                  return (
                    <button key={`${m.label}-${m.value}`} className="sixdice-chip" onClick={() => addMeld(activeIndex, m)}>
                      <span className="sixdice-chip-value">+{m.value}</span>
                      <span
                        className={`sixdice-chip-dice ${isLong ? 'sixdice-chip-dice-small' : ''} ${hasCross ? 'sixdice-chip-dice-compact' : ''}`}
                        aria-hidden="true"
                      >
                        {m.dice}
                      </span>
                      <span className={`sixdice-chip-label ${hasCross ? 'sixdice-chip-label-small' : ''}`}>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {renderPlayerTabs('bottom', tabRefsBottom)}

      <div className="sixdice-setup">
        <h2>Players</h2>
        {players.map((p, i) => (
          <label
            key={p.id}
            className={`sixdice-row ${dragState?.id === p.id ? 'dragging' : ''} ${dragState?.overId === p.id && dragState?.id !== p.id ? 'drop-target' : ''}`}
            draggable
            onDragStart={(e) => {
              if (e.dataTransfer) {
                e.dataTransfer.setData('text/plain', p.id);
                e.dataTransfer.effectAllowed = 'move';
              }
              document.body.style.overflow = 'hidden';
              setDragState({ id: p.id, overId: null });
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (!dragState?.id || dragState.id === p.id) return;
              const from = players.findIndex((q) => q.id === dragState.id);
              if (from !== -1 && from !== i) movePlayer(from, i);
              setDragState((d) => (d ? { ...d, overId: p.id } : d));
            }}
            onDrop={(e) => {
              e.preventDefault();
              document.body.style.overflow = '';
              setDragState(null);
            }}
            onDragEnd={() => {
              document.body.style.overflow = '';
              setDragState(null);
            }}
          >
            <span className="sixdice-drag-handle" aria-hidden="true">⠿</span>
            <span>Player {i + 1}</span>
            <input
              type="text"
              value={p.name}
              maxLength={20}
              placeholder={`Player ${i + 1}`}
              onChange={(e) => rename(i, e.target.value)}
            />
            <button
              className="sixdice-row-delete"
              onClick={() => (players.length === 2 ? setPendingSolo(i) : removePlayer(i))}
              disabled={players.length <= MIN_PLAYERS}
              aria-label={`Remove ${p.name || `Player ${i + 1}`}`}
            >
              ✕
            </button>
          </label>
        ))}
        <button
          className="sixdice-add-player"
          onClick={addPlayer}
          disabled={players.length >= MAX_PLAYERS}
        >
          + Add player
        </button>
        <button className="sixdice-reset" onClick={() => setPendingReset(true)}>
          ↻ Reset all scores
        </button>
      </div>

      {pendingReset && (
        <div className="sixdice-confirm-backdrop" onClick={() => setPendingReset(false)}>
          <div className="sixdice-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>Reset all scores? Everyone goes back to zero and Player 1 starts.</p>
            <div className="sixdice-confirm-actions">
              <button className="sixdice-confirm-yes" onClick={() => { resetAll(); setPendingReset(false); }}>
                Yes, reset
              </button>
              <button className="sixdice-confirm-no" onClick={() => setPendingReset(false)}>
                Keep scores
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingSolo != null && players[pendingSolo] && (
        <div className="sixdice-confirm-backdrop" onClick={() => setPendingSolo(null)}>
          <div className="sixdice-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>
              Play this alone? This removes <strong>{players[pendingSolo].name || `Player ${pendingSolo + 1}`}</strong>.
            </p>
            <div className="sixdice-confirm-actions">
              <button className="sixdice-confirm-yes" onClick={() => { removePlayer(pendingSolo); setPendingSolo(null); }}>
                Yes, play alone
              </button>
              <button className="sixdice-confirm-no" onClick={() => setPendingSolo(null)}>
                Keep both
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingRemove && (
        <div className="sixdice-confirm-backdrop" onClick={() => setPendingRemove(null)}>
          <div className="sixdice-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>
              Remove{' '}
              <strong>
                +{players[pendingRemove.playerIndex]?.round.find((e) => e.id === pendingRemove.entryId)?.value}{' '}
                {players[pendingRemove.playerIndex]?.round.find((e) => e.id === pendingRemove.entryId)?.label}
              </strong>{' '}
              from {players[pendingRemove.playerIndex]?.name || 'this player'}&apos;s round?
            </p>
            <div className="sixdice-confirm-actions">
              <button className="sixdice-confirm-yes" onClick={confirmRemove}>
                Yes, remove
              </button>
              <button className="sixdice-confirm-no" onClick={() => setPendingRemove(null)}>
                Keep
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingFarkle != null && (() => {
        const fp = players[pendingFarkle];
        if (!fp) return null;
        const fsum = roundSum(fp.round);
        return (
          <div className="sixdice-confirm-backdrop" onClick={() => setPendingFarkle(null)}>
            <div className="sixdice-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <p>
                Score <strong>0</strong> for {fp.name || `Player ${pendingFarkle + 1}`}&apos;s round due to a Farkle?
                {fsum > 0 && <> This clears +{fsum.toLocaleString()}.</>}
              </p>
              <div className="sixdice-confirm-actions">
                <button className="sixdice-confirm-yes" onClick={() => farkleRound(pendingFarkle)}>
                  Yes, farkle
                </button>
                <button className="sixdice-confirm-no" onClick={() => setPendingFarkle(null)}>
                  Keep rolling
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {resultToast && (() => {
        const glowLevel = Math.min(10, Math.floor((resultToast.total ?? 0) / 1000));
        const t = glowLevel / 10;
        const r = Math.round(123 + (255 - 123) * t);
        const g = Math.round(237 + (225 - 237) * t);
        const b = Math.round(159 + 80 * t - 159 * t);
        const glowStyle = {
          color: `rgb(${r}, ${g}, ${b})`,
          textShadow: `0 0 ${6 + glowLevel * 3}px rgba(${r}, ${g}, ${b}, ${(0.35 + glowLevel * 0.06).toFixed(2)})`,
        };
        return (
          <div className="sixdice-result-backdrop">
            <div className="sixdice-result" role="status">
              <div className="sixdice-result-name">{resultToast.name}</div>
              <div className="sixdice-result-msg">{resultToast.sub}</div>
              {resultToast.total != null && (
                <div className="sixdice-result-total">
                  <span className="sixdice-result-total-label">TOTAL</span>
                  <span className="sixdice-result-total-value" style={glowStyle}>
                    {resultToast.total.toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {undoVisible && lastBank && (
        <button className="sixdice-undo" onClick={undoLastBank}>
          <span className="sixdice-undo-text">Undo {lastBank.name}&apos;s bank!</span>
          <span className="sixdice-undo-bar" key={lastBank.at} aria-hidden="true" />
        </button>
      )}

      {pendingUndo != null && lastBank && (
        <div className="sixdice-confirm-backdrop" onClick={() => setPendingUndo(null)}>
          <div className="sixdice-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>
              Undo {lastBank.name}&apos;s bank of +{lastBank.sum.toLocaleString()}? The dice return to
              their round so it can still be edited.
            </p>
            <div className="sixdice-confirm-actions">
              <button className="sixdice-confirm-yes" onClick={confirmTabUndo}>
                Yes, undo it
              </button>
              <button className="sixdice-confirm-no" onClick={declineTabUndo}>
                No, next round
              </button>
            </div>
          </div>
        </div>
      )}

      {milestone && (
        <div className="sixdice-milestone-backdrop" onClick={dismissMilestone}>
          <div className="sixdice-milestone" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="sixdice-milestone-stars" aria-hidden="true">🎉 🏆 🎉</div>
            <p>
              <strong>{milestone.name} reached 10,000 points!</strong>
            </p>
            <div className="sixdice-milestone-total">Total: {milestone.total.toLocaleString()}</div>
            <button className="sixdice-milestone-continue" onClick={dismissMilestone}>
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SixDice;
