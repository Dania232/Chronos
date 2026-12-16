import mongoose from 'mongoose';
import { validColor } from '../utils/calendarValidation.js';

const calendarPreferenceSchema = new mongoose.Schema({
  calendar_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Calendar', required: true },
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  hidden: { type: Boolean, default: false },
  event_color: { type: String, default: null, validate: (value) => value === null || validColor(value) },
});

calendarPreferenceSchema.index({ calendar_id: 1, user_id: 1 }, { unique: true });

export default mongoose.model('CalendarPreference', calendarPreferenceSchema, 'calendar_preferences');
