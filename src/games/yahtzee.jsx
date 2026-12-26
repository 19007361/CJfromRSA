import React, { useEffect, useRef, useState } from 'react';
import './yahtzee.css';
import DiceDrawer from './DiceDrawer';

const DICE_FACES = ['?', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

const CATS = [
  { key: 'ones', label: 'Ones', face: 1, sub: 'Sum all 1s' },
  { key: 'twos', label: 'Twos', face: 2, sub: 'Sum all 2s' },
  { key: 'threes', label: 'Threes', face: 3, sub: 'Sum all 3s' },
  { key: 'fours', label: 'Fours', face: 4, sub: 'Sum all 4s' },
  { key: 'fives', label: 'Fives', face: 5, sub: 'Sum all 5s' },
  { key: 'sixes', label: 'Sixes', face: 6, sub: 'Sum all 6s' },
  { key: 'sum', label: 'Subtotal', calc: true, sub: 'Upper subtotal' },
  { key: 'bonus', label: 'Bonus', calc: true, sub: '35 pts if Subtotal 63+' },
  { key: 'threeKind', label: '3 of a kind', sub: 'Total ALL dice' },
  { key: 'fourKind', label: '4 of a kind', sub: 'Total ALL dice' },
  { key: 'fullHouse', label: 'Full House', sub: '25 points' },
  { key: 'smallStraight', label: 'Small straight', sub: '30 points' },
  { key: 'largeStraight', label: 'Large straight', sub: '40 points' },
  { key: 'chance', label: 'Chance', sub: 'Total ALL dice' },
  { key: 'yahtzee', label: 'YAHTZEE', sub: '50 points' },
  { key: 'total', label: 'TOTAL SCORE', calc: true, sub: null },
];

const UPPER_KEYS = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
const LOWER_KEYS = ['threeKind', 'fourKind', 'fullHouse', 'smallStraight', 'largeStraight', 'chance', 'yahtzee'];
const SCORING_KEYS = [...UPPER_KEYS, ...LOWER_KEYS];

const CONFETTI_COLORS = ['#f44336', '#ffeb3b', '#4caf50', '#2196f3', '#ff9800', '#e91e63', '#9c27b0'];
const CONFETTI = Array.from({ length: 40 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: ((i * 13) % 20) / 10,
  dur: 2.4 + ((i * 7) % 10) / 10,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  size: 6 + (i % 3) * 3,
  round: i % 3 === 0,
}));

const MAX_PLAYERS = 6;
// Scorecard text size (per device): scale on top of the base size in yahtzee.css.
const FONT_KEY = 'yahtzee-font-scale';
const FONT_MIN = 0.7;
const FONT_MAX = 1.6;
const FONT_STEP = 0.1;
const MIN_PLAYERS = 1; // solo play allowed; going from 2 to 1 asks first
const STORAGE_KEY = 'yahtzee-v1';
const ACTIVE_KEY = 'yahtzee-active-v1';

const genId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const makePlayer = (name) => ({ id: genId(), name, scores: {} });
const freshTurn = () => ({ dice: [] });

const loadPlayers = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= MIN_PLAYERS) {
        return parsed.slice(0, MAX_PLAYERS).map((p, i) => ({
          id: String(p?.id || genId()),
          name: String(p?.name || `Player ${i + 1}`).slice(0, 20),
          scores: p?.scores && typeof p.scores === 'object' ? p.scores : {},
        }));
      }
    }
  } catch {
    // fall through to defaults
  }
  return [makePlayer('Player 1'), makePlayer('Player 2')];
};

// --- scoring engine (dice = array of 1..6, nulls ignored) ---
const faceCounts = (dice) => {
  const c = [0, 0, 0, 0, 0, 0, 0];
  dice.forEach((d) => {
    if (d >= 1 && d <= 6) c[d] += 1;
  });
  return c;
};

const diceSum = (dice) => dice.reduce((s, d) => s + (d || 0), 0);

const hasRun = (counts, len) => {
  let run = 0;
  for (let f = 1; f <= 6; f += 1) {
    run = counts[f] > 0 ? run + 1 : 0;
    if (run >= len) return true;
  }
  return false;
};

