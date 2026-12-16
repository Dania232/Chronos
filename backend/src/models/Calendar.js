import mongoose from 'mongoose';
import { validColor } from '../utils/calendarValidation.js';

const calendarSchema = new mongoose.Schema({
  owner_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  color: { type: String, default: '#446b5a', validate: validColor },
  is_main: { type: Boolean, default: false },
  created_at: { type: Date, default: Date.now },
});

calendarSchema.index({ owner_id: 1, created_at: 1 });
calendarSchema.index(
  { owner_id: 1 },
  { unique: true, partialFilterExpression: { is_main: true } },
);

export default mongoose.model('Calendar', calendarSchema);
