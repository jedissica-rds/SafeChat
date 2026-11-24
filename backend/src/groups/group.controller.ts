import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtAuthGuard } from '../users/user.module';
import { ChatRegisterDto } from 'src/chats/dtos/chat-register-dto';
import { GroupsService } from './group.service';
import { GroupRegisterDto } from './dtos/group-register-dto';
import { GroupResponseDto } from './dtos/group-response-dto';

type AuthRequest = Request & { user: { sub: string; username: string } };

@ApiTags('groups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupService: GroupsService) {}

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
}