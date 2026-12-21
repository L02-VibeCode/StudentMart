import { Module, type DynamicModule } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AccountsModule } from "./modules/accounts/accounts.module";
import { AuthModule } from "./modules/auth/auth.module";
import { ChatModule } from "./modules/chat/chat.module";
import { VerificationModule } from "./modules/verification/verification.module";
import { HealthController } from "./modules/health/presentation/health.controller";
import { ListingsModule } from "./modules/listings/listings.module";
import { ModerationModule } from "./modules/moderation/moderation.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { UsersModule } from "./modules/users/users.module";
import { AnalyticsModule } from "./modules/analytics/analytics.module";
import type { AppConfig } from "./shared/config/env";
import { databaseOptions } from "./shared/database/database-options";

@Module({ controllers: [HealthController] })
export class AppModule {
  static register(config: AppConfig, connectDatabase = true): DynamicModule {
    return {
      module: AppModule,
      imports: connectDatabase
        ? [
            TypeOrmModule.forRoot({ ...databaseOptions(config), retryAttempts: 1 }),
            AccountsModule.register(config),
            AuthModule.register(config),
            ListingsModule.register(config),
            ChatModule.register(config),
            VerificationModule.register(config),
            ModerationModule.register(config),
            NotificationsModule.register(config),
            UsersModule,
            AnalyticsModule,
          ]
        : [],
    };
  }
}
