import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  calendar_id: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  actor_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  target_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  old_permissions: [String],
  new_permissions: [String],
  created_at: { type: Date, default: Date.now },
});
export default mongoose.model('AuditLog', schema, 'audit_logs');
