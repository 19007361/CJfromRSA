// Connects players through a live room, in place of Nearby Connections. online.html supplies the room (window.claude).
//
// Everyone with the page open sees everyone's "presence": one small object per page, always the latest one.
// Any signed-in guest may set theirs, so the whole game runs on it:
//   host    room: {name, sid}   game: the state   acks: {peer: number of their last message}
//   player  to: {id, link}      sent: [[number, message], ...] until the host has acknowledged them
window.relay = (() => {
  const GONE = 8000; // a phone that drops for less than this never left
  let hear = null, live = null, me = null, count = 0;
  let hosting = null; // {name, sid, game}
  const guests = new Map(); // peer -> {link, last, hello, seen, open}
  let looking = false;
  const shown = new Map(); // room id -> name
  let host = null; // {id, peer, sid, link, queue, hello, pid, seen, got}

  const code = () => Math.random().toString(36).slice(2, 8);
  const say = (t, id, data = '') => hear?.(JSON.stringify({ t, id, data }));

  let due = false;
  function publish() {
    if (due) return;
    due = true;
    queueMicrotask(() => {
      due = false;
      live?.presence({
        room: hosting && { name: hosting.name, sid: hosting.sid },
        game: hosting?.game ?? null,
        acks: hosting && Object.fromEntries([...guests].map(([peer, g]) => [peer, g.last])),
        to: host && { id: host.id, link: host.link },
        sent: host?.queue.length ? [...host.queue] : null,
      }).catch(e => console.error('presence', e.code, e.message));
    });
  }

  // The share button is there while people are still joining.
  const playing = phase => globalThis.document?.documentElement.classList.toggle('playing', !!phase && phase !== 'LOBBY');

  // The player answering must not be shown the answer with the question.
  function forMe(game) {
    if (game.phase !== 'QUESTION' || game.order?.[game.turn ?? 0] !== host.pid) return game;
    const { answer, ...rest } = game;
    return rest;
  }

  function sync() {
    if (!live) return;
    const now = Date.now(), peers = live.peers();
    me = peers.find(p => p.sameTab)?.peer ?? me;
    const others = new Map(peers.filter(p => !p.sameTab).map(p => [p.peer, p.presence]));

    if (hosting && me) {
      const mine = `${me}/${hosting.sid}`;
      for (const [peer, p] of others) {
        if (p.to?.id !== mine) continue;
        let g = guests.get(peer);
        if (g?.open && g.link !== p.to.link) { g.open = false; say('close', peer); }
        if (!g || g.link !== p.to.link) guests.set(peer, g = { link: p.to.link, last: g?.last ?? 0, hello: null, open: false });
        g.seen = now;
        if (!g.open) { g.open = true; say('open', peer); if (g.hello) say('msg', peer, g.hello); }
        for (const [n, data] of p.sent ?? []) {
          if (n <= g.last) continue;
          g.last = n; g.hello ??= data;
          say('msg', peer, data);
          publish();
          if (!hosting) return;
        }
      }
      for (const [peer, g] of guests) {
        const p = others.get(peer);
        const left = p && Object.keys(p).length && p.to?.id !== mine;
        if (g.open && (left || now - g.seen > GONE)) { g.open = false; say('close', peer); }
      }
    }

    if (host) {
      const h = host, p = others.get(h.peer);
      if (p?.room?.sid === h.sid) {
        h.seen = now;
        const ack = p.acks?.[me] ?? 0;
        if (h.queue.some(([n]) => n <= ack)) { h.queue = h.queue.filter(([n]) => n > ack); publish(); }
        if (ack >= h.hello && p.game && p.game !== h.got) { h.got = p.game; playing(p.game.phase); say('msg', h.id, JSON.stringify({ type: 'state', s: forMe(p.game) })); }
      } else if ((p && Object.keys(p).length) || now - h.seen > GONE) {
        host = null; publish(); say('close', h.id);
      }
    }

    if (looking) {
      const open = new Map([...others].filter(([, p]) => p.room).map(([peer, p]) => [`${peer}/${p.room.sid}`, String(p.room.name).slice(0, 14)]));
      for (const id of [...shown.keys()]) if (!open.has(id)) { shown.delete(id); say('lost', id); }
      for (const [id, name] of open) if (looking && !shown.has(id)) { shown.set(id, name); say('found', id, name); }
    }
  }

  let warn = 0;
  function needsConnection() {
    clearTimeout(warn);
    warn = setTimeout(() => {
      if ((hosting || looking) && !live?.connected())
        say('error', '', 'Not connected to the other players. Check your internet, or ask the host for a new link.');
    }, 12000);
  }

  const ops = {
    advertise({ name }) { hosting = { name, sid: code(), game: null }; guests.clear(); needsConnection(); },
    discover() { looking = true; shown.clear(); needsConnection(); },
    stopDiscovery() { looking = false; },
    connect({ to: [id] }) {
      const [peer, sid] = id.split('/');
      if (live?.peers().find(p => p.peer === peer)?.presence.room?.sid !== sid) return say('error', id, "Couldn't join: the room has closed.");
      host = { id, peer, sid, link: code(), queue: [], hello: Infinity, pid: '', seen: Date.now(), got: null };
      say('open', id);
    },
    send({ data }) {
      const m = JSON.parse(data);
      if (host) {
        host.queue.push([++count, data]);
        if (m.type === 'hello') { host.hello = count; host.pid = m.id; }
      } else if (hosting && m.type === 'state') {
        // One copy goes to everyone. Of the copies with and without the answer, keep the one that has it.
        const old = hosting.game;
        if (!old || (m.s.seq ?? 0) > (old.seq ?? 0) || (m.s.answer && !old.answer && m.s.seq === old.seq)) hosting.game = m.s;
        playing(m.s.phase);
      }
    },
    stop() { hosting = null; host = null; looking = false; guests.clear(); shown.clear(); playing(null); },
  };

  // One line at the bottom of the page, so a player who sees no rooms can tell why.
  const status = text => { const el = globalThis.document?.getElementById('status'); if (el && el.textContent !== text) el.textContent = text; };
  let failed = null, since = Date.now();
  function report() {
    if (failed) return status(`Can't connect to other players (${failed})`);
    if (live.connected()) {
      since = Date.now();
      const all = live.peers(), guest = all.find(p => p.sameTab)?.guest;
      return status(`Connected${guest ? ' as guest' : ''} · ${all.length} ${all.length === 1 ? 'device' : 'devices'} here`);
    }
    status(Date.now() - since > 5000 ? 'Not connected to other players. Still trying…' : 'Connecting…');
  }

  status('Connecting…');
  Promise.resolve(window.claude?.use('room')).then(room => {
    if (!room) return status("Can't connect to other players (no live room for this account)");
    live = room;
    room.onPeers(sync, e => { failed = e.code; console.error('room', e.code, e.message); report(); });
    publish();
    report();
    setInterval(() => { sync(); report(); }, 1000);
  }).catch(e => status(`Can't connect to other players (${e?.code || e?.name || 'error'})`));

  return {
    listen(f) { hear = f; },
    // Queued, so an answer never arrives while the game is still busy with the question that caused it.
    send(text) { queueMicrotask(() => { const m = JSON.parse(text); ops[m.op]({ to: [], ...m }); publish(); sync(); }); },
  };
})();
