import { Module } from "@nestjs/common";
import { DataSource } from "typeorm";
import { AnalyticsService } from "./business/analytics.service";
import { AnalyticsController } from "./presentation/analytics.controller";

@Module({
  controllers: [AnalyticsController],
  providers: [
    {
      provide: AnalyticsService,
      inject: [DataSource],
      useFactory: (source: DataSource) => new AnalyticsService(source),
    },
  ],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
