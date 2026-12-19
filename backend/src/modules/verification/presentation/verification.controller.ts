import { Body, Controller, Get, HttpCode, Inject, Post } from "@nestjs/common";
import type { SessionActor } from "../../auth/business/session-actor";
import { CurrentActor } from "../../auth/presentation/access.decorators";
import { VerificationService } from "../business/verification.service";
import { challengeSchema, verifySchema } from "./verification-validation";

@Controller("api/v1/me/school-verification")
export class VerificationController {
  constructor(@Inject(VerificationService) private readonly service: VerificationService) {}

  @Get()
  async status(@CurrentActor() actor: SessionActor) {
    return { verification: await this.service.status(actor.account.id) };
  }

  @Post("challenges")
  @HttpCode(202)
  async challenge(@CurrentActor() actor: SessionActor, @Body() body: unknown) {
    const { email } = challengeSchema.parse(body);
    return { challenge: await this.service.challenge(actor.account.id, email) };
  }

  @Post("verify")
  @HttpCode(200)
  async verify(@CurrentActor() actor: SessionActor, @Body() body: unknown) {
    const { challengeId, code } = verifySchema.parse(body);
    return { schoolVerification: await this.service.verify(actor.account.id, challengeId, code) };
  }
}