const upperSum = (scores) => UPPER_KEYS.reduce((s, k) => s + (Number(scores[k]) || 0), 0);
const lowerSum = (scores) => LOWER_KEYS.reduce((s, k) => s + (Number(scores[k]) || 0), 0);
const bonusFor = (scores) => (upperSum(scores) >= 63 ? 35 : 0);
const totalFor = (scores) => upperSum(scores) + bonusFor(scores) + lowerSum(scores);

// Potential score for one open category from the current dice; null when no dice set yet
const suggestFor = (key, dice) => {
  if (!dice.some((d) => d != null)) return null;
  const c = faceCounts(dice);
  const sum = diceSum(dice);
  const cat = CATS.find((x) => x.key === key);
  if (cat && cat.face) return cat.face * c[cat.face];
  switch (key) {
    case 'threeKind':
      return c.some((x) => x >= 3) ? sum : 0;
    case 'fourKind':
      return c.some((x) => x >= 4) ? sum : 0;
    case 'fullHouse':
      return (c.includes(3) && c.includes(2)) || c.some((x) => x === 5) ? 25 : 0;
    case 'smallStraight':
      return hasRun(c, 4) ? 30 : 0;
    case 'largeStraight':
      return hasRun(c, 5) ? 40 : 0;
    case 'chance':
      return sum;
    case 'yahtzee':
      return c.some((x) => x === 5) ? 50 : 0;
    default:
      return null;
  }
};

