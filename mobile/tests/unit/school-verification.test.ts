import { expect, it, vi } from "vitest";
import { createAuthCoordinator } from "../../src/features/auth/business/auth-coordinator";
import { createSchoolVerificationModel } from "../../src/features/profile/business/school-verification";
import { createSchoolVerificationRepository } from "../../src/features/profile/data/school-verification-repository";
import { account, credential, expiresAt, now } from "../support/auth-fixtures";

async function authenticatedAuth() {
  const a = account();
  const api = {
    login: vi.fn().mockResolvedValue({ account: a, session: { token: credential().token, expiresAt } }),
    me: vi.fn().mockResolvedValue(a),
    logout: vi.fn().mockResolvedValue(undefined),
  };
  const auth = createAuthCoordinator(
    api,
    { async read() { return null; }, async write() {}, async clear() {} },
    () => now,
  );
  await auth.login({ email: a.email, password: "password" });
  return auth;
}

const challenge = {
  id: "11111111-1111-4111-8111-111111111111",
  maskedEmail: "s***@gm.uit.edu.vn",
  expiresAt: "2026-12-20T09:15:00.000Z",
  resendAvailableAt: "2026-12-20T09:06:00.000Z",
  attemptsRemaining: 5,
};

const verifiedDto = {
  status: "VERIFIED" as const,
  school: { id: "22222222-2222-4222-8222-222222222222", code: "UIT", name: "ĐH Công nghệ Thông tin" },
  verifiedAt: "2026-12-20T09:07:00.000Z",
};

it("loads unverified status, requests OTP challenge, and verifies against real contract endpoints", async () => {
  const auth = await authenticatedAuth();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          verification: { status: "UNVERIFIED", school: null, verifiedAt: null, pendingChallenge: null },
        }),
        { status: 200 },
      ),
    )
    .mockResolvedValueOnce(new Response(JSON.stringify({ challenge }), { status: 202 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ schoolVerification: verifiedDto }), { status: 200 }));

  const onVerified = vi.fn();
  const repo = createSchoolVerificationRepository("https://api.example.invalid", auth, fetcher as unknown as typeof fetch);
  const model = createSchoolVerificationModel(repo, auth, onVerified, () => now);

  await model.load();
  expect(model.getSnapshot().loadStatus).toBe("ready");
  expect(model.getSnapshot().step).toBe("email");

  model.setEmail("  SV01@GM.UIT.EDU.VN ");
  expect(await model.requestChallenge()).toBe(true);
  expect(model.getSnapshot().step).toBe("otp");
  expect(model.getSnapshot().challenge?.maskedEmail).toBe("s***@gm.uit.edu.vn");

  model.setOtp("654321");
  expect(await model.verifyOtp()).toBe(true);
  expect(model.getSnapshot().step).toBe("success");
  expect(model.getSnapshot().verification.school?.name).toBe("ĐH Công nghệ Thông tin");
  expect(onVerified).toHaveBeenCalledWith(verifiedDto);

  expect(fetcher.mock.calls[0][0]).toBe("https://api.example.invalid/api/v1/me/school-verification");
  expect(fetcher.mock.calls[1][0]).toBe("https://api.example.invalid/api/v1/me/school-verification/challenges");
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ email: "sv01@gm.uit.edu.vn" });
  expect(fetcher.mock.calls[2][0]).toBe("https://api.example.invalid/api/v1/me/school-verification/verify");
  expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({ challengeId: challenge.id, code: "654321" });
  model.dispose();
});

it("handles unsupported domain, invalid OTP attempt decrement, rate-limit Retry-After, and logout reset", async () => {
  const auth = await authenticatedAuth();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "UNSUPPORTED_SCHOOL_DOMAIN", message: "raw" } }), { status: 400 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "raw" } }), {
        status: 429,
        headers: { "Retry-After": "45" },
      }),
    )
    .mockResolvedValueOnce(new Response(JSON.stringify({ challenge }), { status: 202 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "OTP_INVALID", message: "raw" } }), { status: 400 }),
    );

  const repo = createSchoolVerificationRepository("https://api.example.invalid", auth, fetcher as unknown as typeof fetch);
  const model = createSchoolVerificationModel(repo, auth, undefined, () => now);

  model.setEmail("student@gmail.com");
  expect(await model.requestChallenge()).toBe(false);
  expect(model.getSnapshot().errorCode).toBe("UNSUPPORTED_SCHOOL_DOMAIN");

  model.setEmail("sv@gm.uit.edu.vn");
  expect(await model.requestChallenge()).toBe(false);
  expect(model.getSnapshot().errorCode).toBe("RATE_LIMITED");
  expect(model.getSnapshot().retryUntil).toBe(now + 45_000);

  expect(await model.requestChallenge()).toBe(true);
  model.setOtp("000000");
  expect(await model.verifyOtp()).toBe(false);
  expect(model.getSnapshot().errorCode).toBe("OTP_INVALID");
  expect(model.getSnapshot().challenge?.attemptsRemaining).toBe(4);

  await auth.endSession();
  expect(model.getSnapshot().step).toBe("email");
  expect(model.getSnapshot().challenge).toBeNull();
  model.dispose();
});
