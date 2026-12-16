import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import EventController from '../controllers/eventController.js';
import AccessController from '../controllers/accessController.js';
import InvitationController from '../controllers/invitationController.js';
import holidays from '../controllers/holidayController.js';

const router = Router();
router.get('/invitations/:invite_token', InvitationController.get);
router.use(authMiddleware);
router.get('/calendars/:calendar_id/events', EventController.list);
router.post('/calendars/:calendar_id/events', EventController.create);
router.get('/events/:event_id', EventController.get);
router.patch('/events/:event_id', EventController.update);
router.delete('/events/:event_id', EventController.remove);
router.get('/calendars/:calendar_id/members', AccessController.list);
router.put('/calendars/:calendar_id/members/:user_id/permissions', AccessController.set);
router.delete('/calendars/:calendar_id/members/:user_id', AccessController.remove);
router.post('/calendars/:calendar_id/invitations', InvitationController.calendar);
router.post('/events/:event_id/invitations', InvitationController.event);
router.post('/invitations/:invite_token/accept', InvitationController.accept);
router.get('/holidays', holidays);
router.get('/calendars/:calendar_id/audit-log', AccessController.audit);

export default router;
