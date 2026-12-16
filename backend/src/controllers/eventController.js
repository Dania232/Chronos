import mongoose from 'mongoose';
import Event from '../models/Event.js';
import Invitation from '../models/Invitation.js';
import { readableCalendar } from '../services/calendarService.js';
import { hasEditAccess } from '../services/accessService.js';
import { applyEventInput, eventAccess, eventObject, parseDate } from '../services/eventService.js';
import HttpError from '../utils/HttpError.js';

const success = (res, data) => res.json({ status: 'success', status_code: 1, ...(data === undefined ? {} : { data }) });

export default class EventController {
  static async list(req, res) {
    const calendar = await readableCalendar(req.params.calendar_id, req.user.id);
    if (!req.query.from || !req.query.to) throw new HttpError(400, 'from and to are required');
    const from = parseDate(req.query.from);
    const to = parseDate(req.query.to);
    if (to <= from) throw new HttpError(400, 'Invalid date range');
    const events = await Event.find({ calendar_id: calendar._id, $or: [
      { type: 'arrangement', start_at: { $lt: to }, end_at: { $gt: from } },
      { type: 'reminder', remind_at: { $gte: from, $lt: to } },
      { type: 'task', due_at: { $gte: from, $lt: to } },
    ] }).sort({ notification_at: 1, _id: 1 });
    return success(res, await Promise.all(events.map((event) => eventObject(event, calendar, req.user.id))));
  }

  static async create(req, res) {
    const calendar = await readableCalendar(req.params.calendar_id, req.user.id);
    if (!await hasEditAccess(calendar, req.user.id)) throw new HttpError(403, 'Event editing permission required');
    const event = new Event({ calendar_id: calendar._id, author_id: req.user.id });
    await applyEventInput(event, req.body, calendar, req.user.id, true);
    await event.save();
    return success(res, await eventObject(event, calendar, req.user.id));
  }

  static async get(req, res) {
    const { event, calendar } = await eventAccess(req.params.event_id, req.user.id);
    return success(res, await eventObject(event, calendar, req.user.id));
  }

  static async update(req, res) {
    const { event, calendar } = await eventAccess(req.params.event_id, req.user.id, true);
    await applyEventInput(event, req.body, calendar, req.user.id);
    await event.save();
    return success(res, await eventObject(event, calendar, req.user.id));
  }

  static async remove(req, res) {
    const { event } = await eventAccess(req.params.event_id, req.user.id, true);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Event.deleteOne({ _id: event._id }, { session });
        await Invitation.deleteMany({ event_id: event._id }, { session });
      });
    } finally { await session.endSession(); }
    return success(res);
  }
}
