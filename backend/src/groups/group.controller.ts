
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiConsumes,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request } from 'express';

import { JwtAuthGuard } from '../users/user.module';
import { GroupsService } from './group.service';

import { GroupRegisterDto } from './dtos/group-register-dto';
import { GroupResponseDto } from './dtos/group-response-dto';
import { GroupUpdateDto } from './dtos/group-update-dto';
import { GroupAddMembersDto } from './dtos/group-add-members-dto';

type AuthRequest = Request & {
  user: {
    sub: string;
    username: string;
  };
};

@ApiTags('groups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('groups')
export class GroupsController {
  constructor(
    private readonly groupService: GroupsService,
  ) {}

  @Post()
  @HttpCode(200)
  @ApiResponse({ status: 200, type: GroupResponseDto })
  create(@Req() req: AuthRequest, @Body() dto: GroupRegisterDto) {
    return this.groupService.create(req.user.sub, dto);
  }

  @Get()
  @ApiResponse({ status: 200, type: [GroupResponseDto] })
  list(@Req() req: AuthRequest) {
    return this.groupService.list(req.user.sub);
  }

  @Patch(':id')
  update(
    @Req() req: AuthRequest,
    @Param('id') groupId: string,
    @Body() dto: GroupUpdateDto,
  ) {
    return this.groupService.update(req.user.sub, groupId, dto);
  }

  @Post(':id/image')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/webp',
        ];

        if (!allowedTypes.includes(file.mimetype)) {
          callback(
            new BadRequestException(
              'Only JPG, PNG and WEBP images are allowed.',
            ),
            false,
          );
          return;
        }

        callback(null, true);
      },
    }),
  )
  uploadImage(
    @Req() req: AuthRequest,
    @Param('id') groupId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('An image file is required.');
    }

    return this.groupService.uploadImage(
      req.user.sub,
      groupId,
      file,
    );
  }

  @Post(':id/members')
  addMembers(
    @Req() req: AuthRequest,
    @Param('id') groupId: string,
    @Body() dto: GroupAddMembersDto,
  ) {
    return this.groupService.addMembers(req.user.sub, groupId, dto);
  }

  @Delete(':id/members/:userId')
  @HttpCode(200)
  removeMember(
    @Req() req: AuthRequest,
    @Param('id') groupId: string,
    @Param('userId') targetUserId: string,
  ) {
    return this.groupService.removeMember(
      req.user.sub,
      groupId,
      targetUserId,
    );
  }
}