import mongoose from 'mongoose';

const calendarSchema = new mongoose.Schema({
  owner_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  is_main: { type: Boolean, default: false },
  created_at: { type: Date, default: Date.now },
});

calendarSchema.index(
  { owner_id: 1 },
  { unique: true, partialFilterExpression: { is_main: true } },
);

export default mongoose.model('Calendar', calendarSchema);
