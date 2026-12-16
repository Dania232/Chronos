import { createServer } from 'node:http';
import express from 'express';
import connectDatabase from './config/db.js';
import User from './models/User.js';
import Calendar from './models/Calendar.js';
import CalendarPreference from './models/CalendarPreference.js';
import RevokedToken from './models/RevokedToken.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import calendarRoutes from './routes/calendarRoutes.js';
import errorHandler from './middlewares/errorHandler.js';
import featureRoutes from './routes/featureRoutes.js';
import Event from './models/Event.js';
import Invitation from './models/Invitation.js';
import AuditLog from './models/AuditLog.js';
import { permissionModels } from './models/CalendarPermission.js';
import startNotifications from './jobs/notifications.js';
import startBackups, { recoveryState } from './jobs/backups.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');

await connectDatabase();
await Promise.all([User.init(), Calendar.init(), CalendarPreference.init(), RevokedToken.init()]);
await Promise.all([Event.init(), Invitation.init(), AuditLog.init(), ...Object.values(permissionModels).map((Model) => Model.init())]);
await startBackups();

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  if (recoveryState.databaseLost || recoveryState.recovering) return res.status(503).json({ status: 'error', error_code: 503, message: 'Database recovery required or in progress' });
  recoveryState.activeRequests += 1;
  let finished = false;
  const finish = () => { if (!finished) { finished = true; recoveryState.activeRequests -= 1; } };
  res.once('finish', finish);
  res.once('close', finish);
  next();
});
app.use(express.json({ limit: '16kb' }));
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.get('/api/hello', (req, res) => res.json({ message: 'Hello, world!' }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/calendars', calendarRoutes);
app.use('/api', featureRoutes);
app.use((req, res) => res.status(404).json({ status: 'error', error_code: 404, message: 'Endpoint not found' }));
app.use(errorHandler);

const server = createServer(app);
const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => {
  console.log(`Chronos API listening on port ${port}`);
  startNotifications();
});
