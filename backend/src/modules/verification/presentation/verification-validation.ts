import { z } from "zod";
import { OTP } from "../business/otp";

export const challengeSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const verifySchema = z.strictObject({
  challengeId: z.uuid().toLowerCase(),
  code: z.string().regex(new RegExp(`^\\d{${OTP.digits}}$`)),
});
