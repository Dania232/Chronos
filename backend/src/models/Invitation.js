import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  calendar_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Calendar', required: true, index: true },
  event_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null },
  inviter_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  email: { type: String, required: true },
  permissions: [String],
  token: { type: String, required: true, unique: true, select: false },
  expires_at: { type: Date, required: true },
  accepted_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  created_at: { type: Date, default: Date.now },
});
schema.index({ event_id: 1, accepted_by: 1 });
export default mongoose.model('Invitation', schema);