function Yahtzee() {
  const [players, setPlayers] = useState(loadPlayers);
  const [activeIndex, setActiveIndex] = useState(() => {
    try {
      const n = Number(localStorage.getItem(ACTIVE_KEY));
      return Number.isInteger(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  });
  const [turn, setTurn] = useState(freshTurn);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pendingScore, setPendingScore] = useState(null); // { key, label, value }
  const [dragState, setDragState] = useState(null); // { id, overId }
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

  const goLeft = () => setActiveIndex((i) => (i - 1 + players.length) % players.length);
  const goRight = () => setActiveIndex((i) => (i + 1) % players.length);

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
    document.body.classList.add('yz-fs-on');
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') exitFullscreen();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('yz-fs-on');
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen]);

  const [scoreToast, setScoreToast] = useState(null); // { name, label, value }
  const [gameEnd, setGameEnd] = useState(null); // { stage, name, total }
  const endTimer = useRef(null);
  const [lastScore, setLastScore] = useState(null); // { id, key, name, dice } — survives the toast for late undo
  const [undoVisible, setUndoVisible] = useState(false);
  const [pendingUndo, setPendingUndo] = useState(null); // playerIndex awaiting undo confirm
  const [pendingReset, setPendingReset] = useState(false);
  const [turnNo, setTurnNo] = useState(0);
  const [fontOpen, setFontOpen] = useState(false);
  const [fontScale, setFontScale] = useState(() => {
    try {
      const v = parseFloat(localStorage.getItem(FONT_KEY));
      return v >= FONT_MIN && v <= FONT_MAX ? v : 1;
    } catch {
      return 1;
    }
  });
  const changeFont = (delta) => {
    setFontScale((prev) => {
      const next = Math.round(Math.min(FONT_MAX, Math.max(FONT_MIN, prev + delta)) * 10) / 10;
      try { localStorage.setItem(FONT_KEY, String(next)); } catch { /* per-device nicety only */ }
      return next;
    });
  };
  const [pendingSolo, setPendingSolo] = useState(null); // index to remove when going solo
  const [editMode, setEditMode] = useState(false); // ✏️ on: every score cell is tappable to fix it
  const [editCell, setEditCell] = useState(null); // { pi, key, label, dice: [{id,value}] }
  const [unevenWarn, setUnevenWarn] = useState(null); // [{ name, count }] when players' filled rows don't match
  const unevenTimer = useRef(null);
  const toastTimer = useRef(null);
  const undoTimer = useRef(null);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    if (endTimer.current) clearTimeout(endTimer.current);
    if (unevenTimer.current) clearTimeout(unevenTimer.current);
  }, []);

  const dismissGameEnd = () => {
    if (endTimer.current) {
      clearTimeout(endTimer.current);
      endTimer.current = null;
    }
    setGameEnd(null);
  };

  const addDie = (face) => {
    setTurn((prev) => {
      if (prev.dice.length >= 5) return prev;
      return { ...prev, dice: [...prev.dice, { id: genId(), value: face }] };
    });
  };

  // "Add dice" in the generator: same result as tapping each die in the selectors, except the hand is
  // replaced rather than appended to (a fresh roll is the whole hand, and the hand caps at 5).
  const addRolledDice = (values) => {
    setTurn((prev) => ({ ...prev, dice: values.slice(0, 5).map((v) => ({ id: genId(), value: v })) }));
  };

  const removeDie = (id) => {
    setTurn((prev) => ({ ...prev, dice: prev.dice.filter((d) => d.id !== id) }));
  };

  const openEdit = (pi, cat) => {
    setEditCell({ pi, key: cat.key, label: cat.label, dice: [] });
  };
  const editValues = editCell ? editCell.dice.map((d) => d.value) : [];
  const editValue = editCell && editValues.length ? suggestFor(editCell.key, editValues) : null;
  const saveEdit = (value) => {
    if (!editCell) return;
    const { pi, key } = editCell;
    const pid = players[pi]?.id;
    setPlayers((prev) => prev.map((q, j) => {
      if (j !== pi) return q;
      const scores = { ...q.scores };
      if (value == null) delete scores[key];
      else scores[key] = value;
      return { ...q, scores };
    }));
    // an edited score is no longer the one the undo would restore
    if (lastScore && lastScore.id === pid && lastScore.key === key) {
      setLastScore(null);
      setUndoVisible(false);
    }
    setEditCell(null);
  };

  const commitScore = () => {
    if (!pendingScore) return;
    const { key, value, label } = pendingScore;
    const p = players[activeIndex];
    const name = p ? p.name || `Player ${activeIndex + 1}` : `Player ${activeIndex + 1}`;
    const diceCopy = [...turn.dice];
    const nextPlayers = players.map((q, j) => (j === activeIndex ? { ...q, scores: { ...q.scores, [key]: value } } : q));
    setPlayers(nextPlayers);
    setPendingScore(null);
    setTurnNo((n) => n + 1); // new turn: resets the dice drawer even when the same (solo) player goes again
    setTurn(freshTurn());
    const gameOver = nextPlayers.every((q) => SCORING_KEYS.every((k) => q.scores[k] != null));
    if (gameOver) {
      let wi = 0;
      nextPlayers.forEach((q, j) => {
        if (totalFor(q.scores) > totalFor(nextPlayers[wi].scores)) wi = j;
      });
      const w = nextPlayers[wi];
      if (endTimer.current) clearTimeout(endTimer.current);
      setGameEnd({ stage: 'announce', name: w.name || `Player ${wi + 1}`, total: totalFor(w.scores) });
      endTimer.current = setTimeout(() => {
        setGameEnd((g) => (g ? { ...g, stage: 'gap' } : g));
        endTimer.current = setTimeout(() => {
          setGameEnd((g) => (g ? { ...g, stage: 'winner' } : g));
          endTimer.current = null;
        }, 500);
      }, 2000);
      return;
    }
    // End of a round (or the final round): everyone should have filled the same number of rows.
    if (activeIndex === players.length - 1 && players.length > 1) {
      const counts = nextPlayers.map((q, j) => ({
        name: q.name || `Player ${j + 1}`,
        count: SCORING_KEYS.filter((k) => q.scores[k] != null).length,
      }));
      if (counts.some((c) => c.count !== counts[0].count)) {
        if (unevenTimer.current) clearTimeout(unevenTimer.current);
        // after the score toast, so the two don't stack
        unevenTimer.current = setTimeout(() => {
          setUnevenWarn(counts);
          unevenTimer.current = null;
        }, 2500);
      }
    }
    setActiveIndex((i) => (i + 1) % players.length);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setScoreToast({ name, label, value });
    toastTimer.current = setTimeout(() => {
      setScoreToast(null);
      toastTimer.current = null;
    }, 2400);
    setLastScore({ id: p?.id, key, name, dice: diceCopy, at: Date.now() });
    setUndoVisible(true);
    undoTimer.current = setTimeout(() => {
      setUndoVisible(false);
      undoTimer.current = null;
    }, 5000);
  };

  const clearScoreTimers = () => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    if (undoTimer.current) {
      clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
    setScoreToast(null);
    setUndoVisible(false);
  };

  const revertScore = (idx, record) => {
    setPlayers((prev) => prev.map((q, j) => {
      if (j !== idx) return q;
      const scores = { ...q.scores };
      delete scores[record.key];
      return { ...q, scores };
    }));
    setTurn({ dice: [...record.dice] });
    setActiveIndex(idx);
  };

  const undoLastScore = () => {
    if (!lastScore) return;
    const idx = players.findIndex((q) => q.id === lastScore.id);
    clearScoreTimers();
    setLastScore(null);
    setPendingUndo(null);
    if (idx === -1) return;
    revertScore(idx, lastScore);
  };

  // Tapping the last scorer's tab offers a late undo; any other tab just switches.
  const tapTab = (i) => {
    const tapped = players[i];
    if (tapped && lastScore && lastScore.id === tapped.id && i !== activeIndex) {
      setPendingUndo(i);
      return;
    }
    setActiveIndex(i);
  };

  const confirmTabUndo = () => {
    if (pendingUndo == null || !lastScore) {
      setPendingUndo(null);
      return;
    }
    const idx = players.findIndex((q) => q.id === lastScore.id);
    setPendingUndo(null);
    clearScoreTimers();
    setLastScore(null);
    if (idx === -1) return;
    revertScore(idx, lastScore);
  };

  const declineTabUndo = () => {
    if (pendingUndo == null) return;
    const idx = pendingUndo;
    setPendingUndo(null);
    clearScoreTimers();
    setLastScore(null);
    if (idx >= 0 && idx < players.length) setActiveIndex(idx);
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
    if (lastScore && lastScore.id === removedId) {
      setLastScore(null);
      setUndoVisible(false);
    }
    setPendingUndo(null);
    setPlayers((prev) => prev.filter((_, i) => i !== index));
    setActiveIndex((ai) => {
      if (ai === index) return Math.max(0, Math.min(ai, players.length - 2));
      if (ai > index) return ai - 1;
      return ai;
    });
  };

  const rename = (index, name) => {
    const clean = String(name).slice(0, 20);
    setPlayers((prev) => prev.map((p, i) => (i === index ? { ...p, name: clean } : p)));
  };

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
    setPlayers((prev) => prev.map((p) => ({ ...p, scores: {} })));
    setPendingScore(null);
    setTurn(freshTurn());
    setLastScore(null);
    setUndoVisible(false);
    setPendingUndo(null);
    dismissGameEnd();
  };

  const renderPlayerTabs = (id, refs) => (
    <div className={`yz-tabs yz-tabs-${id}`} role="tablist" aria-label="Players">
      <button className="yz-arrow" onClick={goLeft} aria-label="Previous player">
        ‹
      </button>
      <div className="yz-tab-strip">
        {players.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            aria-selected={i === activeIndex}
            className={`yz-tab ${i === activeIndex ? 'active' : ''}`}
            onClick={() => tapTab(i)}
          >
            <span className="yz-tab-name">{p.name || `Player ${i + 1}`}</span>
            <span className="yz-tab-total">{totalFor(p.scores).toLocaleString()}</span>
          </button>
        ))}
      </div>
      <button className="yz-arrow" onClick={goRight} aria-label="Next player">
        ›
      </button>
    </div>
  );

  const activePlayer = players[activeIndex];

  const orderIdx = players.map((_, i) => (activeIndex + i) % players.length);

  // Shortest unique uppercase prefix per player for the tight scorecard headers
  const shortNames = (() => {
    const used = new Set();
    return players.map((p) => {
      const name = (p.name || '').trim() || '?';
      let len = 1;
      while (len < name.length && used.has(name.slice(0, len).toUpperCase())) len += 1;
      const short = name.slice(0, len).toUpperCase();
      used.add(short);
      return short;
    });
  })();
  const handValues = turn.dice.map((d) => d.value);
  const diceSet = turn.dice.length > 0;
  const activeScores = activePlayer ? activePlayer.scores : {};
  // Zeros are only offered when the dice score nothing anywhere (forced zero);
  // otherwise only genuinely scoring categories are suggested.
  const hasPositive = diceSet
    && CATS.some((c) => !c.calc && activeScores[c.key] == null && (suggestFor(c.key, handValues) ?? 0) > 0);
  const suggestionFor = (key) => {
    if (!diceSet) return null;
    const v = suggestFor(key, handValues);
    if (v == null) return null;
    if (v > 0) return v;
    return hasPositive ? null : 0;
  };

  return (
    <div className={`yz-page ${isFullscreen ? 'yz-fullscreen' : ''}`}>
      <button className="yz-exit-fullscreen" onClick={exitFullscreen} aria-label="Exit fullscreen">
        <span className="material-symbols-outlined" aria-hidden="true">fullscreen_exit</span>
      </button>
      <DiceDrawer
        diceCount={5}
        maxRolls={3}
        resetKey={`${activeIndex}-${turnNo}`}
        holdLabel="Tap a die to hold it between rolls"
        onAddDice={addRolledDice}
        getAnchorTop={() => {
          // In the white gap just below the dice selectors (the empty "your dice" row).
          const hand = document.querySelector('.yz-sheet .yz-hand');
          return hand ? hand.getBoundingClientRect().top + 2 : null;
        }}
      />
      <h1 className="yz-title">🎯 Yahtzee</h1>

      <div className="yz-rules">
        <button
          className="yz-rules-toggle"
          aria-expanded={rulesOpen}
          onClick={() => setRulesOpen((o) => !o)}
        >
          <span>Rules</span>
          <span className={`yz-rules-caret ${rulesOpen ? 'open' : ''}`} aria-hidden="true">
            ▾
          </span>
        </button>
        {rulesOpen && (
          <div className="yz-rules-body">
            <ul>
              <li>Goal: the highest TOTAL SCORE after every player has filled all 13 categories. Each turn you must fill one empty box — with a score, or with a zero.</li>
              <li>Rolls are tracked manually. Enter whatever is on the table with the + dice above (up to 5 dice); tap a die in your row to remove it again.</li>
              <li>Tap a glowing score on the scorecard to bank that category for this turn — scores are offered for whatever dice you&apos;ve entered. Then play passes to the next tab.</li>
              <li><strong>Zeros:</strong> a 0 only appears when your dice score nothing in any open box — you can&apos;t sacrifice a box while real scores are available. A banked score can be undone within 5 seconds.</li>
              <li><strong>Upper (Ones–Sixes):</strong> sum of matching dice. Upper sum of 63+ earns a <strong>35-point Bonus</strong>.</li>
              <li><strong>Three / Four of a kind:</strong> total of all dice when the condition holds, else 0.</li>
              <li><strong>Full House:</strong> 25 points (a Yahtzee also counts).</li>
              <li><strong>Small straight:</strong> 30 (run of 4). <strong>Large straight:</strong> 40 (run of 5).</li>
              <li><strong>Chance:</strong> total of all dice — always scores.</li>
              <li><strong>YAHTZEE</strong> (five of a kind): 50 points.</li>
            </ul>
          </div>
        )}
      </div>

      {renderPlayerTabs('top', tabRefsTop)}

      {activePlayer && (
        <div className="yz-sheet">
          <div className="yz-sheet-top">
            <span className="yz-name-badge">{activePlayer.name || `Player ${activeIndex + 1}`}</span>
            <div className="yz-top-mid">
              <button
                className={`yz-text-btn yz-edit-btn ${editMode ? 'on' : ''}`}
                onClick={() => setEditMode((m) => !m)}
                aria-label={editMode ? 'Stop editing scores' : 'Edit scores'}
                aria-pressed={editMode}
              >
                ✏️
              </button>
              <button
                className="yz-text-btn"
                onClick={() => setFontOpen((o) => !o)}
                aria-label="Text size"
                aria-expanded={fontOpen}
              >
                Aa
              </button>
              {fontOpen && (
                <div className="yz-font-pop" role="dialog" aria-label="Text size">
                  <button onClick={() => changeFont(-FONT_STEP)} disabled={fontScale <= FONT_MIN} aria-label="Smaller text">A−</button>
                  <span>{Math.round(fontScale * 100)}%</span>
                  <button onClick={() => changeFont(FONT_STEP)} disabled={fontScale >= FONT_MAX} aria-label="Bigger text">A+</button>
                </div>
              )}
              <button
                className="yz-fullscreen-btn"
                onClick={enterFullscreen}
                aria-label="Fullscreen scoreboard"
              >
                <span className="yz-fullscreen-icon" aria-hidden="true">⛶</span>
                <span className="yz-fullscreen-label">Full screen</span>
              </button>
            </div>
            <span className="yz-total-badge" title="Total score">
              <span className="yz-total-eyebrow">TOTAL</span>
              <span>{totalFor(activePlayer.scores).toLocaleString()}</span>
            </span>
          </div>

          <div className="yz-palette" aria-label="Add a die">
            {[1, 2, 3, 4, 5, 6].map((f) => (
              <button
                key={f}
                className="yz-add-die"
                onClick={() => addDie(f)}
                disabled={turn.dice.length >= 5}
                aria-label={`Add a ${f}`}
              >
                <span className="yz-add-die-plus" aria-hidden="true">+{f}</span>
                <span aria-hidden="true">{DICE_FACES[f]}</span>
              </button>
            ))}
          </div>

          <div className="yz-hand" aria-label="Your dice">
            {turn.dice.map((d) => (
              <button
                key={d.id}
                className="yz-hand-die"
                onClick={() => removeDie(d.id)}
                aria-label={`Remove ${d.value}`}
              >
                {DICE_FACES[d.value]}
              </button>
            ))}
          </div>
        </div>
      )}

      {editMode && (
        <div className="yz-edit-banner">
          <span>✏️ Edit mode: tap any score to change or remove it</span>
          <button onClick={() => setEditMode(false)}>Done</button>
        </div>
      )}

      <div className={`yz-card-wrap ${editMode ? 'editing' : ''}`}>
        <table className="yz-card" style={{ '--yz-font-scale': fontScale }}>
          <thead>
            <tr>
              <th aria-label="Category" />
              {orderIdx.map((pi) => {
                const p = players[pi];
                return (
                  <th key={p.id} className={pi === activeIndex ? 'active-col' : ''} title={p.name || `Player ${pi + 1}`}>
                    {shortNames[pi]}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {CATS.map((cat) => (
              <tr key={cat.key} className={cat.calc ? 'calc-row' : ''}>
                <td className="yz-cat">
                  {cat.label}
                  {cat.sub ? <span className="yz-cat-sub">{cat.sub}</span> : null}
                </td>
                {orderIdx.map((pi) => {
                  const p = players[pi];
                  if (cat.calc) {
                    const v = cat.key === 'sum'
                      ? upperSum(p.scores)
                      : cat.key === 'bonus'
                        ? bonusFor(p.scores)
                        : totalFor(p.scores);
                    return (
                      <td key={p.id} className={`yz-cell calc ${pi === activeIndex ? 'active-col' : ''}`}>
                        {v.toLocaleString()}
                      </td>
                    );
                  }
                  const filled = p.scores[cat.key];
                  if (editMode) {
                    return (
                      <td key={p.id} className={`yz-cell ${filled != null ? 'filled' : ''} edit ${pi === activeIndex ? 'active-col' : ''}`}>
                        <button
                          className="yz-edit-cell"
                          aria-label={`Edit ${cat.label} for ${p.name || `Player ${pi + 1}`}`}
                          onClick={() => openEdit(pi, cat)}
                        >
                          {filled != null ? Number(filled).toLocaleString() : ''}
                        </button>
                      </td>
                    );
                  }
                  if (filled != null) {
                    return (
                      <td key={p.id} className={`yz-cell filled ${pi === activeIndex ? 'active-col' : ''}`}>
                        {Number(filled).toLocaleString()}
                      </td>
                    );
                  }
                  const isActive = pi === activeIndex;
                  const suggestion = isActive ? suggestionFor(cat.key) : null;
                  return (
                    <td key={p.id} className={`yz-cell ${isActive ? 'active-col' : ''}`}>
                      {suggestion != null ? (
                        <button
                          className="yz-suggest"
                          onClick={() => setPendingScore({ key: cat.key, label: cat.label, value: suggestion })}
                        >
                          {suggestion.toLocaleString()}
                        </button>
                      ) : isActive ? (
                        // Any open row can be scratched for 0; nothing is drawn, the cell is just tappable.
                        <button
                          className="yz-zero-pick"
                          aria-label={`Take 0 for ${cat.label}`}
                          onClick={() => setPendingScore({ key: cat.key, label: cat.label, value: 0 })}
                        />
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {renderPlayerTabs('bottom', tabRefsBottom)}

      <div className="yz-setup">
        <h2>Players</h2>
        {players.map((p, i) => (
          <label
            key={p.id}
            className="yz-row"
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
            <span className="yz-drag-handle" aria-hidden="true">⠿</span>
            <span>Player {i + 1}</span>
            <input
              type="text"
              value={p.name}
              maxLength={20}
              placeholder={`Player ${i + 1}`}
              onChange={(e) => rename(i, e.target.value)}
            />
            <button
              className="yz-row-delete"
              onClick={() => (players.length === 2 ? setPendingSolo(i) : removePlayer(i))}
              disabled={players.length <= MIN_PLAYERS}
              aria-label={`Remove ${p.name || `Player ${i + 1}`}`}
            >
              ✕
            </button>
          </label>
        ))}
        <button
          className="yz-add-player"
          onClick={addPlayer}
          disabled={players.length >= MAX_PLAYERS}
        >
          + Add player
        </button>
        <button className="yz-reset" onClick={() => setPendingReset(true)}>
          ↻ Reset all scores
        </button>
      </div>

      {pendingReset && (
        <div className="yz-confirm-backdrop" onClick={() => setPendingReset(false)}>
          <div className="yz-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>Reset all scores? Everyone goes back to zero and Player 1 starts.</p>
            <div className="yz-confirm-actions">
              <button className="yz-confirm-yes" onClick={() => { resetAll(); setPendingReset(false); }}>
                Yes, reset
              </button>
              <button className="yz-confirm-no" onClick={() => setPendingReset(false)}>
                Keep scores
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingSolo != null && players[pendingSolo] && (
        <div className="yz-confirm-backdrop" onClick={() => setPendingSolo(null)}>
          <div className="yz-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>
              Play this alone? This removes <strong>{players[pendingSolo].name || `Player ${pendingSolo + 1}`}</strong>.
            </p>
            <div className="yz-confirm-actions">
              <button className="yz-confirm-yes" onClick={() => { removePlayer(pendingSolo); setPendingSolo(null); }}>
                Yes, play alone
              </button>
              <button className="yz-confirm-no" onClick={() => setPendingSolo(null)}>
                Keep both
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingScore && activePlayer && (
        <div className="yz-confirm-backdrop" onClick={() => setPendingScore(null)}>
          <div className="yz-confirm yz-score-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="yz-confirm-who">{activePlayer.name || `Player ${activeIndex + 1}`}</div>
            <div className="yz-confirm-cat">{pendingScore.label}</div>
            <div className={`yz-confirm-value ${pendingScore.value === 0 ? 'zero' : ''}`}>
              {pendingScore.value.toLocaleString()}
            </div>
            {pendingScore.value === 0 && <p className="yz-confirm-note">Are you sure you want 0 here?</p>}
            <div className="yz-confirm-actions">
              <button className="yz-confirm-yes" onClick={commitScore}>
                Yes, score {pendingScore.label}
              </button>
              <button className="yz-confirm-no" onClick={() => setPendingScore(null)}>
                Not yet
              </button>
            </div>
          </div>
        </div>
      )}

      {editCell && players[editCell.pi] && (
        <div className="yz-confirm-backdrop" onClick={() => setEditCell(null)}>
          <div className="yz-confirm yz-score-confirm" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="yz-confirm-who">✏️ {players[editCell.pi].name || `Player ${editCell.pi + 1}`}</div>
            <div className="yz-confirm-cat">{editCell.label}</div>
            <div className="yz-edit-now">
              Now: <strong>{players[editCell.pi].scores[editCell.key] != null ? players[editCell.pi].scores[editCell.key] : '—'}</strong>
            </div>
            <div className="yz-palette yz-edit-palette" aria-label="Pick the dice">
              {[1, 2, 3, 4, 5, 6].map((f) => (
                <button
                  key={f}
                  className="yz-add-die"
                  disabled={editCell.dice.length >= 5}
                  aria-label={`Add a ${f}`}
                  onClick={() => setEditCell((c) => (c && c.dice.length < 5
                    ? { ...c, dice: [...c.dice, { id: genId(), value: f }] } : c))}
                >
                  <span className="yz-add-die-plus" aria-hidden="true">+{f}</span>
                  <span aria-hidden="true">{DICE_FACES[f]}</span>
                </button>
              ))}
            </div>
            <div className="yz-hand yz-edit-hand" aria-label="Picked dice">
              {editCell.dice.length === 0 && <span className="yz-edit-hint">Pick the dice you had</span>}
              {editCell.dice.map((d) => (
                <button
                  key={d.id}
                  className="yz-hand-die"
                  aria-label={`Remove ${d.value}`}
                  onClick={() => setEditCell((c) => (c ? { ...c, dice: c.dice.filter((x) => x.id !== d.id) } : c))}
                >
                  {DICE_FACES[d.value]}
                </button>
              ))}
            </div>
            <div className={`yz-confirm-value ${editValue === 0 ? 'zero' : ''}`}>
              {editValue != null ? editValue.toLocaleString() : '—'}
            </div>
            <div className="yz-confirm-actions">
              <button className="yz-confirm-yes" disabled={editValue == null} onClick={() => saveEdit(editValue)}>
                Save {editValue != null ? editValue : ''}
              </button>
              <button className="yz-confirm-no" onClick={() => setEditCell(null)}>
                Cancel
              </button>
            </div>
            {players[editCell.pi].scores[editCell.key] != null && (
              <button className="yz-edit-remove" onClick={() => saveEdit(null)}>
                Remove this score
              </button>
            )}
          </div>
        </div>
      )}

      {unevenWarn && (
        <div className="yz-confirm-backdrop" onClick={() => setUnevenWarn(null)}>
          <div className="yz-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="yz-confirm-cat">⚠️ Uneven scores</div>
            <p>Everyone should have filled the same number of rows by the end of a round:</p>
            <ul className="yz-uneven-list">
              {unevenWarn.map((c, i) => (
                <li key={i}><span>{c.name}</span><strong>{c.count} / {SCORING_KEYS.length}</strong></li>
              ))}
            </ul>
            <p className="yz-confirm-note">Use ✏️ edit mode to fix a missing or extra score.</p>
            <div className="yz-confirm-actions">
              <button className="yz-confirm-yes" onClick={() => { setUnevenWarn(null); setEditMode(true); }}>
                Fix it
              </button>
              <button className="yz-confirm-no" onClick={() => setUnevenWarn(null)}>
                It's fine
              </button>
            </div>
          </div>
        </div>
      )}

      {scoreToast && (
        <div className="yz-result-backdrop">
          <div className="yz-result" role="status">
            <div className="yz-result-name">{scoreToast.name}</div>
            {scoreToast.value === 0 ? (
              <div className="yz-result-msg">
                got <span className="yz-zero">ZERO</span> for {scoreToast.label} 😭
              </div>
            ) : (
              <div className="yz-result-msg">has scored {scoreToast.label}!</div>
            )}
          </div>
        </div>
      )}

      {gameEnd && gameEnd.stage !== 'gap' && (
        <div className="yz-winner-backdrop" onClick={gameEnd.stage === 'winner' ? dismissGameEnd : undefined}>
          {gameEnd.stage === 'announce' ? (
            <div className="yz-announce" role="status">
              And the winner is…
            </div>
          ) : (
            <div className="yz-winner" role="alertdialog" aria-modal="true">
              <div className="yz-winner-trophy" aria-hidden="true">🏆</div>
              <div className="yz-winner-text">
                {gameEnd.name} with {gameEnd.total.toLocaleString()} points!
              </div>
            </div>
          )}
        </div>
      )}
      {gameEnd && gameEnd.stage === 'winner' && (
        <div className="yz-confetti" aria-hidden="true">
          {CONFETTI.map((c, i) => (
            <span
              key={i}
              className={`yz-confetti-piece ${c.round ? 'round' : ''}`}
              style={{
                left: `${c.left}%`,
                width: c.size,
                height: c.round ? c.size : c.size * 0.6,
                background: c.color,
                animationDuration: `${c.dur}s`,
                animationDelay: `${c.delay}s`,
              }}
            />
          ))}
        </div>
      )}

      {undoVisible && lastScore && (
        <button className="yz-undo" onClick={undoLastScore}>
          <span className="yz-undo-text">Undo {lastScore.name}&apos;s score!</span>
          <span className="yz-undo-bar" key={lastScore.at} aria-hidden="true" />
        </button>
      )}

      {pendingUndo != null && lastScore && (
        <div className="yz-confirm-backdrop" onClick={() => setPendingUndo(null)}>
          <div className="yz-confirm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>
              Undo {lastScore.name}&apos;s score? The dice return so it can still be edited.
            </p>
            <div className="yz-confirm-actions">
              <button className="yz-confirm-yes" onClick={confirmTabUndo}>
                Yes, undo it
              </button>
              <button className="yz-confirm-no" onClick={declineTabUndo}>
                No, next round
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Yahtzee;
