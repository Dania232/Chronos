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

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');

await connectDatabase();
await Promise.all([User.init(), Calendar.init(), CalendarPreference.init(), RevokedToken.init()]);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.get('/api/hello', (req, res) => res.json({ message: 'Hello, world!' }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/calendars', calendarRoutes);
app.use((req, res) => res.status(404).json({ status: 'error', error_code: 404, message: 'Endpoint not found' }));
app.use(errorHandler);

const server = createServer(app);
const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => {
  console.log(`Chronos API listening on port ${port}`);
});
