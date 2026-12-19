import { Module, type DynamicModule } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { AppConfig } from "../../shared/config/env";
import { ModerationService } from "./business/moderation.service";
import { ModerationController } from "./presentation/moderation.controller";

@Module({})
export class ModerationModule {
  static register(config: AppConfig): DynamicModule {
    const secret = config.AUTH_RATE_LIMIT_SECRET;
    if (!secret) throw new Error("Configure AUTH_RATE_LIMIT_SECRET before starting moderation");
    return {
      module: ModerationModule,
      controllers: [ModerationController],
      providers: [
        {
          provide: ModerationService,
          inject: [DataSource],
          useFactory: (source: DataSource) => new ModerationService(source, secret),
        },
      ],
    };
  }
}
