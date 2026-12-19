import "dotenv/config";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { expect, it } from "vitest";
import { generateOtp, OTP } from "../../src/modules/verification/business/otp";
import { SmtpEmailSender } from "../../src/modules/verification/data/smtp-email-sender";
import { loadConfig } from "../../src/shared/config/env";

it.runIf(process.env.RUN_MAILPIT_SMOKE === "1")("delivers a school email through local Mailpit", async () => {
  const config = loadConfig();
  if (config.SMTP_HOST !== "127.0.0.1" || config.SMTP_PORT !== 1026 || config.SMTP_SECURE !== false ||
    config.SMTP_USER || config.SMTP_PASSWORD) throw new Error("Requires unauthenticated local Mailpit");
  const api = "http://127.0.0.1:8026/api/v1";
  const to = `sm-${randomUUID()}@example.invalid`;
  const code = generateOtp();
  await new SmtpEmailSender(config).sendSchoolOtp(to, code, OTP.lifetimeMinutes);
  let id: string | undefined;
  for (let attempt = 0; attempt < 20 && !id; attempt++) {
    const response = await fetch(`${api}/search?query=${encodeURIComponent("to:" + to)}`);
    if (!response.ok) throw new Error("Mailpit search unavailable");
    const result = await response.json() as { messages: { ID: string; To: { Address: string }[] }[] };
    id = result.messages.find(mail => mail.To.length === 1 && mail.To[0].Address === to)?.ID;
    if (!id) await delay(100);
  }
  if (!id) throw new Error("Mailpit did not receive the test message");
  try {
    const response = await fetch(`${api}/message/${encodeURIComponent(id)}`);
    const message = await response.json() as { Subject: string; Text: string; HTML: string };
    expect(message.Subject === "Mã xác thực email trường StudentMart").toBe(true);
    expect(message.Text.match(/\b\d{6}\b/)?.[0] === code && message.HTML.includes(code)).toBe(true);
  } finally {
    const removed = await fetch(`${api}/messages`, {
      method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ IDs: [id] }),
    });
    expect(removed.ok).toBe(true);
    expect((await fetch(`${api}/message/${encodeURIComponent(id)}`)).status).toBe(404);
  }
}, 30_000);
