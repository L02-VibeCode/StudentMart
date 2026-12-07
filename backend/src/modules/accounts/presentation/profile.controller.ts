import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { CurrentActor, PublicRoute, RequireAccess } from "../../auth/presentation/access.decorators";
import type { SessionActor } from "../../auth/business/session-actor";
import { ProfileService } from "../business/profile.service";
import { updateProfileSchema } from "./profile-validation";
import { createSchoolSchema, schoolIdSchema, updateSchoolSchema } from "./catalog-validation";
@Controller("api/v1")
export class ProfileController {
  constructor(@Inject(ProfileService) private readonly profiles: ProfileService) {}
  @Patch("accounts/me")
  async update(@CurrentActor() actor: SessionActor, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header("Cache-Control", "no-store");
    return { account: await this.profiles.update(actor.account.id, updateProfileSchema.parse(body)) };
  }
  @PublicRoute() @Get("catalog/schools")
  async schools() { return { items: await this.profiles.catalog("schools") }; }
  @PublicRoute() @Get("catalog/areas")
  async areas() { return { items: await this.profiles.catalog("areas") }; }
  @Post("admin/catalog/schools")
  @RequireAccess({ kind: "admin" })
  async createSchool(@Body() body: unknown) {
    return { item: await this.profiles.createSchool(createSchoolSchema.parse(body)) };
  }
  @Patch("admin/catalog/schools/:schoolId")
  @RequireAccess({ kind: "admin" })
  async updateSchool(@Param("schoolId") id: unknown, @Body() body: unknown) {
    return { item: await this.profiles.updateSchool(schoolIdSchema.parse(id), updateSchoolSchema.parse(body)) };
  }
  @Delete("admin/catalog/schools/:schoolId")
  @RequireAccess({ kind: "admin" })
  async deleteSchool(@Param("schoolId") id: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.profiles.deleteSchool(schoolIdSchema.parse(id));
    reply.code(204);
  }
}
