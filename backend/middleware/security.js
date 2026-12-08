import cors from 'cors';
import { appConfig } from '../config/app.config.js';

// Basic hardening headers (no CSP: the QR scanner and PDF/Excel exports use
// blob:/data: URLs and inline styles).
export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  }
  next();
}

// The frontend is served by this same server, so production needs no CORS
// at all. Development (Vite on :5173) and explicitly listed origins are allowed.
export function corsPolicy() {
  if (appConfig.corsOrigins.length) {
    return cors({ origin: appConfig.corsOrigins, credentials: false });
  }
  if (appConfig.env !== 'production') return cors();
  return (req, res, next) => next();
}

// Tiny in-memory rate limiter (temporary data: resets on restart).
export function rateLimit({ windowMs, max, message = 'Too many requests. Please slow down.' }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.reset < now) hits.delete(key);
  }, windowMs).unref?.();
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.reset < now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.reset - now) / 1000));
      return res.status(429).json({ error: message });
    }
    next();
  };
}
