import { Module, type DynamicModule } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { AppConfig } from "../../shared/config/env";
import { EMAIL_SENDER, type EmailSender } from "./business/email-sender";
import { VerificationService } from "./business/verification.service";
import { SmtpEmailSender } from "./data/smtp-email-sender";
import { VerificationController } from "./presentation/verification.controller";

@Module({})
export class VerificationModule {
  static register(config: AppConfig): DynamicModule {
    const secret = config.AUTH_RATE_LIMIT_SECRET;
    if (!secret) throw new Error("Configure AUTH_RATE_LIMIT_SECRET before starting verification");
    return {
      module: VerificationModule,
      controllers: [VerificationController],
      providers: [
        { provide: EMAIL_SENDER, useValue: new SmtpEmailSender(config) },
        {
          provide: VerificationService,
          inject: [DataSource, EMAIL_SENDER],
          useFactory: (source: DataSource, sender: EmailSender) => new VerificationService(source, sender, secret),
        },
      ],
    };
  }
}
