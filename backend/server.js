import express from 'express';
import cors from 'cors';
import { appConfig } from './config/app.config.js';
import { runMigrations } from './database/db.js';
import { seedDefaultAccounts, seedMembers } from './database/seed.js';

import authRoutes from './routes/auth.js';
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
import auditRoutes from './routes/audit.js';
import settingsRoutes from './routes/settings.js';
import contributionsRoutes from './routes/contributions.js';
import contributionPurposesRoutes from './routes/contribution-purposes.js';
import treasurerDashboardRoutes from './routes/treasurer-dashboard.js';
import { scheduler } from './services/scheduler.js';

runMigrations();
seedDefaultAccounts();
seedMembers();

const app = express();
app.use(cors({ exposedHeaders: ['Content-Disposition'] }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: appConfig.name });
});

app.use('/api/auth', authRoutes);
app.use('/api/password', passwordRoutes);
app.use('/api/sessions', sessionsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/members', membersRoutes);
app.use('/api/qrcodes', qrcodesRoutes);
app.use('/api/qr-delivery', qrDeliveryRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/archive', archiveRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/contributions', contributionsRoutes);
app.use('/api/contribution-purposes', contributionPurposesRoutes);
app.use('/api/treasurer-dashboard', treasurerDashboardRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

const PORT = process.env.PORT || appConfig.port;

app.listen(PORT, () => {
  console.log(`${appConfig.name} backend running on http://localhost:${PORT}`);
  scheduler.start();
});