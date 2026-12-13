import { MigrationInterface, QueryRunner } from "typeorm";

export class AddChat1796930659840 implements MigrationInterface {
    name = 'AddChat1796930659840'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "Conversation" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "listingId" uuid NOT NULL, "ownerId" uuid NOT NULL, "initiatorId" uuid NOT NULL, "lastSeq" integer NOT NULL DEFAULT '0', "lastMessageAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_Conversation_distinct_members" CHECK ("ownerId" <> "initiatorId"), CONSTRAINT "PK_d85d78217c1fe814df6326f8cdc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_Conversation_listing_initiator" ON "Conversation" ("listingId", "initiatorId") `);
        await queryRunner.query(`CREATE TABLE "ConversationParticipant" ("conversationId" uuid NOT NULL, "accountId" uuid NOT NULL, "role" character varying(16) NOT NULL, "lastReadSeq" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_ConversationParticipant_role" CHECK ("role" IN ('OWNER', 'INITIATOR')), CONSTRAINT "PK_28f77d3955be42bb2b834d59742" PRIMARY KEY ("conversationId", "accountId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ConversationParticipant_account" ON "ConversationParticipant" ("accountId") `);
        await queryRunner.query(`CREATE TABLE "ChatMessage" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "conversationId" uuid NOT NULL, "seq" integer NOT NULL, "senderId" uuid NOT NULL, "text" character varying(2000) NOT NULL, "clientMessageId" uuid NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2d2bc310daa393ef9cedf6887c3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ChatMessage_sender_client" ON "ChatMessage" ("conversationId", "senderId", "clientMessageId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ChatMessage_conversation_seq" ON "ChatMessage" ("conversationId", "seq") `);
        await queryRunner.query(`ALTER TABLE "Conversation" ADD CONSTRAINT "FK_1354a2b089df4aa63f3266a0e30" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "Conversation" ADD CONSTRAINT "FK_ab80f0fae0f4c7d017576616da9" FOREIGN KEY ("ownerId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "Conversation" ADD CONSTRAINT "FK_1c2652801c3fa882899fd943a66" FOREIGN KEY ("initiatorId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ConversationParticipant" ADD CONSTRAINT "FK_589e33ead0bd286465ecc05318f" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ConversationParticipant" ADD CONSTRAINT "FK_9b79a23dc0e4f46292a083bcbb6" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ChatMessage" ADD CONSTRAINT "FK_f801412ba7c6b6ca07902b8a59c" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ChatMessage" ADD CONSTRAINT "FK_6f412b19fd595eee54e3d5c3d6a" FOREIGN KEY ("senderId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ChatMessage" DROP CONSTRAINT "FK_6f412b19fd595eee54e3d5c3d6a"`);
        await queryRunner.query(`ALTER TABLE "ChatMessage" DROP CONSTRAINT "FK_f801412ba7c6b6ca07902b8a59c"`);
        await queryRunner.query(`ALTER TABLE "ConversationParticipant" DROP CONSTRAINT "FK_9b79a23dc0e4f46292a083bcbb6"`);
        await queryRunner.query(`ALTER TABLE "ConversationParticipant" DROP CONSTRAINT "FK_589e33ead0bd286465ecc05318f"`);
        await queryRunner.query(`ALTER TABLE "Conversation" DROP CONSTRAINT "FK_1c2652801c3fa882899fd943a66"`);
        await queryRunner.query(`ALTER TABLE "Conversation" DROP CONSTRAINT "FK_ab80f0fae0f4c7d017576616da9"`);
        await queryRunner.query(`ALTER TABLE "Conversation" DROP CONSTRAINT "FK_1354a2b089df4aa63f3266a0e30"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_ChatMessage_conversation_seq"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_ChatMessage_sender_client"`);
        await queryRunner.query(`DROP TABLE "ChatMessage"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ConversationParticipant_account"`);
        await queryRunner.query(`DROP TABLE "ConversationParticipant"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_Conversation_listing_initiator"`);
        await queryRunner.query(`DROP TABLE "Conversation"`);
    }

}
