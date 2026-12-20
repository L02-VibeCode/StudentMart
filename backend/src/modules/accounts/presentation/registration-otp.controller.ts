import { Body, Controller, HttpCode, Inject, Post, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { PublicRoute } from "../../auth/presentation/access.decorators";
import { RegistrationOtpService, type VerifiedRegistrationAccount } from "../business/registration-otp.service";

function registeredAccountDto(account: VerifiedRegistrationAccount) {
  return {
    account: {
      id: account.id,
      email: account.email,
      displayName: account.displayName,
      role: account.role,
      avatarUrl: null,
      declaredSchool: account.verifiedSchool,
      area: null,
      bio: null,
      schoolVerification:
        account.verifiedSchool && account.verifiedAt
          ? {
              status: "VERIFIED",
              school: account.verifiedSchool,
              verifiedAt: account.verifiedAt.toISOString(),
            }
          : { status: "UNVERIFIED", school: null, verifiedAt: null },
      createdAt: account.createdAt.toISOString(),
      updatedAt: account.updatedAt.toISOString(),
    },
  };
}

@Controller("api/v1/auth")
export class RegistrationOtpController {
  constructor(
    @Inject(RegistrationOtpService) private readonly registrationOtp: RegistrationOtpService,
  ) {}

  @Post("register/challenges")
  @PublicRoute()
  @HttpCode(201)
  async requestOtp(
    @Body() input: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("Cache-Control", "no-store");
    return this.registrationOtp.requestChallenge(input);
  }

  @Post("register/verify")
  @PublicRoute()
  @HttpCode(201)
  async verifyOtp(
    @Body() input: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    reply.header("Cache-Control", "no-store");
    const account = await this.registrationOtp.verifyChallenge(input);
    return registeredAccountDto(account);
  }
}
