import {Listing,ListingImage,ListingCategory,ListingMutation} from "../../modules/listings/business/listing.entity";
import {ListingMedia} from "../../modules/listings/business/listing-media.entity";
import { ChatMessage, Conversation, ConversationParticipant } from "../../modules/chat/business/conversation.entity";
import { AccountBlock, Report } from "../../modules/moderation/business/moderation.entity";
import { Notification } from "../../modules/notifications/business/notification.entity";
import { DevicePushToken } from "../../modules/notifications/business/device-push-token.entity";
import { NotificationPreference } from "../../modules/notifications/business/notification-preference.entity";
import { AnalyticsEvent } from "../../modules/analytics/business/analytics-event.entity";
import { join } from "node:path";
import type { DataSourceOptions } from "typeorm";
import { Account } from "../../modules/accounts/business/account.entity";
import { AvatarCleanup } from "../../modules/accounts/business/avatar-cleanup.entity";
import { RegistrationOtpChallenge } from "../../modules/accounts/business/registration-otp.entity";
import { School, Area } from "../../modules/accounts/business/catalog.entity";
import { AuthSession } from "../../modules/auth/business/auth-session.entity";
import { PasswordResetOtpChallenge } from "../../modules/auth/business/password-reset-otp.entity";
import { SchoolEmailDomain, SchoolEmailOtp, SchoolEmailVerification } from "../../modules/verification/business/school-email.entity";
import type { AppConfig } from "../config/env";

export function databaseOptions(config: AppConfig): DataSourceOptions {
  if (!config.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to connect to PostgreSQL");
  }
  return {
    type: "postgres",
    url: config.DATABASE_URL,
    entities: [Listing,ListingImage,ListingCategory,ListingMutation,ListingMedia, Account, RegistrationOtpChallenge, AuthSession, PasswordResetOtpChallenge, School, Area, AvatarCleanup, Conversation, ConversationParticipant, ChatMessage, AccountBlock, Report, Notification, DevicePushToken, NotificationPreference, AnalyticsEvent,
      SchoolEmailDomain, SchoolEmailOtp, SchoolEmailVerification],
    migrations: [join(__dirname, "migrations", "*.js")],
    migrationsTableName: "typeorm_migrations",
    synchronize: false,
    migrationsRun: false,
    logging: false,
    uuidExtension: "pgcrypto",
    installExtensions: false,
    connectTimeoutMS: 10000,
    extra: { max: 10, connectionTimeoutMillis: 10000 },
  };
}
