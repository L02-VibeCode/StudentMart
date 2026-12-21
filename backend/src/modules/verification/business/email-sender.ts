export const EMAIL_SENDER = Symbol("EMAIL_SENDER");

export interface EmailSender {
  sendSchoolOtp(to: string, code: string, expiresInMinutes: number): Promise<void>;
  sendRegistrationOtp?(to: string, code: string, expiresInMinutes: number): Promise<void>;
  sendPasswordResetOtp?(to: string, code: string, expiresInMinutes: number): Promise<void>;
}
