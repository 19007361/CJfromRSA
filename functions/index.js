// Contact form backend.
// Hosting rewrites POST /api/contact to this function (same origin, no CORS).
// Each message is saved in Firestore (`messages`) and emailed to CJ.
// Email goes out through Gmail SMTP with an app password, kept as secrets:
//   firebase functions:secrets:set MAIL_USER   (the Gmail address; also the recipient)
//   firebase functions:secrets:set MAIL_PASS   (a Gmail app password)
//   firebase functions:secrets:set TURNSTILE_SECRET  (Cloudflare Turnstile secret key)
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import nodemailer from 'nodemailer';

initializeApp();
const db = getFirestore();

const MAIL_USER = defineSecret('MAIL_USER');
const MAIL_PASS = defineSecret('MAIL_PASS');
const TURNSTILE_SECRET = defineSecret('TURNSTILE_SECRET');

const LIMITS = { name: 100, email: 200, message: 5000 };
const PER_HOUR = 5; // messages per IP per hour
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

// Cloudflare Turnstile: check the token the widget put in the form.
async function humanCheckPassed(token, ip) {
  if (typeof token !== 'string' || !token) return false;
  const form = new URLSearchParams({ secret: TURNSTILE_SECRET.value(), response: token });
  if (ip) form.set('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const data = await r.json();
    if (!data.success) logger.warn('Turnstile failed', { codes: data['error-codes'] });
    return data.success === true;
  } catch (err) {
    logger.error('Turnstile request failed', { err: err.message });
    return false;
  }
}

async function underRateLimit(ip) {
  const key = createHash('sha256').update(ip || 'unknown').digest('hex').slice(0, 32);
  const ref = db.collection('rateLimits').doc(key);
  const hour = Math.floor(Date.now() / 3_600_000);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : null;
    const count = d && d.hour === hour ? d.count : 0;
    if (count >= PER_HOUR) return false;
    tx.set(ref, { hour, count: count + 1 });
    return true;
  });
}

export const contact = onRequest(
  { region: 'us-central1', secrets: [MAIL_USER, MAIL_PASS, TURNSTILE_SECRET], maxInstances: 2, memory: '256MiB' },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.set('Allow', 'POST').status(405).json({ error: 'Method not allowed' });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};

    // Honeypot: bots fill the hidden field. Pretend it worked.
    if (body._gotcha) {
      res.json({ ok: true });
      return;
    }

    const name = clean(body.name, LIMITS.name);
    const email = clean(body.email, LIMITS.email);
    const message = clean(body.message, LIMITS.message);
    if (!name || !message || !EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please fill in your name, a valid email and a message.' });
      return;
    }

    if (!(await humanCheckPassed(body['cf-turnstile-response'], req.ip))) {
      res.status(403).json({ error: 'The spam check failed. Please try again.' });
      return;
    }

    if (!(await underRateLimit(req.ip))) {
      res.status(429).json({ error: 'Too many messages. Please try again later.' });
      return;
    }

    const doc = await db.collection('messages').add({
      name,
      email,
      message,
      createdAt: FieldValue.serverTimestamp(),
      emailed: false,
    });

    try {
      if (process.env.FUNCTIONS_EMULATOR === 'true') {
        logger.info('Emulator: email skipped', { id: doc.id, name, email });
      } else {
        const transport = nodemailer.createTransport({
          service: 'gmail',
          auth: { user: MAIL_USER.value(), pass: MAIL_PASS.value() },
        });
        await transport.sendMail({
          from: `"cjfromrsa.web.app" <${MAIL_USER.value()}>`,
          to: MAIL_USER.value(),
          replyTo: { name, address: email },
          subject: `Website message from ${name}`,
          text: `${message}\n\n— ${name} <${email}>`,
        });
      }
      await doc.update({ emailed: true });
    } catch (err) {
      // The message is safe in Firestore even if the email fails.
      logger.error('Email failed', { id: doc.id, err: err.message });
    }

    res.json({ ok: true });
  },
);
