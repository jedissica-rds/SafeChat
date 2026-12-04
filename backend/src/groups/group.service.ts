
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import { GroupRegisterDto } from './dtos/group-register-dto';
import { GroupUpdateDto } from './dtos/group-update-dto';
import { GroupAddMembersDto } from './dtos/group-add-members-dto';

import { CloudinaryService } from './cloudinary.service';

const memberSelect = {
  id: true,
  username: true,
  name: true,
  publicKey: true,
  signingPublicKey: true,
} as const;

export const MAX_GROUP_MEMBERS = 100;

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinaryService: CloudinaryService,
  ) { }

  async create(
    currentUserId: string,
    dto: GroupRegisterDto,
  ) {
    const usernames = [
      ...new Set(dto.users),
    ];

    const others = await this.prisma.user.findMany({
      where: {
        username: {
          in: usernames,
        },
      },
      select: {
        id: true,
        username: true,
      },
    });

    if (others.length !== usernames.length) {
      const found = new Set(
        others.map((user) => user.username),
      );

      const missing = usernames.filter(
        (username) => !found.has(username),
      );

      throw new NotFoundException({
        status: 'error',
        code: 'USER_NOT_FOUND',
        message: `User(s) not found: ${missing.join(', ')}`,
      });
    }

    const userIds = [
      ...new Set([
        currentUserId,
        ...others.map((user) => user.id),
      ]),
    ];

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
        createdById: currentUserId,
        users: {
          connect: userIds.map((id) => ({ id })),
        },
      },
      include: {
        users: {
          select: memberSelect,
        },
      },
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
      where: {
        users: {
          some: {
            id: currentUserId,
          },
        },
      },
      include: {
        users: {
          select: memberSelect,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return {
      status: 'ok',
      code: 'GROUPS_LISTED',
      message: 'Groups retrieved',
      data: groups.map((group) =>
        this.toResponse(group),
      ),
    };
  }

  async update(
    currentUserId: string,
    groupId: string,
    dto: GroupUpdateDto,
  ) {
    await this.assertCreator(
      currentUserId,
      groupId,
    );

    if (
      dto.name === undefined &&
      dto.imageUrl === undefined
    ) {
      throw new BadRequestException(
        'At least one field must be provided.',
      );
    }

    const group = await this.prisma.group.update({
      where: {
        id: groupId,
      },
      data: {
        ...(dto.name !== undefined && {
          name: dto.name,
        }),
        ...(dto.imageUrl !== undefined && {
          imageUrl: dto.imageUrl,
        }),
      },
      include: {
        users: {
          select: memberSelect,
        },
      },
    });

    return {
      status: 'ok',
      code: 'GROUP_UPDATED',
      message: 'Group updated',
      data: this.toResponse(group),
    };
  }

  async uploadImage(
    currentUserId: string,
    groupId: string,
    file: Express.Multer.File,
  ) {
    await this.assertCreator(
      currentUserId,
      groupId,
    );

    if (!file || !file.buffer) {
      throw new BadRequestException(
        'An image file is required.',
      );
    }

    const buffer = file.buffer;

    // Valida a assinatura real do arquivo.
    const isJpeg =
      buffer.subarray(0, 3).equals(
        Buffer.from([0xff, 0xd8, 0xff]),
      );

    const isPng =
      buffer.subarray(0, 8).equals(
        Buffer.from([
          0x89, 0x50, 0x4e, 0x47,
          0x0d, 0x0a, 0x1a, 0x0a,
        ]),
      );

    const isWebp =
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP';

    if (!isJpeg && !isPng && !isWebp) {
      throw new BadRequestException(
        'Invalid image file. Only JPG, PNG and WEBP are allowed.',
      );
    }

    const imageUrl =
      await this.cloudinaryService.uploadGroupImage(buffer);

    const group = await this.prisma.group.update({
      where: {
        id: groupId,
      },
      data: {
        imageUrl,
      },
      include: {
        users: {
          select: memberSelect,
        },
      },
    });

    return {
      status: 'ok',
      code: 'GROUP_IMAGE_UPDATED',
      message: 'Group image updated',
      data: this.toResponse(group),
    };
  }

  async addMembers(
    currentUserId: string,
    groupId: string,
    dto: GroupAddMembersDto,
  ) {
    await this.assertCreator(
      currentUserId,
      groupId,
    );

    const usernames = [
      ...new Set(dto.users),
    ];

    const users = await this.prisma.user.findMany({
      where: {
        username: {
          in: usernames,
        },
      },
      select: {
        id: true,
        username: true,
      },
    });

    if (users.length !== usernames.length) {
      const found = new Set(
        users.map((user) => user.username),
      );

      const missing = usernames.filter(
        (username) => !found.has(username),
      );

      throw new NotFoundException({
        status: 'error',
        code: 'USER_NOT_FOUND',
        message: `User(s) not found: ${missing.join(', ')}`,
      });
    }

    const group = await this.prisma.group.findUnique({
      where: {
        id: groupId,
      },
      include: {
        users: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!group) {
      throw new NotFoundException('Group not found.');
    }

    const currentMemberIds = new Set(
      group.users.map((user) => user.id),
    );

    const newUsers = users.filter(
      (user) => !currentMemberIds.has(user.id),
    );

    if (
      group.users.length + newUsers.length >
      MAX_GROUP_MEMBERS
    ) {
      throw new BadRequestException(
        `A group can have at most ${MAX_GROUP_MEMBERS} members.`,
      );
    }

    const updated = await this.prisma.group.update({
      where: {
        id: groupId,
      },
      data: {
        users: {
          connect: newUsers.map((user) => ({
            id: user.id,
          })),
        },
      },
      include: {
        users: {
          select: memberSelect,
        },
      },
    });

    return {
      status: 'ok',
      code: 'GROUP_MEMBERS_ADDED',
      message: 'Group members added',
      data: this.toResponse(updated),
    };
  }

  async removeMember(
    currentUserId: string,
    groupId: string,
    targetUserId: string,
  ) {
    await this.assertCreator(
      currentUserId,
      groupId,
    );

    if (targetUserId === currentUserId) {
      throw new BadRequestException(
        'The group creator cannot remove themselves.',
      );
    }

    const group = await this.prisma.group.findUnique({
      where: {
        id: groupId,
      },
      include: {
        users: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!group) {
      throw new NotFoundException('Group not found.');
    }

    const isMember = group.users.some(
      (user) => user.id === targetUserId,
    );

    if (!isMember) {
      throw new BadRequestException(
        'User is not a member of this group.',
      );
    }

    const updated = await this.prisma.group.update({
      where: {
        id: groupId,
      },
      data: {
        users: {
          disconnect: {
            id: targetUserId,
          },
        },
      },
      include: {
        users: {
          select: memberSelect,
        },
      },
    });

    return {
      status: 'ok',
      code: 'GROUP_MEMBER_REMOVED',
      message: 'Group member removed',
      data: this.toResponse(updated),
    };
  }

  private async assertCreator(
    currentUserId: string,
    groupId: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: {
        id: groupId,
      },
      select: {
        id: true,
        createdById: true,
      },
    });

    if (!group) {
      throw new NotFoundException('Group not found.');
    }

    if (group.createdById !== currentUserId) {
      throw new ForbiddenException(
        'Only the group creator can manage this group.',
      );
    }

    return group;
  }

  private toResponse(group: {
    id: string;
    name: string;
    imageUrl: string | null;
    createdById: string;
    createdAt: Date;
    users: {
      id: string;
      username: string;
      name: string;
      publicKey: string;
    }[];
  }) {
    return {
      id: group.id,
      name: group.name,
      imageUrl: group.imageUrl,
      createdById: group.createdById,
      createdAt: group.createdAt,
      members: group.users,
    };
  }
}