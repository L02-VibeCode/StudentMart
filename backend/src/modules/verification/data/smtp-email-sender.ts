import { createTransport } from "nodemailer";
import type { AppConfig } from "../../../shared/config/env";
import type { EmailSender } from "../business/email-sender";

export function schoolOtpMessage(code: string, expiresInMinutes: number) {
  const expiry = `Mã có hiệu lực trong ${expiresInMinutes} phút.`;
  const notice = "Nếu bạn không yêu cầu, hãy bỏ qua email này.";
  return {
    subject: "Mã xác thực email trường StudentMart",
    text: `${code}\n${expiry}\n${notice}`,
    html: `<p><strong>${code}</strong></p><p>${expiry}</p><p>${notice}</p>`,
  };
}

export function registrationOtpMessage(code: string, expiresInMinutes: number) {
  const expiry = `Mã xác thực đăng ký có hiệu lực trong ${expiresInMinutes} phút.`;
  const notice = "Nếu bạn không yêu cầu tạo tài khoản StudentMart, hãy bỏ qua email này.";
  return {
    subject: "Mã xác thực đăng ký tài khoản StudentMart",
    text: `Mã OTP của bạn là: ${code}\n${expiry}\n${notice}`,
    html: `<p>Chào mừng bạn đến với <strong>StudentMart</strong>!</p><p>Mã xác thực đăng ký tài khoản của bạn là:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px;">${code}</p><p>${expiry}</p><p>${notice}</p>`,
  };
}

export function passwordResetOtpMessage(code: string, expiresInMinutes: number) {
  const expiry = `Mã đặt lại mật khẩu có hiệu lực trong ${expiresInMinutes} phút.`;
  const notice = "Nếu bạn không yêu cầu đặt lại mật khẩu StudentMart, hãy bỏ qua email này.";
  return {
    subject: "Mã OTP đặt lại mật khẩu StudentMart",
    text: `Mã OTP đặt lại mật khẩu của bạn là: ${code}\n${expiry}\n${notice}`,
    html: `<p>Bạn vừa yêu cầu đặt lại mật khẩu trên <strong>StudentMart</strong>.</p><p>Mã OTP của bạn là:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px;">${code}</p><p>${expiry}</p><p>${notice}</p>`,
  };
}

export class SmtpEmailSender implements EmailSender {
  private readonly transport;
  private readonly from;

  constructor(config: AppConfig) {
    const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, MAIL_FROM } = config;
    const production = config.NODE_ENV === "production";
    if (!SMTP_HOST || !SMTP_PORT || SMTP_SECURE === undefined || !MAIL_FROM) {
      if (production) throw new Error("Configure SMTP_HOST, SMTP_PORT, SMTP_SECURE and MAIL_FROM before starting the API");
      return;
    }
    this.from = MAIL_FROM;
    this.transport = createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      requireTLS: production && !SMTP_SECURE,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
      logger: false,
      debug: false,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  }

  async sendSchoolOtp(to: string, code: string, expiresInMinutes: number) {
    if (!this.transport) throw new Error("SMTP unavailable");
    try {
      await this.transport.sendMail({ from: this.from, to, ...schoolOtpMessage(code, expiresInMinutes) });
    } catch {
      throw new Error("SMTP delivery failed");
    }
  }

  async sendRegistrationOtp(to: string, code: string, expiresInMinutes: number) {
    if (!this.transport) throw new Error("SMTP unavailable");
    try {
      await this.transport.sendMail({ from: this.from, to, ...registrationOtpMessage(code, expiresInMinutes) });
    } catch {
      throw new Error("SMTP delivery failed");
    }
  }

  async sendPasswordResetOtp(to: string, code: string, expiresInMinutes: number) {
    if (!this.transport) throw new Error("SMTP unavailable");
    try {
      await this.transport.sendMail({ from: this.from, to, ...passwordResetOtpMessage(code, expiresInMinutes) });
    } catch {
      throw new Error("SMTP delivery failed");
    }
  }
}
