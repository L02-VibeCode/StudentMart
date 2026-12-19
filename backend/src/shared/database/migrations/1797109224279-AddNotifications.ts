import { MigrationInterface, QueryRunner } from "typeorm";

export class AddNotifications1797109224279 implements MigrationInterface {
    name = 'AddNotifications1797109224279'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "Notification" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "recipientId" uuid NOT NULL, "type" character varying(32) NOT NULL, "category" character varying(16) NOT NULL, "conversationId" uuid NOT NULL, "messageId" uuid NOT NULL, "listingId" uuid NOT NULL, "actorId" uuid NOT NULL, "seq" integer NOT NULL, "readAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "CHK_Notification_distinct_members" CHECK ("actorId" <> "recipientId"), CONSTRAINT "CHK_Notification_seq" CHECK ("seq" >= 1), CONSTRAINT "CHK_Notification_message_category" CHECK ("type" <> 'NEW_MESSAGE' OR "category" = 'MESSAGE'), CONSTRAINT "CHK_Notification_category" CHECK ("category" IN ('MESSAGE', 'LISTING', 'ACCOUNT')), CONSTRAINT "CHK_Notification_type" CHECK ("type" IN ('NEW_MESSAGE')), CONSTRAINT "PK_da18f6446b6fea585f01d03f56c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_Notification_unread" ON "Notification" ("recipientId") WHERE "readAt" IS NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_Notification_recipient_page" ON "Notification" ("recipientId", "createdAt" DESC, "id" DESC)`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_Notification_recipient_message" ON "Notification" ("recipientId", "messageId") `);
        await queryRunner.query(`ALTER TABLE "Notification" ADD CONSTRAINT "FK_e32ec4edc4d7890facfb6a793d7" FOREIGN KEY ("conversationId", "recipientId") REFERENCES "ConversationParticipant"("conversationId","accountId") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "Notification" ADD CONSTRAINT "FK_8903c773fae2a8c098b35703761" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT "FK_8903c773fae2a8c098b35703761"`);
        await queryRunner.query(`ALTER TABLE "Notification" DROP CONSTRAINT "FK_e32ec4edc4d7890facfb6a793d7"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_Notification_recipient_message"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_Notification_recipient_page"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_Notification_unread"`);
        await queryRunner.query(`DROP TABLE "Notification"`);
    }

}
