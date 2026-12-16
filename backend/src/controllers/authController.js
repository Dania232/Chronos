import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Calendar from '../models/Calendar.js';
import RevokedToken, { hashToken } from '../models/RevokedToken.js';
import MailService from '../services/mailService.js';
import HttpError from '../utils/HttpError.js';
import { validRegion, validTimezone } from '../utils/profileValidation.js';

const success = (res, extra = {}) => res.status(200).json({ status: 'success', status_code: 1, ...extra });
const validEmail = email => typeof email === 'string' && email.length <= 100
  && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validToken = token => typeof token === 'string' && /^[a-f\d]{64}$/.test(token);

function validatePassword(password, confirmation) {
  if (typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72
    || typeof confirmation !== 'string' || password !== confirmation) {
    throw new HttpError(400, 'Passwords must match and contain 1 to 72 bytes');
  }
}

export default class AuthController {
  static async register(req, res) {
    const { login, email, password, password_confirmation } = req.body;
    const { region, timezone } = req.body;
    if (typeof login !== 'string' || !login.trim() || login.trim().length > 50 || login.includes('@')
      || !validEmail(email)) throw new HttpError(400, 'Valid login and email are required');
    validatePassword(password, password_confirmation);
    if (!validRegion(region) || !validTimezone(timezone)) {
      throw new HttpError(400, 'Valid region and time zone are required');
    }

    const normalizedLogin = login.trim();
    const normalizedEmail = email.toLowerCase();
    if (await User.exists({ $or: [{ login: normalizedLogin }, { email: normalizedEmail }] })) {
      throw new HttpError(409, 'Login or email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const confirmToken = crypto.randomBytes(32).toString('hex');
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const [user] = await User.create([{
        login: normalizedLogin, email: normalizedEmail,
        password_hash: passwordHash, confirm_token: confirmToken,
        region, timezone,
      }], { session });
      await Calendar.create([{ owner_id: user._id, name: 'My calendar', is_main: true }], { session });
      await MailService.sendRegistrationConfirmationEmail(normalizedEmail, confirmToken);
      await session.commitTransaction();
    } catch (err) {
      if (session.inTransaction()) await session.abortTransaction();
      throw err;
    } finally {
      await session.endSession();
    }

    return success(res);
  }

  static async confirmRegistration(req, res) {
    const token = req.params.confirm_token;
    if (!validToken(token)) throw new HttpError(400, 'Invalid confirmation token');

    const user = await User.findOneAndUpdate(
      { confirm_token: token, is_confirmed: false },
      { $set: { is_confirmed: true, confirm_token: null } },
    );
    if (!user) throw new HttpError(400, 'Invalid or already used confirmation token');
    return success(res);
  }

  static async login(req, res) {
    const { login, email, password } = req.body;
    const identifier = login || email;
    if (typeof identifier !== 'string' || !identifier.trim() || typeof password !== 'string' || !password
      || Buffer.byteLength(password, 'utf8') > 72) {
      throw new HttpError(400, 'Login or email and password are required');
    }

    const value = identifier.trim();
    const query = value.includes('@') ? { email: value.toLowerCase() } : { login: value };
    const user = await User.findOne(query).select('+password_hash');
    if (!user || !await bcrypt.compare(password, user.password_hash)) {
      throw new HttpError(401, 'Invalid credentials');
    }
    if (!user.is_confirmed) throw new HttpError(403, 'Confirm your email before signing in');

    const token = jwt.sign(
      { id: user.id, login: user.login }, process.env.JWT_SECRET,
      { algorithm: 'HS256', jwtid: crypto.randomUUID(), expiresIn: '24h' },
    );
    return success(res, { token });
  }

  static async logout(req, res) {
    await RevokedToken.updateOne(
      { token_hash: hashToken(req.token) },
      { $setOnInsert: { expires_at: new Date(req.user.exp * 1000) } },
      { upsert: true },
    );
    return success(res);
  }

  static async requestPasswordReset(req, res) {
    const { email } = req.body;
    if (!validEmail(email)) throw new HttpError(400, 'Valid email is required');

    const user = await User.findOne({ email: email.toLowerCase() });
    if (user) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      const session = await mongoose.startSession();
      try {
        session.startTransaction();
        await User.updateOne({ _id: user._id }, { $set: {
          reset_token: resetToken, reset_token_expires: new Date(Date.now() + 3600000),
        } }, { session });
        await MailService.sendPasswordResetEmail(user.email, resetToken);
        await session.commitTransaction();
      } catch (err) {
        if (session.inTransaction()) await session.abortTransaction();
        throw err;
      } finally {
        await session.endSession();
      }
    }
    return success(res);
  }

  static async confirmPasswordReset(req, res) {
    const token = req.params.confirm_token;
    if (!validToken(token)) throw new HttpError(400, 'Invalid password reset token');
    const { password, password_confirmation } = req.body;
    validatePassword(password, password_confirmation);

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.findOneAndUpdate(
      { reset_token: token, reset_token_expires: { $gt: new Date() } },
      { $set: { password_hash: passwordHash, reset_token: null, reset_token_expires: null } },
    );
    if (!user) throw new HttpError(400, 'Invalid, expired, or already used password reset token');
    return success(res);
  }
}
