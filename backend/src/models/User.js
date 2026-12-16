import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  login: { type: String, required: true, unique: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, maxlength: 100 },
  password_hash: { type: String, required: true, select: false },
  is_confirmed: { type: Boolean, default: false },
  confirm_token: { type: String, default: null, select: false },
  reset_token: { type: String, default: null, select: false },
  reset_token_expires: { type: Date, default: null, select: false },
  created_at: { type: Date, default: Date.now },
});

export default mongoose.model('User', userSchema);
