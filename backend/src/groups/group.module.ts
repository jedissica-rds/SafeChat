// group.module.ts

import { Module } from '@nestjs/common';
import { GroupsService } from './group.service';
import { GroupsController } from './group.controller';
import { CloudinaryService } from './cloudinary.service';

@Module({
  controllers: [GroupsController],
  providers: [GroupsService, CloudinaryService],
})
export class GroupsModule {}
