import { Router } from 'express';
import AuthController from '../controllers/authController.js';
import authMiddleware from '../middlewares/authMiddleware.js';

const router = Router();

router.post('/register', AuthController.register);
router.post('/register/:confirm_token', AuthController.confirmRegistration);
router.post('/login', AuthController.login);
router.post('/logout', authMiddleware, AuthController.logout);
router.post('/password-reset', AuthController.requestPasswordReset);
router.post('/password-reset/:confirm_token', AuthController.confirmPasswordReset);

export default router;
