import { Router } from 'express';
import UserController from '../controllers/userController.js';
import authMiddleware from '../middlewares/authMiddleware.js';

const router = Router();
router.use(authMiddleware);
router.get('/me', UserController.getMe);
router.patch('/me', UserController.updateMe);

export default router;
