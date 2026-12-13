import { Body, Controller, Get, Inject, Post } from "@nestjs/common";
import { z } from "zod";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import { CurrentActor } from "../auth/presentation/access.decorators";
import type { SessionActor } from "../auth/business/session-actor";
import { SchoolVerificationService } from "./school-verification.service";
@Controller("api/v1/accounts/me/school-verification")
@ApiTags("School verification") @ApiBearerAuth("bearerSession")
export class SchoolVerificationController {
  constructor(@Inject(SchoolVerificationService) private readonly verification: SchoolVerificationService) {}
  @Get("schools") schools() { return this.verification.schools(); }
  @Post("request")
  @ApiBody({ schema: { type: "object", additionalProperties: false, required: ["schoolId", "email"], properties: { schoolId: { type: "string", format: "uuid" }, email: { type: "string", format: "email", maxLength: 254 } } } })
  request(@CurrentActor() actor: SessionActor, @Body() input: unknown) {
    const { schoolId, email } = z.strictObject({ schoolId: z.string().uuid(), email: z.string().trim().toLowerCase().email().max(254) }).parse(input);
    return this.verification.request(actor.account.id, schoolId, email);
  }
  @Post("confirm")
  @ApiBody({ schema: { type: "object", additionalProperties: false, required: ["code"], properties: { code: { type: "string", pattern: "^[0-9]{6}$" } } } })
  confirm(@CurrentActor() actor: SessionActor, @Body() input: unknown) {
    return this.verification.confirm(actor.account.id, z.strictObject({ code: z.string().regex(/^\d{6}$/) }).parse(input).code);
  }
}
