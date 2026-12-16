import Event from '../models/Event.js';
import Calendar from '../models/Calendar.js';
import User from '../models/User.js';
import { hasReadAccess } from '../services/accessService.js';
import transporter from '../config/mailer.js';
import { recoveryState } from './backups.js';

let running = false;

async function deliver() {
  if (running || recoveryState.databaseLost || recoveryState.recovering) return;
  running = true;
  try {
    for (let count = 0; count < 20; count += 1) {
      const now = new Date();
      const event = await Event.findOneAndUpdate({
        notification_at: { $lte: now }, notification_sent_at: null, completed: false,
        $or: [{ notification_claimed_until: null }, { notification_claimed_until: { $lt: now } }],
      }, { $set: { notification_claimed_until: new Date(Date.now() + 60000) } }, { returnDocument: 'after' });
      if (!event) break;
      const match = { _id: event._id, notification_version: event.notification_version };
      try {
        const calendar = await Calendar.findById(event.calendar_id);
        const user = event.responsible_id && await User.findById(event.responsible_id);
        if (calendar && user?.is_confirmed && await hasReadAccess(calendar, user._id)) {
          const current = await Event.exists({ ...match, completed: false, notification_sent_at: null });
          if (!current) continue;
          const time = event.notification_at.toLocaleString('uk-UA', { timeZone: user.timezone });
          await transporter.sendMail({
            from: process.env.MAIL_FROM || 'Chronos <chronos@example.com>',
            to: { address: user.email }, subject: `Chronos: ${event.name}`,
            text: `${event.type === 'task' ? 'Дедлайн завдання' : event.type === 'reminder' ? 'Нагадування' : 'Початок зустрічі'}: ${event.name}\n${time} (${user.timezone})\n${event.description}\n\n${process.env.APP_URL || 'http://localhost:8080'}/events/${event.id}`,
          });
        }
        await Event.updateOne(match, { $set: { notification_sent_at: new Date(), notification_claimed_until: null } });
      } catch {
        await Event.updateOne(match, { $set: { notification_claimed_until: new Date(Date.now() + 30000) } });
        console.error('Scheduled email failed; retrying later');
      }
    }
  } catch { console.error('Notification worker temporarily unavailable'); }
  finally { running = false; }
}

export default function startNotifications() {
  const interval = setInterval(deliver, 5000);
  interval.unref();
  void deliver();
}
