import transporter from '../config/mailer.js';
import HttpError from '../utils/HttpError.js';

async function sendTokenEmail(to, token, action, subject) {
  const baseUrl = process.env.APP_URL || 'http://localhost:8080';
  const endpoint = new URL(`/api/auth/${action}/${token}`, baseUrl).toString();

  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM || 'Chronos <chronos@example.com>',
      to,
      subject,
      text: `${subject}\n\nSend a POST request to:\n${endpoint}\n\n${action === 'password-reset' ? 'Include password and password_confirmation in the JSON body. This link expires in one hour.' : 'No request body is needed.'}`,
    });
  } catch {
    throw new HttpError(503, 'Email service unavailable');
  }
}

export default class MailService {
  static sendRegistrationConfirmationEmail(email, token) {
    return sendTokenEmail(email, token, 'register', 'Confirm your email address');
  }

  static sendPasswordResetEmail(email, token) {
    return sendTokenEmail(email, token, 'password-reset', 'Password reset request');
  }
}
