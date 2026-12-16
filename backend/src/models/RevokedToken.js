import crypto from 'node:crypto';
import mongoose from 'mongoose';

const revokedTokenSchema = new mongoose.Schema({
  token_hash: { type: String, required: true, unique: true },
  expires_at: { type: Date, required: true },
});

revokedTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export default mongoose.model('RevokedToken', revokedTokenSchema, 'revoked_tokens');
