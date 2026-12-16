import mongoose from 'mongoose';

function permissionModel(name, collection) {
  const schema = new mongoose.Schema({
    calendar_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Calendar', required: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  });
  schema.index({ calendar_id: 1, user_id: 1 }, { unique: true });
  schema.index({ user_id: 1 });
  return mongoose.model(name, schema, collection);
}

export const CalendarReader = permissionModel('CalendarReader', 'calendar_readers');
export const CalendarEditor = permissionModel('CalendarEditor', 'calendar_editors');
export const CalendarAuditor = permissionModel('CalendarAuditor', 'calendar_auditors');
export const permissionModels = { read: CalendarReader, edit: CalendarEditor, audit: CalendarAuditor };
