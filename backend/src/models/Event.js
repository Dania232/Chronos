import mongoose from 'mongoose';
import { validColor } from '../utils/calendarValidation.js';

const schema = new mongoose.Schema({
  calendar_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Calendar', required: true, index: true },
  author_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  responsible_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  type: { type: String, enum: ['arrangement', 'reminder', 'task'], required: true },
  start_at: Date,
  end_at: Date,
  remind_at: Date,
  due_at: Date,
  completed: { type: Boolean, default: false },
  color: { type: String, default: null, validate: (value) => value === null || validColor(value) },
  notification_at: { type: Date, required: true },
  notification_sent_at: { type: Date, default: null },
  notification_claimed_until: { type: Date, default: null },
  notification_version: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now },
});
schema.index({ calendar_id: 1, notification_at: 1 });
schema.index({ notification_sent_at: 1, notification_at: 1 });
export default mongoose.model('Event', schema);
