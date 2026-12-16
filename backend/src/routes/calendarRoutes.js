import { Router } from 'express';
import CalendarController from '../controllers/calendarController.js';
import authMiddleware from '../middlewares/authMiddleware.js';

const router = Router();
router.use(authMiddleware);
router.get('/', CalendarController.list);
router.post('/', CalendarController.create);
router.get('/:calendar_id', CalendarController.get);
router.patch('/:calendar_id', CalendarController.update);
router.delete('/:calendar_id', CalendarController.remove);
router.patch('/:calendar_id/preferences', CalendarController.updatePreferences);

export default router;
