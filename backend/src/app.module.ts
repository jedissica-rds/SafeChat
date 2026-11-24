import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from 'prisma/prisma.module';
import { DatabaseController } from './database/database.controller';
import { UsersModule } from './users/user.module';
import { ChatsModule } from './chats/chat.module';
import { MessagesModule } from './messages/messages.module';
import { ConfigModule } from '@nestjs/config';
import { GroupsModule } from './groups/group.module';

@Module({
 imports: [ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: '../.env',
}), PrismaModule, UsersModule, ChatsModule, MessagesModule, GroupsModule],
 
  controllers: [],
  providers: [AppService],
})
export class AppModule {}