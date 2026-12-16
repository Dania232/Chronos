import mongoose from 'mongoose';
import Calendar from '../models/Calendar.js';
import User from '../models/User.js';
import CalendarPreference from '../models/CalendarPreference.js';
import { CalendarReader, CalendarEditor, permissionModels } from '../models/CalendarPermission.js';
import AuditLog from '../models/AuditLog.js';
import { calendarId } from './calendarService.js';
import HttpError from '../utils/HttpError.js';

export function validatePermissions(value) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !Object.hasOwn(permissionModels, item))
    || new Set(value).size !== value.length) throw new HttpError(400, 'Permissions must be a unique array of read, edit, audit');
  return value;
}

export async function hasReadAccess(calendar, userId) {
  if (calendar.owner_id.toString() === userId.toString()) return true;
  const query = { calendar_id: calendar._id, user_id: userId };
  return Boolean(await CalendarReader.exists(query) || await CalendarEditor.exists(query));
}

export async function hasEditAccess(calendar, userId) {
  return calendar.owner_id.toString() === userId.toString()
    || Boolean(await CalendarEditor.exists({ calendar_id: calendar._id, user_id: userId }));
}

export async function ownedCalendar(id, userId) {
  const calendar = await Calendar.findById(calendarId(id));
  if (!calendar) throw new HttpError(404, 'Calendar not found');
  if (calendar.owner_id.toString() !== userId) {
    throw new HttpError(await hasReadAccess(calendar, userId) ? 403 : 404, 'Only the calendar owner can manage access');
  }
  return calendar;
}

export async function replacePermissions(calendar, targetId, permissions, actorId, session) {
  const target = await User.findById(calendarId(targetId)).session(session);
  if (!target?.is_confirmed) throw new HttpError(404, 'Confirmed user not found');
  if (target.id === calendar.owner_id.toString()) throw new HttpError(400, 'Owner permissions cannot be changed');
  const query = { calendar_id: calendar._id, user_id: target._id };
  const old = [];
  for (const [name, Model] of Object.entries(permissionModels)) {
    if (await Model.exists(query).session(session)) old.push(name);
    if (permissions.includes(name)) await Model.updateOne(query, { $setOnInsert: query }, { upsert: true, session });
    else await Model.deleteOne(query, { session });
  }
  if (old.slice().sort().join() !== permissions.slice().sort().join()) {
    await AuditLog.create([{
      calendar_id: calendar._id, actor_id: actorId, target_user_id: target._id,
      old_permissions: old, new_permissions: permissions,
    }], { session });
  }
  if (!permissions.length) await CalendarPreference.deleteOne(query, { session });
  if (!permissions.includes('read') && !permissions.includes('edit')) {
    await mongoose.connection.collection('events').updateMany(
      { calendar_id: calendar._id, responsible_id: target._id },
      { $set: { responsible_id: null, notification_sent_at: new Date() } }, { session },
    );
  }
  if (!permissions.length) {
    await mongoose.connection.collection('invitations').deleteMany({ calendar_id: calendar._id, email: target.email }, { session });
  }
}

export async function changePermissions(calendar, targetId, permissions, actorId) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(() => replacePermissions(calendar, targetId, permissions, actorId, session));
  } finally { await session.endSession(); }
}
