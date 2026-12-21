import { Router } from 'express';
import { authController } from './auth.controller';
import { requireAuth } from '../../middleware/auth';

export const authRouter: Router = Router();

// Public routes
authRouter.post('/register', authController.register);
authRouter.post('/login', authController.login);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/logout', authController.logout);
authRouter.get('/accounts', authController.listAccounts);
authRouter.post('/switch-account', authController.switchAccount);
authRouter.post('/accounts/remove', authController.removeAccount);
authRouter.post('/google', authController.googleSignIn);
authRouter.post('/phone/send-otp', authController.sendPhoneOtp);
authRouter.post('/phone/verify-otp', authController.verifyPhoneOtp);
authRouter.get('/google/config', (_req, res) => {
  res.json({ data: { enabled: Boolean(process.env['GOOGLE_CLIENT_ID']), clientId: process.env['GOOGLE_CLIENT_ID'] ?? null } });
});
authRouter.post('/verify-email', authController.verifyEmail);
authRouter.post('/resend-verification', authController.resendVerification);
authRouter.post('/forgot-password', authController.forgotPassword);
authRouter.post('/reset-password', authController.resetPassword);

// Protected routes
authRouter.get('/me', requireAuth, authController.me);
authRouter.get('/usage', requireAuth, authController.usage);
authRouter.patch('/profile', requireAuth, authController.updateProfile);
authRouter.delete('/account', requireAuth, authController.deleteAccount);
authRouter.post('/change-password', requireAuth, authController.changePassword);
