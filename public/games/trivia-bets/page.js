// Things a browser page needs that a phone app gets for free. Shared by play.html and artifact.html.

// The on-screen keyboard covers the page instead of shrinking it, so the game is told how much room to leave.
window.keyboard = (() => {
  let hear = null, open = false, full = innerHeight, tapped = 0;
  const touch = matchMedia('(pointer: coarse)').matches;
  const isField = e => /^(TEXTAREA|INPUT)$/.test(e.target?.tagName || '');
  // Inside a frame neither number changes, so go by the size of a usual keyboard, less what is below the frame.
  const usual = () => {
    const apple = /iPhone/.test(navigator.userAgent), notch = screen.height > 740;
    const covers = apple ? (notch ? 380 : 304) - (screen.height - innerHeight - (notch ? 112 : 70)) : innerHeight * .42;
    return Math.min(innerHeight * .46, Math.max(innerHeight * .25, covers));
  };
  const measure = () => {
    if (!open) { full = innerHeight; return hear?.(0); }
    const shrunk = full - innerHeight;              // the browser made room by itself
    const seen = visualViewport ? innerHeight - visualViewport.height : 0;
    hear?.(shrunk > 120 ? 0 : Math.round(seen > 120 ? seen : usual()));
  };
  if (touch) {
    for (const t of ['pointerdown', 'touchstart']) addEventListener(t, () => { tapped = Date.now(); }, true);
    // Losing focus without a tap on the page is the keyboard's own Done button: -1 tells the game to stop typing.
    addEventListener('focusout', e => { if (isField(e) && Date.now() - tapped > 700 && document.hasFocus()) setTimeout(() => hear?.(-1)); });
    addEventListener('focusin', e => { if (isField(e)) { open = true; setTimeout(measure, 250); } });
    addEventListener('focusout', e => { if (isField(e)) { open = false; setTimeout(() => open || measure(), 80); } });
    // Safari says nothing when the field itself disappears.
    setInterval(() => { if (open && !isField({ target: document.activeElement })) { open = false; measure(); } }, 300);
    visualViewport?.addEventListener('resize', () => { if (open) measure(); });
  }
  return { listen(f) { hear = f; } };
})();

// The game asks for a keyboard without capitals. Names and answers start with one.
{
  const create = document.createElement.bind(document);
  document.createElement = (tag, ...more) => {
    const el = create(tag, ...more);
    if (/^textarea$/i.test(tag)) {
      const set = el.setAttribute.bind(el);
      el.setAttribute = (k, v) => set(k, k === 'autocapitalize' ? 'sentences' : v);
    }
    return el;
  };
}

// Sounds arrive as samples from the game. Browsers only allow sound after the first tap.
window.sound = (() => {
  const clips = {};
  let ctx = null;
  const wake = () => {
    try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); } catch {}
    try { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); } catch {}
  };
  for (const t of ['pointerup', 'touchend', 'keydown']) addEventListener(t, wake, true);
  return {
    make: (name, n) => (clips[name] = new Float32Array(n)),
    play(name, volume) {
      const pcm = clips[name];
      if (!pcm || ctx?.state !== 'running') return;
      const buffer = ctx.createBuffer(1, pcm.length, 22050);
      buffer.copyToChannel(pcm, 0);
      const from = ctx.createBufferSource(), gain = ctx.createGain();
      gain.gain.value = volume; from.buffer = buffer;
      from.connect(gain).connect(ctx.destination); from.start();
    },
  };
})();

// The first load is several megabytes: show it arriving.
{
  const fetched = window.fetch.bind(window);
  let got = 0;
  window.fetch = async (...args) => {
    const res = await fetched(...args);
    if (!res.ok || !res.body || !/\.wasm$/.test(new URL(res.url || args[0], location.href).pathname)) return res;
    const counted = res.body.pipeThrough(new TransformStream({
      transform(part, out) {
        got += part.length; out.enqueue(part);
        const el = document.getElementById('loading');
        if (el) el.textContent = `Loading… ${(got / 1e6).toFixed(1)} MB`;
      },
    }));
    return new Response(counted, { headers: { 'Content-Type': 'application/wasm' } });
  };
}
