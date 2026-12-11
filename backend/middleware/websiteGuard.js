import { officersOnline } from '../services/portal.js';

// Website with officers signed in (OFFICERS_ONLINE=true): officers can do their
// daily work from the website and the phone app, but nothing that would change
// or replace the website SERVER itself. Those stay on the desktop app:
//   • linking / unlinking the cloud database (Settings → Cloud Sync)
//   • restoring a backup or importing a whole database
//   • deleting all members / all events at once
// Everything else (events, check-in, members, penalties, payments, reports,
// messenger…) works and syncs to the desktop app through Turso.
const DESKTOP_ONLY = [
  [/^\/sync\/config\/?$/, '*'],
  [/^\/backup\/(import|import-database|restore)/, '*'],
  [/^\/members\/?$/, 'DELETE'],
  [/^\/sessions\/?$/, 'DELETE']
];

export function websiteGuard(req, res, next) {
  if (!officersOnline()) return next();
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const blocked = DESKTOP_ONLY.some(([re, method]) => re.test(req.path) && (method === '*' || method === req.method));
  if (blocked) {
    return res.status(403).json({
      error: 'This can only be done on the officers’ desktop app.',
      code: 'DESKTOP_ONLY'
    });
  }
  next();
}
