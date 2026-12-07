import { useEffect, useRef, useState } from 'react';
import Arrow from './Arrow.jsx';

// Cloudflare Turnstile site key (public). Dev uses Cloudflare's always-pass test key.
const TURNSTILE_SITE_KEY = import.meta.env.DEV
  ? '1x00000000000000000000AA'
  : import.meta.env.VITE_TURNSTILE_SITE_KEY;
const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loadTurnstile.p) {
    loadTurnstile.p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TURNSTILE_SRC;
      s.async = true;
      s.onload = () => resolve(window.turnstile);
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return loadTurnstile.p;
}

// Renders the widget; it adds a hidden `cf-turnstile-response` field to the form.
function Turnstile({ widgetId }) {
  const box = useRef(null);
  useEffect(() => {
    let id;
    let cancelled = false;
    loadTurnstile().then((ts) => {
      if (cancelled || !box.current) return;
      id = ts.render(box.current, { sitekey: TURNSTILE_SITE_KEY, theme: 'light' });
      widgetId.current = id;
    }).catch(() => {});
    return () => {
      cancelled = true;
      if (id !== undefined) window.turnstile?.remove(id);
      widgetId.current = undefined;
    };
  }, [widgetId]);
  return <div ref={box} className="turnstile" />;
}

// Posts to /api/contact (Hosting rewrites it to the `contact` Cloud Function).
export default function Contact({ contact }) {
  const [status, setStatus] = useState('idle'); // idle | sending | sent | error
  const [error, setError] = useState('');
  const widgetId = useRef();

  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) return;
    setStatus('sending');
    setError('');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      form.reset();
      setStatus('sent');
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'Could not reach the server.' : err.message);
      setStatus('error');
      // Turnstile tokens work once: get a fresh one for the next try.
      if (widgetId.current !== undefined) window.turnstile?.reset(widgetId.current);
    }
  }

  return (
    <section className="section contact" id="contact">
      <div className="contact-intro">
        <h2 className="display display-md">{contact.headline}</h2>
        {contact.blurb && <p className="contact-blurb">{contact.blurb}</p>}
      </div>

      {status === 'sent' ? (
        <div className="contact-sent" role="status">
          <p className="display display-sm">Thanks, your message is on its way.</p>
          <p className="contact-blurb">I'll get back to you soon.</p>
          <button type="button" className="pill pill-light" onClick={() => setStatus('idle')}>
            Send another
          </button>
        </div>
      ) : (
        <form className="contact-form" onSubmit={handleSubmit}>
          <label className="field">
            <span>Name</span>
            <input name="name" type="text" autoComplete="name" maxLength="100" required />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" autoComplete="email" maxLength="200" required />
          </label>
          <label className="field field-full">
            <span>Message</span>
            <textarea name="message" rows="5" maxLength="5000" required />
          </label>
          {/* Honeypot for spam bots: real people never see or fill it */}
          <input type="text" name="_gotcha" tabIndex="-1" autoComplete="off" className="hp" aria-hidden="true" />
          <div className="field-full">
            <Turnstile widgetId={widgetId} />
          </div>
          <div className="field-full contact-actions">
            <button type="submit" className="pill pill-dark pill-lg" disabled={status === 'sending'}>
              {status === 'sending' ? 'Sending…' : contact.label} <Arrow />
            </button>
            {status === 'error' && (
              <p className="contact-error" role="alert">
                {error} Please try again, or message me on LinkedIn.
              </p>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
