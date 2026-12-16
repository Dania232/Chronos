import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';
import { validRegion, validTimezone } from '../utils/profileValidation.js';

const profileFields = 'login email region timezone is_confirmed created_at';

function respondWithProfile(res, user) {
  if (!user) throw new HttpError(401, 'Session unavailable');

  return res.status(200).json({
    status: 'success',
    status_code: 1,
    data: {
      id: user.id,
      login: user.login,
      email: user.email,
      region: user.region,
      timezone: user.timezone,
      is_confirmed: user.is_confirmed,
      created_at: user.created_at,
    },
  });
}

export default class UserController {
  static async getMe(req, res) {
    const user = await User.findById(req.user.id).select(profileFields);
    return respondWithProfile(res, user);
  }

  static async updateMe(req, res) {
    const fields = Object.keys(req.body);
    if (!fields.length || fields.some((field) => !['region', 'timezone'].includes(field))) {
      throw new HttpError(400, 'Only region and timezone can be updated');
    }

    const updates = {};
    if (fields.includes('region')) {
      if (!validRegion(req.body.region)) throw new HttpError(400, 'Invalid region');
      updates.region = req.body.region;
    }
    if (fields.includes('timezone')) {
      if (!validTimezone(req.body.timezone)) throw new HttpError(400, 'Invalid time zone');
      updates.timezone = req.body.timezone;
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true },
    ).select(profileFields);
    return respondWithProfile(res, user);
  }
}
