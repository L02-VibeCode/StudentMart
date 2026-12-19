import {LISTING_MEDIA_STORAGE,type ListingMediaStorage} from "../../src/modules/listings/business/listing-media-storage";
import "reflect-metadata";
import { Global, Module, type DynamicModule } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { DataSource } from "typeorm";
import { AuthModule } from "../../src/modules/auth/auth.module";
import { ListingsModule } from "../../src/modules/listings/listings.module";
import { ModerationModule } from "../../src/modules/moderation/moderation.module";
import { ChatModule } from "../../src/modules/chat/chat.module";
import { VerificationModule } from "../../src/modules/verification/verification.module";
import { EMAIL_SENDER, type EmailSender } from "../../src/modules/verification/business/email-sender";
import { NotificationsModule } from "../../src/modules/notifications/notifications.module";
import { CHAT_INTERACTION_POLICY, MESSAGE_SENT_HOOKS, type ChatInteractionPolicy, type MessageSentHook } from "../../src/modules/chat/business/chat-ports";
import { loadConfig } from "../../src/shared/config/env";
import { configureHttp } from "../../src/shared/http/configure-http";
import { configureApiDocs } from "../../src/shared/http/api-docs";
import { AVATAR_STORAGE, type AvatarStorage } from "../../src/modules/accounts/business/avatar-storage";
import { LOGOUT_CLEANUP_HOOKS, type LogoutCleanupHook } from "../../src/modules/auth/business/logout-cleanup";

class TestDataSourceModule {
  static register(source: DataSource): DynamicModule {
    return {
      module: TestDataSourceModule,
      global: true,
      providers: [{ provide: DataSource, useValue: source }],
      exports: [DataSource],
    };
  }
}
Module({})(TestDataSourceModule);
Global()(TestDataSourceModule);

export async function authApp(source: DataSource, hooks: LogoutCleanupHook[] = [], avatarStorage?: AvatarStorage, listingMediaStorage?: ListingMediaStorage, chat: { policy?: ChatInteractionPolicy; messageHooks?: MessageSentHook[]; emailSender?: EmailSender } = {}, logStream?: { write(line: string): void }): Promise<NestFastifyApplication> {
  const config = loadConfig({ NODE_ENV: "test", AUTH_RATE_LIMIT_SECRET: "test-secret-not-for-deployment-123456" });
  const builder = Test.createTestingModule({
    imports: [TestDataSourceModule.register(source), AuthModule.register(config), ListingsModule.register(config), ChatModule.register(config), VerificationModule.register(config), ModerationModule.register(config), NotificationsModule.register(config)],
  }).overrideProvider(LOGOUT_CLEANUP_HOOKS).useValue(hooks);
  if (avatarStorage) builder.overrideProvider(AVATAR_STORAGE).useValue(avatarStorage);
  if(listingMediaStorage)builder.overrideProvider(LISTING_MEDIA_STORAGE).useValue(listingMediaStorage);
  if (chat.policy) builder.overrideProvider(CHAT_INTERACTION_POLICY).useValue(chat.policy);
  if (chat.messageHooks) builder.overrideProvider(MESSAGE_SENT_HOOKS).useValue(chat.messageHooks);
  if (chat.emailSender) builder.overrideProvider(EMAIL_SENDER).useValue(chat.emailSender);
  const module = await builder.compile();
  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter({
    requestIdHeader: false, bodyLimit: 16384, logger: logStream ? { stream: logStream } : false,
  }), { logger: false });
  configureHttp(app);
  configureApiDocs(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}
