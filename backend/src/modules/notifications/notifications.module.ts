import { Module, type DynamicModule } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { AppConfig } from "../../shared/config/env";
import { NotificationService } from "./business/notification.service";
import { NotificationController } from "./presentation/notification.controller";

@Module({})
export class NotificationsModule {
  static register(config: AppConfig): DynamicModule {
    const secret = config.AUTH_RATE_LIMIT_SECRET;
    if (!secret) throw new Error("Configure AUTH_RATE_LIMIT_SECRET before starting notifications");
    return {
      module: NotificationsModule,
      controllers: [NotificationController],
      providers: [{
        provide: NotificationService,
        inject: [DataSource],
        useFactory: (source: DataSource) => new NotificationService(source, secret),
      }],
    };
  }
}
