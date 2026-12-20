import { Module } from "@nestjs/common";
import { DataSource } from "typeorm";
import { UsersService } from "./business/users.service";
import { UsersController } from "./presentation/users.controller";

@Module({
  controllers: [UsersController],
  providers: [
    {
      provide: UsersService,
      inject: [DataSource],
      useFactory: (source: DataSource) => new UsersService(source),
    },
  ],
  exports: [UsersService],
})
export class UsersModule {}
