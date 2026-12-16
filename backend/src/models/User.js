import mongoose from 'mongoose';
import { validRegion, validTimezone } from '../utils/profileValidation.js';

const userSchema = new mongoose.Schema({
  login: { type: String, required: true, unique: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, maxlength: 100 },
  region: { type: String, required: true, validate: validRegion },
  timezone: { type: String, required: true, validate: validTimezone },
  password_hash: { type: String, required: true, select: false },
  is_confirmed: { type: Boolean, default: false },
  confirm_token: { type: String, default: null, select: false },
  reset_token: { type: String, default: null, select: false },
  reset_token_expires: { type: Date, default: null, select: false },
  created_at: { type: Date, default: Date.now },
});

export default mongoose.model('User', userSchema);
