import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import RevokedToken, { hashToken } from '../models/RevokedToken.js';
import HttpError from '../utils/HttpError.js';

export default async function authMiddleware(req, res, next) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || '');
  if (!match) throw new HttpError(401, 'Authentication required');

  let decoded;
  try {
    decoded = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }

  if (typeof decoded !== 'object' || !/^[a-f\d]{24}$/i.test(decoded.id || '')
    || !Number.isFinite(decoded.exp) || typeof decoded.jti !== 'string') {
    throw new HttpError(401, 'Invalid token');
  }

  const revoked = await RevokedToken.exists({ token_hash: hashToken(match[1]) });
  const user = await User.findById(decoded.id);
  if (revoked || !user?.is_confirmed) throw new HttpError(401, 'Session unavailable');

  req.user = decoded;
  req.token = match[1];
  next();
}
