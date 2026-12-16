import HttpError from './HttpError.js';

export const validColor = (value) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value);

export function calendarInput(body, partial = false) {
  const fields = Object.keys(body);
  if (!fields.length || fields.some((field) => !['name', 'description', 'color'].includes(field))) {
    throw new HttpError(400, 'Only name, description, and color are accepted');
  }

  const values = {};
  if (!partial || fields.includes('name')) {
    if (typeof body.name !== 'string' || !body.name.trim()) throw new HttpError(400, 'Calendar name is required');
    values.name = body.name.trim();
  }
  if (fields.includes('description')) {
    if (typeof body.description !== 'string') throw new HttpError(400, 'Description must be a string');
    values.description = body.description;
  }
  if (fields.includes('color')) {
    if (!validColor(body.color)) throw new HttpError(400, 'Color must use #RRGGBB format');
    values.color = body.color;
  }
  return values;
}

export function preferenceInput(body) {
  const fields = Object.keys(body);
  if (!fields.length || fields.some((field) => !['hidden', 'event_color'].includes(field))) {
    throw new HttpError(400, 'Only hidden and event_color are accepted');
  }

  const values = {};
  if (fields.includes('hidden')) {
    if (typeof body.hidden !== 'boolean') throw new HttpError(400, 'Hidden must be a boolean');
    values.hidden = body.hidden;
  }
  if (fields.includes('event_color')) {
    if (body.event_color !== null && !validColor(body.event_color)) {
      throw new HttpError(400, 'Event color must use #RRGGBB format or be null');
    }
    values.event_color = body.event_color;
  }
  return values;
}
