import mongoose from 'mongoose';
import User from '../models/User.js';
import CalendarPreference from '../models/CalendarPreference.js';
import { CalendarAuditor, permissionModels } from '../models/CalendarPermission.js';
import AuditLog from '../models/AuditLog.js';
import { readableCalendar, calendarId } from '../services/calendarService.js';
import { ownedCalendar, validatePermissions, changePermissions } from '../services/accessService.js';
import Calendar from '../models/Calendar.js';
import HttpError from '../utils/HttpError.js';

const success = (res, data) => res.json({ status: 'success', status_code: 1, ...(data === undefined ? {} : { data }) });

export default class AccessController {
  static async list(req, res) {
    const calendar = await readableCalendar(req.params.calendar_id, req.user.id);
    const members = new Map([[calendar.owner_id.toString(), { permissions: ['read', 'edit', 'audit'], is_owner: true }]]);
    for (const [name, Model] of Object.entries(permissionModels)) {
      for (const item of await Model.find({ calendar_id: calendar._id })) {
        const key = item.user_id.toString();
        if (!members.has(key)) members.set(key, { permissions: [], is_owner: false });
        if (!members.get(key).permissions.includes(name)) members.get(key).permissions.push(name);
      }
    }
    const users = await User.find({ _id: { $in: [...members.keys()] } }).select('login email');
    const preferences = await CalendarPreference.find({ calendar_id: calendar._id });
    const colors = new Map(preferences.map((item) => [item.user_id.toString(), item.event_color]));
    return success(res, users.map((user) => ({ id: user.id, login: user.login, email: user.email,
      ...members.get(user.id), event_color: colors.get(user.id) || null })));
  }

  static async set(req, res) {
    const calendar = await ownedCalendar(req.params.calendar_id, req.user.id);
    if (Object.keys(req.body).some((key) => key !== 'permissions')) throw new HttpError(400, 'Only permissions are accepted');
    const permissions = validatePermissions(req.body.permissions);
    await changePermissions(calendar, req.params.user_id, permissions, req.user.id);
    return success(res);
  }

  static async remove(req, res) {
    const calendar = await ownedCalendar(req.params.calendar_id, req.user.id);
    await changePermissions(calendar, req.params.user_id, [], req.user.id);
    return success(res);
  }

  static async audit(req, res) {
    const calendar = await Calendar.findById(calendarId(req.params.calendar_id));
    if (!calendar) throw new HttpError(404, 'Calendar not found');
    if (calendar.owner_id.toString() !== req.user.id
      && !await CalendarAuditor.exists({ calendar_id: calendar._id, user_id: req.user.id })) {
      throw new HttpError(403, 'Audit-log permission required');
    }
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new HttpError(400, 'Invalid pagination');
    const query = { calendar_id: calendar._id };
    const total = await AuditLog.countDocuments(query);
    const records = await AuditLog.find(query).sort({ created_at: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)
      .populate('actor_id', 'login').populate('target_user_id', 'login');
    return res.json({ status: 'success', status_code: 1, data: records.map((item) => ({
      id: item.id, calendar_id: item.calendar_id, actor: item.actor_id, target_user: item.target_user_id,
      old_permissions: item.old_permissions, new_permissions: item.new_permissions, created_at: item.created_at,
    })), page, limit, total });
  }
}
