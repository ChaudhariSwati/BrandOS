const express = require('express');
const router = express.Router();
const {
  signup,
  login,
  googleAuth,
  refresh,
  logout,
  getMe,
} = require('../controllers/authController');
const {
  forgotPassword,
  resetPassword,
} = require('../controllers/resetPasswordController');
const {
  sendVerificationEmailHandler,
  verifyEmail,
} = require('../controllers/emailVerificationController');
const {
  enable2FA,
  verify2FA,
  verify2FALogin,
  disable2FA,
  sendOTPHandler,
} = require('../controllers/twoFactorController');
const {
  registerPasskeyBegin,
  registerPasskeyComplete,
  loginPasskeyBegin,
  loginPasskeyComplete,
  listPasskeyCredentials,
  removePasskeyCredential,
} = require('../controllers/passkeyController');
const {
  protect,
  checkEmailVerified,
  check2FARequired,
} = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimiter');
const { z } = require('zod');
const { validateBody } = require('../middleware/validationMiddleware');

const signupSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
  orgName: z.string().trim().max(160).optional(),
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().optional(),
});
const googleSchema = z.object({
  credential: z.string().min(1).max(5000),
}).passthrough();

// ─── Email/Password Auth ────────────────────────────────────────────────
router.post('/signup', authLimiter, validateBody(signupSchema), signup);
router.post('/login', authLimiter, validateBody(loginSchema), login);

// ─── Google OAuth ───────────────────────────────────────────────────────
router.post('/google', authLimiter, validateBody(googleSchema), googleAuth);

// ─── Token Management ───────────────────────────────────────────────────
router.post('/refresh', authLimiter, refresh);
router.post('/logout', logout);

// ─── Profile ────────────────────────────────────────────────────────────
router.get('/me', protect, getMe);

// ─── Password Reset ─────────────────────────────────────────────────────
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

// ─── Email Verification ─────────────────────────────────────────────────
router.post('/send-verification', protect, sendVerificationEmailHandler);
router.post('/verify-email', verifyEmail);

// ─── Two-Factor Authentication ──────────────────────────────────────────
router.post('/2fa/enable', protect, enable2FA);
router.post('/2fa/verify', protect, verify2FA);
router.post('/2fa/verify-login', authLimiter, verify2FALogin);
router.post('/2fa/disable', protect, disable2FA);
router.post('/2fa/send-otp', authLimiter, sendOTPHandler);

// ─── Passkey (WebAuthn) ─────────────────────────────────────────────────
router.post('/passkey/register-begin', protect, registerPasskeyBegin);
router.post('/passkey/register-complete', protect, registerPasskeyComplete);
router.post('/passkey/login-begin', loginPasskeyBegin);
router.post('/passkey/login-complete', loginPasskeyComplete);
router.get('/passkey/credentials', protect, listPasskeyCredentials);
router.delete('/passkey/credentials/:id', protect, removePasskeyCredential);

module.exports = router;

