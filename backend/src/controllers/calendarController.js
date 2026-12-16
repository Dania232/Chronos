import Calendar from '../models/Calendar.js';
import CalendarPreference from '../models/CalendarPreference.js';
import HttpError from '../utils/HttpError.js';
import { calendarInput, preferenceInput } from '../utils/calendarValidation.js';
import {
  accessibleCalendars, readableCalendar, requireOwner,
  calendarWithPreferences, calendarObject, deleteCalendar,
} from '../services/calendarService.js';

const success = (res, data) => res.status(200).json({
  status: 'success', status_code: 1, ...(data === undefined ? {} : { data }),
});

export default class CalendarController {
  static async list(req, res) {
    return success(res, await accessibleCalendars(req.user.id));
  }

  static async create(req, res) {
    const fields = calendarInput(req.body);
    const calendar = await Calendar.create({ ...fields, owner_id: req.user.id });
    return success(res, await calendarWithPreferences(calendar, req.user.id));
  }

  static async get(req, res) {
    const calendar = await readableCalendar(req.params.calendar_id, req.user.id);
    return success(res, await calendarWithPreferences(calendar, req.user.id));
  }

  static async update(req, res) {
    const calendar = await readableCalendar(req.params.calendar_id, req.user.id);
    requireOwner(calendar, req.user.id);
    const fields = calendarInput(req.body, true);
    const updated = await Calendar.findOneAndUpdate(
      { _id: calendar._id, owner_id: req.user.id },
      { $set: fields },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw new HttpError(404, 'Calendar not found');
    return success(res, await calendarWithPreferences(updated, req.user.id));
  }

  static async remove(req, res) {
    const calendar = await readableCalendar(req.params.calendar_id, req.user.id);
    await deleteCalendar(calendar, req.user.id);
    return success(res);
  }

  static async updatePreferences(req, res) {
    const calendar = await readableCalendar(req.params.calendar_id, req.user.id);
    const fields = preferenceInput(req.body);
    if (calendar.is_main && fields.hidden === true) {
      throw new HttpError(403, 'The main calendar cannot be hidden');
    }

    const query = { calendar_id: calendar._id, user_id: req.user.id };
    let preferences;
    try {
      preferences = await CalendarPreference.findOneAndUpdate(
        query, { $set: fields }, { returnDocument: 'after', upsert: true, runValidators: true },
      );
    } catch (err) {
      if (err.code !== 11000) throw err;
      preferences = await CalendarPreference.findOneAndUpdate(
        query, { $set: fields }, { returnDocument: 'after', runValidators: true },
      );
    }
    return success(res, calendarObject(calendar, preferences));
  }
}
