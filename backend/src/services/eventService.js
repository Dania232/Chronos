import Event from '../models/Event.js';
import Calendar from '../models/Calendar.js';
import CalendarPreference from '../models/CalendarPreference.js';
import Invitation from '../models/Invitation.js';
import User from '../models/User.js';
import { calendarId } from './calendarService.js';
import { hasReadAccess, hasEditAccess } from './accessService.js';
import { validColor } from '../utils/calendarValidation.js';
import HttpError from '../utils/HttpError.js';

export function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value)
    || !Number.isFinite(Date.parse(value))) throw new HttpError(400, 'Date must be ISO 8601 with a time-zone offset');
  const day = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (day.toISOString().slice(0, 10) !== value.slice(0, 10) || Number(value.slice(11, 13)) > 23) {
    throw new HttpError(400, 'Invalid calendar date or hour');
  }
  return new Date(value);
}

export async function eventAccess(id, userId, edit = false) {
  const event = await Event.findById(calendarId(id));
  if (!event) throw new HttpError(404, 'Event not found');
  const calendar = await Calendar.findById(event.calendar_id);
  if (!calendar) throw new HttpError(404, 'Calendar not found');
  const canRead = await hasReadAccess(calendar, userId);
  const invited = !canRead && await Invitation.exists({ event_id: event._id, accepted_by: userId });
  if (!canRead && !invited) throw new HttpError(404, 'Event not found');
  if (edit && !await hasEditAccess(calendar, userId)) throw new HttpError(403, 'Event editing permission required');
  return { event, calendar };
}

export async function applyEventInput(event, body, calendar, userId, creating = false) {
  const fields = Object.keys(body);
  const allowed = ['name', 'description', 'type', 'start_at', 'end_at', 'remind_at', 'due_at', 'completed', 'color', 'responsible_id'];
  if (!fields.length || fields.some((key) => !allowed.includes(key))) throw new HttpError(400, 'Unsupported or missing event fields');
  if (!creating && Object.hasOwn(body, 'type') && body.type !== event.type) throw new HttpError(400, 'Event type cannot be changed');
  if (creating) event.type = body.type;
  if (!['arrangement', 'reminder', 'task'].includes(event.type)) throw new HttpError(400, 'Invalid event type');
  if (creating || Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || !body.name.trim()) throw new HttpError(400, 'Event name is required');
    event.name = body.name.trim();
  }
  if (Object.hasOwn(body, 'description')) {
    if (typeof body.description !== 'string') throw new HttpError(400, 'Description must be a string');
    event.description = body.description;
  }
  if (Object.hasOwn(body, 'color')) {
    if (body.color !== null && !validColor(body.color)) throw new HttpError(400, 'Invalid event color');
    event.color = body.color;
  }
  const typeFields = { arrangement: ['start_at', 'end_at'], reminder: ['remind_at'], task: ['due_at', 'completed'] };
  for (const field of ['start_at', 'end_at', 'remind_at', 'due_at', 'completed']) {
    if (!Object.hasOwn(body, field)) continue;
    if (!typeFields[event.type].includes(field)) throw new HttpError(400, `${field} does not apply to this event type`);
    if (field === 'completed') {
      if (typeof body.completed !== 'boolean') throw new HttpError(400, 'Completed must be a boolean');
      event.completed = body.completed;
    } else event[field] = parseDate(body[field]);
  }
  if (event.type === 'arrangement') {
    if (!event.start_at) throw new HttpError(400, 'Start time is required');
    if (!event.end_at) event.end_at = new Date(event.start_at.getTime() + 1800000);
    if (event.end_at <= event.start_at) throw new HttpError(400, 'End time must follow start time');
  } else if (event.type === 'reminder' && !event.remind_at) throw new HttpError(400, 'Reminder time is required');
  else if (event.type === 'task' && !event.due_at) throw new HttpError(400, 'Task deadline is required');

  if (creating) event.responsible_id = userId;
  if (Object.hasOwn(body, 'responsible_id')) {
    const target = body.responsible_id === null ? null : calendarId(body.responsible_id);
    if (calendar.owner_id.toString() !== userId && target?.toString() !== event.responsible_id?.toString()) {
      throw new HttpError(403, 'Only the calendar owner can assign responsibility');
    }
    if (target) {
      const user = await User.findById(target);
      if (!user?.is_confirmed || !await hasReadAccess(calendar, target)) throw new HttpError(400, 'Responsible user must be a confirmed calendar participant');
    }
    event.responsible_id = target;
  }
  event.notification_at = event.type === 'arrangement' ? event.start_at : event.type === 'reminder' ? event.remind_at : event.due_at;
  if (creating || event.isModified('notification_at') || event.isModified('responsible_id') || event.isModified('completed')) {
    event.notification_version += 1;
    event.notification_claimed_until = null;
    event.notification_sent_at = event.notification_at <= new Date() || event.completed ? new Date() : null;
  }
}

export async function eventObject(event, calendar, userId) {
  const pref = await CalendarPreference.findOne({ calendar_id: calendar._id, user_id: event.author_id });
  const canEdit = await hasEditAccess(calendar, userId);
  return {
    id: event.id, calendar_id: event.calendar_id, author_id: event.author_id, responsible_id: event.responsible_id,
    name: event.name, description: event.description, type: event.type, color: event.color,
    effective_color: event.color || pref?.event_color || calendar.color,
    start_at: event.start_at, end_at: event.end_at, remind_at: event.remind_at, due_at: event.due_at,
    completed: event.completed, created_at: event.created_at, can_edit: canEdit,
  };
}
