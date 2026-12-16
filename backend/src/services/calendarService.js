import mongoose from 'mongoose';
import Calendar from '../models/Calendar.js';
import CalendarPreference from '../models/CalendarPreference.js';
import HttpError from '../utils/HttpError.js';

export function calendarId(value) {
  if (!mongoose.isObjectIdOrHexString(value)) throw new HttpError(400, 'Invalid calendar identifier');
  return new mongoose.Types.ObjectId(value);
}

export async function readableCalendar(id, userId) {
  const calendar = await Calendar.findById(calendarId(id));
  if (!calendar) throw new HttpError(404, 'Calendar not found');
  if (calendar.owner_id.toString() === userId) {
    calendar.$locals.canEdit = true;
    return calendar;
  }

  const query = { calendar_id: calendar._id, user_id: new mongoose.Types.ObjectId(userId) };
  const [reader, editor] = await Promise.all([
    mongoose.connection.collection('calendar_readers').findOne(query),
    mongoose.connection.collection('calendar_editors').findOne(query),
  ]);
  if (!reader && !editor) throw new HttpError(404, 'Calendar not found');
  calendar.$locals.canEdit = Boolean(editor);
  return calendar;
}

export function requireOwner(calendar, userId) {
  if (calendar.owner_id.toString() !== userId) throw new HttpError(403, 'Only the calendar owner can perform this operation');
}

export function calendarObject(calendar, preferences) {
  return {
    id: calendar.id,
    owner_id: calendar.owner_id.toString(),
    name: calendar.name,
    description: calendar.description,
    color: calendar.color,
    is_main: calendar.is_main,
    can_edit: Boolean(calendar.$locals.canEdit),
    created_at: calendar.created_at,
    preferences: {
      hidden: preferences?.hidden ?? false,
      event_color: preferences?.event_color ?? null,
    },
  };
}

export async function calendarWithPreferences(calendar, userId) {
  if (calendar.owner_id.toString() === userId) calendar.$locals.canEdit = true;
  const preferences = await CalendarPreference.findOne({ calendar_id: calendar._id, user_id: userId });
  return calendarObject(calendar, preferences);
}

export async function accessibleCalendars(userId) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const [readIds, editIds] = await Promise.all([
    mongoose.connection.collection('calendar_readers').distinct('calendar_id', { user_id: userObjectId }),
    mongoose.connection.collection('calendar_editors').distinct('calendar_id', { user_id: userObjectId }),
  ]);
  const calendars = await Calendar.find({
    $or: [{ owner_id: userObjectId }, { _id: { $in: [...readIds, ...editIds] } }],
  }).sort({ created_at: 1, _id: 1 });
  const preferences = await CalendarPreference.find({
    user_id: userObjectId, calendar_id: { $in: calendars.map((calendar) => calendar._id) },
  });
  const byCalendar = new Map(preferences.map((item) => [item.calendar_id.toString(), item]));
  const editable = new Set(editIds.map(String));
  return calendars.map((calendar) => {
    calendar.$locals.canEdit = calendar.owner_id.toString() === userId || editable.has(calendar.id);
    return calendarObject(calendar, byCalendar.get(calendar.id));
  });
}

export async function deleteCalendar(calendar, userId) {
  requireOwner(calendar, userId);
  if (calendar.is_main) throw new HttpError(403, 'The main calendar cannot be deleted');

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const deleted = await Calendar.deleteOne({ _id: calendar._id, owner_id: userId, is_main: false }, { session });
      if (!deleted.deletedCount) throw new HttpError(404, 'Calendar not found');

      const db = mongoose.connection;
      const query = { calendar_id: calendar._id };
      const events = await db.collection('events').find(query, { session, projection: { _id: 1 } }).toArray();
      await db.collection('invitations').deleteMany({ $or: [
        query, { event_id: { $in: events.map((event) => event._id) } },
      ] }, { session });
      await db.collection('events').deleteMany(query, { session });
      for (const name of ['calendar_readers', 'calendar_editors', 'calendar_auditors']) {
        await db.collection(name).deleteMany(query, { session });
      }
      await CalendarPreference.deleteMany(query, { session });
    });
  } finally {
    await session.endSession();
  }
}
