// The live room for online.html: everyone's latest "presence", passed on by web/online.mjs,
// or by the Cloudflare relay (web/cloud) when the page sets window.RELAY. The relay has a shared space for pages with no code.
window.claude = { use: async () => {
  const me = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const base = window.RELAY || '';
  let code = decodeURIComponent(location.hash.slice(1)).trim().toUpperCase() || (base ? 'ALL' : '');
  const at = path => `${base}${path}?me=${me}&code=${encodeURIComponent(code)}`;
  while (!code || (await fetch(at('/check')).catch(() => ({}))).status === 403) {
    code = await new Promise(done => {
      const f = document.createElement('form');
      f.style.cssText = 'position:fixed;inset:0;z-index:9;background:#17181C;color:#F7F1E3;display:grid;place-content:center;gap:14px;font:18px Roboto,system-ui,sans-serif;text-align:center';
      f.innerHTML = '<label for="code">Room code</label><input id="code" autocomplete="off" autocapitalize="characters" style="font:700 26px Roboto,system-ui,sans-serif;width:9em;padding:12px;text-align:center;border-radius:12px;border:1px solid #A9ADB8;background:#24262C;color:inherit"><button style="font:700 18px Roboto,system-ui,sans-serif;padding:14px;border:0;border-radius:14px;background:#F7F1E3;color:#17181C">Continue</button>';
      if (code) f.append('That code is not right.');
      f.onsubmit = e => { e.preventDefault(); const v = f.querySelector('input').value.trim().toUpperCase(); if (v) { f.remove(); done(v); } };
      document.body.append(f);
    });
  }
  if (code !== 'ALL') history.replaceState(null, '', '#' + code);

  const others = new Map(), hear = []; // label -> {n, peer}
  let mine = {}, up = false, dirty = true, sending = false, v = 0;
  const tell = () => hear.forEach(f => f({}));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function push() { // one at a time, always the latest
    if (sending) return;
    sending = true;
    while (dirty) {
      dirty = false;
      try { const r = await fetch(at('/set'), { method: 'POST', body: JSON.stringify(mine) }); if (!r.ok) throw 0; }
      catch { dirty = true; await wait(1000); }
    }
    sending = false;
  }
  (async () => {
    for (;;) try {
      const r = await fetch(at('/poll') + '&v=' + v, { signal: AbortSignal.timeout?.(30000) });
      if (!r.ok) throw 0;
      const d = await r.json();
      if (d.fresh) { dirty = true; push(); } // the server had forgotten this page
      v = d.v; up = true;
      for (const k of others.keys()) if (!d.peers[k]) others.delete(k);
      for (const [k, [n, presence]] of Object.entries(d.peers)) if (others.get(k)?.n !== n) others.set(k, { n, peer: { peer: k, presence } });
      if (d.you) self = d.you;
      tell();
    } catch { up = false; v = 0; tell(); await wait(1000); }
  })();
  let self = '';
  addEventListener('pagehide', () => navigator.sendBeacon(at('/bye')));
  return {
    async presence(patch) {
      const next = { ...mine };
      for (const [k, x] of Object.entries(patch)) if (x === null) delete next[k]; else next[k] = x;
      const text = JSON.stringify(next);
      if (text === JSON.stringify(mine)) return;
      mine = JSON.parse(text); dirty = true; push();
    },
    peers: () => [...(self ? [{ peer: self, sameTab: true, isMe: true, presence: mine }] : []), ...[...others.values()].map(o => o.peer)],
    onPeers(f) { hear.push(f); setTimeout(tell); },
    connected: () => up,
  };
} };
