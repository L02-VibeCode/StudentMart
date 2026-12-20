import { Controller, Get, Header, Inject, Param } from "@nestjs/common";
import { z } from "zod";
import { PublicRoute } from "../../auth/presentation/access.decorators";
import { UsersService } from "../business/users.service";

const userIdSchema = z.string().uuid();

@Controller("api/v1/users")
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @PublicRoute()
  @Get(":userId")
  @Header("Cache-Control", "no-store")
  async readPublic(@Param("userId") rawId: unknown) {
    const userId = userIdSchema.parse(rawId);
    return { user: await this.users.readPublicProfile(userId) };
  }
}
