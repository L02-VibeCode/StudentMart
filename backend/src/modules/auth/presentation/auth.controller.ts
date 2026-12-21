import { Body, Controller, Get, Headers, HttpCode, Inject, Post, Req, Res } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AuthService } from "../business/auth.service";
import { PasswordService } from "../business/password.service";
import { CurrentActor, PublicRoute } from "./access.decorators";
import type { SessionActor } from "../business/session-actor";

@Controller("api/v1")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
  ) {}
  @Post("auth/login") @HttpCode(200)
  @PublicRoute()
  login(@Body() input: unknown, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return this.auth.login(input, request.ip);
  }
  @Get("accounts/me")
  me(@CurrentActor() actor: SessionActor, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return { account: actor.account };
  }
  @Post("auth/logout") @HttpCode(204)
  @PublicRoute()
  async logout(@Headers("authorization") authorization: string | undefined, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    await this.auth.logout(authorization);
  }
  @Post("auth/password-reset/challenges") @HttpCode(200)
  @PublicRoute()
  requestPasswordReset(@Body() input: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return this.passwords.requestResetChallenge(input);
  }
  @Post("auth/password-reset/confirm") @HttpCode(200)
  @PublicRoute()
  confirmPasswordReset(@Body() input: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return this.passwords.confirmReset(input);
  }
  @Post("auth/change-password") @HttpCode(200)
  changePassword(@CurrentActor() actor: SessionActor, @Body() input: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return this.passwords.changePassword(actor, input);
  }
}
