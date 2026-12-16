import mongoose from 'mongoose';
import User from '../models/User.js';
import { validRegion } from '../utils/profileValidation.js';
import HttpError from '../utils/HttpError.js';

export default async function holidays(req, res) {
  const user = await User.findById(req.user.id);
  const country = req.query.country || user.region;
  const year = Number(req.query.year || new Date().getUTCFullYear());
  if (!validRegion(country) || !Number.isInteger(year) || year < 1900 || year > 2100) throw new HttpError(400, 'Invalid country or year');
  const collection = mongoose.connection.collection('holiday_cache');
  const key = `${country}-${year}`;
  const cached = await collection.findOne({ _id: key });
  let data = cached?.data;
  let stale = false;
  if (!cached || Date.now() - cached.fetched_at.getTime() > 86400000) {
    try {
      const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`, { signal: AbortSignal.timeout(10000) });
      if (response.status === 404 || response.status === 204) throw new HttpError(400, 'Holiday provider does not support this country/year');
      if (!response.ok) throw new Error('Holiday provider unavailable');
      const raw = await response.json();
      if (!Array.isArray(raw)) throw new Error('Invalid holiday response');
      data = raw.map((item) => ({ date: item.date, name: item.localName || item.name, country: item.countryCode }));
      await collection.updateOne({ _id: key }, { $set: { data, fetched_at: new Date() } }, { upsert: true });
    } catch (err) {
      if (!data) throw err instanceof HttpError ? err : new HttpError(503, 'Holiday service unavailable');
      stale = true;
    }
  }
  return res.json({ status: 'success', status_code: 1, data, country, year, stale });
}
