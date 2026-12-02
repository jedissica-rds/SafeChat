import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GroupRegisterDto } from './dtos/group-register-dto';

const memberSelect = { id: true, username: true, name: true, publicKey: true } as const;

export const MAX_GROUP_MEMBERS = 100;

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(currentUserId: string, dto: GroupRegisterDto) {
    const usernames = [...new Set(dto.users)];

    const others = await this.prisma.user.findMany({
      where: { username: { in: usernames } },
      select: { id: true, username: true },
    });

    if (others.length !== usernames.length) {
      const found = new Set(others.map((u) => u.username));
      const missing = usernames.filter((u) => !found.has(u));
      throw new NotFoundException({
        status: 'error',
        code: 'USER_NOT_FOUND',
        message: `User(s) not found: ${missing.join(', ')}`,
      });
    }

    const userIds = [...new Set([currentUserId, ...others.map((u) => u.id)])];

    if (userIds.length < 2) {
      throw new BadRequestException({
        status: 'error',
        code: 'GROUP_INVALID',
        message: 'A group needs at least 2 members',
      });
    }

    if (userIds.length > MAX_GROUP_MEMBERS) {
      throw new BadRequestException({
        status: 'error',
        code: 'GROUP_INVALID',
        message: `A group can have at most ${MAX_GROUP_MEMBERS} members`,
      });
    }

    const group = await this.prisma.group.create({
      data: {
        name: dto.name,
        users: { connect: userIds.map((id) => ({ id })) },
      },
      include: { users: { select: memberSelect } },
    });

    return {
      status: 'ok',
      code: 'GROUP_READY',
      message: 'Group ready',
      data: this.toResponse(group),
    };
  }

  async list(currentUserId: string) {
    const groups = await this.prisma.group.findMany({
      where: { users: { some: { id: currentUserId } } },
      include: { users: { select: memberSelect } },
      orderBy: { createdAt: 'desc' },
    });

    return {
      status: 'ok',
      code: 'GROUPS_LISTED',
      message: 'Groups retrieved',
      data: groups.map((g) => this.toResponse(g)),
    };
  }

  private toResponse(group: {
    id: string;
    name: string;
    createdAt: Date;
    users: { id: string; username: string; name: string; publicKey: string }[];
  }) {
    return {
      id: group.id,
      name: group.name,
      createdAt: group.createdAt,
      members: group.users,
    };
  }
}