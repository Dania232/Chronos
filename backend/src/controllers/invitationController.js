import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Invitation from '../models/Invitation.js';
import Calendar from '../models/Calendar.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import { ownedCalendar, validatePermissions, replacePermissions } from '../services/accessService.js';
import { eventAccess } from '../services/eventService.js';
import transporter from '../config/mailer.js';
import HttpError from '../utils/HttpError.js';

async function sendInvitation(req, res, calendar, event = null) {
  const allowed = event ? ['email'] : ['email', 'permissions'];
  if (Object.keys(req.body).some((key) => !allowed.includes(key))) throw new HttpError(400, 'Unsupported invitation fields');
  const { email } = req.body;
  if (typeof email !== 'string' || email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Valid email required');
  const permissions = event ? [] : validatePermissions(req.body.permissions ?? ['read']);
  if (!event && !permissions.length) throw new HttpError(400, 'Select invitation permissions');
  const token = crypto.randomBytes(32).toString('hex');
  const invitation = await Invitation.create({
    calendar_id: calendar._id, event_id: event?._id || null, inviter_id: req.user.id,
    email: email.toLowerCase(), permissions, token, expires_at: new Date(Date.now() + 7 * 86400000),
  });
  const url = new URL(`/invitations/${token}`, process.env.APP_URL || 'http://localhost:8080');
  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM || 'Chronos <chronos@example.com>',
      to: { address: email.toLowerCase() },
      subject: `Chronos: запрошення ${event ? 'до події' : 'до календаря'}`,
      text: `${req.user.login} запрошує вас ${event ? `до події «${event.name}»` : `до календаря «${calendar.name}»`}.\n\n${url}\n\nУвійдіть з цією поштовою адресою та прийміть запрошення. Посилання дійсне 7 днів.`,
    });
  } catch {
    await Invitation.deleteOne({ _id: invitation._id });
    throw new HttpError(503, 'Email service unavailable');
  }
  return res.json({ status: 'success', status_code: 1 });
}

async function getInvitation(token, session = null) {
  if (!/^[a-f\d]{64}$/.test(token)) throw new HttpError(400, 'Invalid invitation token');
  const invitation = await Invitation.findOne({ token }).session(session);
  if (!invitation) throw new HttpError(404, 'Invitation not found');
  if (!invitation.accepted_by && invitation.expires_at <= new Date()) throw new HttpError(410, 'Invitation expired');
  const calendar = await Calendar.findById(invitation.calendar_id).session(session);
  const event = invitation.event_id ? await Event.findById(invitation.event_id).session(session) : null;
  if (!calendar || (invitation.event_id && !event)) throw new HttpError(404, 'Invitation target no longer exists');
  return { invitation, calendar, event };
}

export default class InvitationController {
  static async calendar(req, res) {
    const calendar = await ownedCalendar(req.params.calendar_id, req.user.id);
    return sendInvitation(req, res, calendar);
  }

  static async event(req, res) {
    const { event, calendar } = await eventAccess(req.params.event_id, req.user.id, true);
    return sendInvitation(req, res, calendar, event);
  }

  static async get(req, res) {
    const { invitation, calendar, event } = await getInvitation(req.params.invite_token);
    const inviter = await User.findById(invitation.inviter_id).select('login');
    return res.json({ status: 'success', status_code: 1, data: {
      kind: event ? 'event' : 'calendar', name: event?.name || calendar.name,
      inviter: inviter?.login || 'Deleted user', email: invitation.email,
      permissions: invitation.permissions, expires_at: invitation.expires_at,
      accepted: Boolean(invitation.accepted_by),
    } });
  }

  static async accept(req, res) {
    const user = await User.findById(req.user.id);
    const session = await mongoose.startSession();
    let result;
    try {
      await session.withTransaction(async () => {
        const { invitation, calendar, event } = await getInvitation(req.params.invite_token, session);
        if (invitation.email !== user.email || !user.is_confirmed) throw new HttpError(403, 'Sign in with the invited confirmed email');
        if (!invitation.accepted_by) {
          if (!event && calendar.owner_id.toString() !== user.id) {
            await replacePermissions(calendar, user.id, invitation.permissions, invitation.inviter_id, session);
          }
          invitation.accepted_by = user._id;
          await invitation.save({ session });
        }
        result = { calendar_id: calendar.id, event_id: event?.id || null };
      });
    } finally { await session.endSession(); }
    return res.json({ status: 'success', status_code: 1, data: result });
  }
}
