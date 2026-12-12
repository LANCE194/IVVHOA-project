import express from 'express';
import compression from 'compression';
import fs from 'fs';
import path from 'path';
import { portal, allowedRoles } from './services/portal.js';
import { websiteGuard } from './middleware/websiteGuard.js';
import { appConfig } from './config/app.config.js';
import { paths } from './config/paths.config.js';
import { securityHeaders, corsPolicy, rateLimit } from './middleware/security.js';
import { durableWrites } from './middleware/durableWrites.js';
import { tursoSync } from './database/sync/tursoSync.js';

import authRoutes from './routes/auth.js';
import setupRoutes from './routes/setup.js';
import usersRoutes from './routes/users.js';
import syncRoutes from './routes/sync.js';
import tempRoutes from './routes/temp.js';
import passwordRoutes from './routes/password.js';
import sessionsRoutes from './routes/sessions.js';
import attendanceRoutes from './routes/attendance.js';
import membersRoutes from './routes/members.js';
import qrcodesRoutes from './routes/qrcodes.js';
import qrDeliveryRoutes from './routes/qr-delivery.js';
import paymentsRoutes from './routes/payments.js';
import reportsRoutes from './routes/reports.js';
import analyticsRoutes from './routes/analytics.js';
import calendarRoutes from './routes/calendar.js';
import archiveRoutes from './routes/archive.js';
import notificationsRoutes from './routes/notifications.js';
import backupRoutes from './routes/backup.js';
import memberRoutes from './routes/member.js';
import auditRoutes from './routes/audit.js';
import settingsRoutes from './routes/settings.js';
import messengerRoutes from './routes/messenger.js';
import facesRoutes from './routes/faces.js';
import { isDemo, demoGuard, DEMO_ACCOUNTS, DEMO_PASSWORD } from './services/demo.js';
import contributionsRoutes from './routes/contributions.js';
import contributionPurposesRoutes from './routes/contribution-purposes.js';
import treasurerDashboardRoutes from './routes/treasurer-dashboard.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(securityHeaders);
  // Smaller downloads on phone data: the app's code and the API's JSON are
  // sent gzip-compressed (about a third of the size), so sign-in and every
  // page load finish sooner.
  app.use(compression());

  const api = express.Router();
  api.use(corsPolicy());
  // Flood protection for the whole API (per IP). Normal use, including an
  // open chat polling every few seconds, stays far below this.
  api.use(rateLimit({ windowMs: 60_000, max: Number(process.env.API_RATE_LIMIT || 900), message: 'Too many requests from this address. Please wait a minute.' }));
  api.use(express.json({ limit: '2mb' }));
  api.use(durableWrites());

  // Any successful write is pushed to Turso shortly afterwards.
  api.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      res.on('finish', () => {
        if (res.statusCode < 400) tursoSync.schedulePush();
      });
    }
    next();
  });

  api.get('/health', (req, res) => {
    res.json({
      status: 'ok', service: appConfig.name, mode: process.env.APP_MODE || 'web', portal: portal(), roles: allowedRoles(),
      // Visitor demo only (demo-server.mjs): the sample accounts for its login screen.
      ...(isDemo() ? { demo: true, demoAccounts: DEMO_ACCOUNTS.map((a) => ({ username: a.username, label: a.label, password: DEMO_PASSWORD })) } : {})
    });
  });
  if (isDemo()) api.use(demoGuard);
  api.use(websiteGuard);

  api.use('/setup', setupRoutes);
  api.use('/auth', authRoutes);
  api.use('/users', usersRoutes);
  api.use('/sync', syncRoutes);
  api.use('/temp', tempRoutes);
  api.use('/password', passwordRoutes);
  api.use('/sessions', sessionsRoutes);
  api.use('/attendance', attendanceRoutes);
  api.use('/members', membersRoutes);
  api.use('/qrcodes', qrcodesRoutes);
  api.use('/qr-delivery', qrDeliveryRoutes);
  api.use('/payments', paymentsRoutes);
  api.use('/reports', reportsRoutes);
  api.use('/analytics', analyticsRoutes);
  api.use('/calendar', calendarRoutes);
  api.use('/archive', archiveRoutes);
  api.use('/notifications', notificationsRoutes);
  api.use('/backup', backupRoutes);
  api.use('/me', memberRoutes);
  api.use('/audit', auditRoutes);
  api.use('/settings', settingsRoutes);
  api.use('/messenger', messengerRoutes);
  api.use('/faces', facesRoutes);
  api.use('/contributions', contributionsRoutes);
  api.use('/contribution-purposes', contributionPurposesRoutes);
  api.use('/treasurer-dashboard', treasurerDashboardRoutes);

  api.use((req, res) => res.status(404).json({ error: 'Not found.' }));
  // eslint-disable-next-line no-unused-vars
  api.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  app.use('/api', api);

  // Website + desktop: the same server delivers the built React app.
  const indexHtml = path.join(paths.frontendDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(paths.frontendDist, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));
    app.get('*', (req, res) => {
      // A missing file (e.g. an old hashed asset) must be a real 404, not the
      // HTML page — otherwise the browser reports a confusing MIME error.
      if (path.extname(req.path)) return res.status(404).type('text').send('Not found');
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (req, res) => {
      res.type('text').send(`${appConfig.name} API is running. Build the frontend (npm run build) to serve the web app from here.`);
    });
  }

  return app;
}
