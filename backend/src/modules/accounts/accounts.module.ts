import { Module, type DynamicModule } from "@nestjs/common";
import { getRepositoryToken, TypeOrmModule } from "@nestjs/typeorm";
import { DataSource, type Repository } from "typeorm";
import type { AppConfig } from "../../shared/config/env";
import { SmtpEmailSender } from "../verification/data/smtp-email-sender";
import { Account } from "./business/account.entity";
import { AccountsService } from "./business/accounts.service";
import { RegistrationOtpChallenge } from "./business/registration-otp.entity";
import { RegistrationOtpService } from "./business/registration-otp.service";
import { RegistrationController } from "./presentation/registration.controller";
import { RegistrationOtpController } from "./presentation/registration-otp.controller";

@Module({
  imports: [TypeOrmModule.forFeature([Account])],
  controllers: [RegistrationController],
  providers: [{
    provide: AccountsService,
    inject: [getRepositoryToken(Account)],
    useFactory: (repository: Repository<Account>) => new AccountsService(repository),
  }],
  exports: [AccountsService],
})
export class AccountsModule {
  static register(config: AppConfig): DynamicModule {
    const secret = config.AUTH_RATE_LIMIT_SECRET;
    if (!secret) throw new Error("Configure AUTH_RATE_LIMIT_SECRET before starting accounts");
    const sender = new SmtpEmailSender(config);
    return {
      module: AccountsModule,
      imports: [TypeOrmModule.forFeature([Account, RegistrationOtpChallenge])],
      controllers: [RegistrationController, RegistrationOtpController],
      providers: [
        {
          provide: AccountsService,
          inject: [getRepositoryToken(Account)],
          useFactory: (repository: Repository<Account>) => new AccountsService(repository),
        },
        {
          provide: RegistrationOtpService,
          inject: [DataSource],
          useFactory: (source: DataSource) => new RegistrationOtpService(source, sender, secret),
        },
      ],
      exports: [AccountsService, RegistrationOtpService],
    };
  }
}
