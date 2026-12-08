import { syncConfig } from '../config/db.config.js';
import { tursoSync } from '../database/sync/tursoSync.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

// On the website, holds the answer to a successful save until the change is
// stored in Turso (or the wait times out, in which case the regular sync
// retries it). A browser that got "saved" can then trust it survives a server
// crash or restart. Turned off on the desktop, whose disk is permanent.
export function durableWrites({ enabled = syncConfig.waitForPush, timeoutMs = syncConfig.waitForPushMs } = {}) {
  return (req, res, next) => {
    if (!enabled || SAFE.has(req.method) || !tursoSync.isConfigured() || !tursoSync.client) return next();
    const originalEnd = res.end;
    let held = false;
    res.end = function end(...args) {
      if (held || res.statusCode >= 400) return originalEnd.apply(this, args);
      held = true;
      let timer;
      // While Turso is unreachable don't make every save wait the full time.
      const wait = tursoSync.status?.consecutiveFailures ? Math.min(timeoutMs, 1500) : timeoutMs;
      const timeout = new Promise((resolve) => { timer = setTimeout(resolve, wait); });
      Promise.race([tursoSync.flush().catch(() => {}), timeout])
        .finally(() => {
          clearTimeout(timer);
          res.end = originalEnd;
          originalEnd.apply(res, args);
        });
      return this;
    };
    next();
  };
}
