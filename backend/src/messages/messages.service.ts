import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MessageStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SendMessageDto } from './dto/send-message-dto';
import { ListMessagesDto } from './dto/list-messages-dto';
import { UpdateStatusDto } from './dto/update-status-dto';
import { ListGroupMessagesDto, SendGroupMessageDto } from './dto/group-messages-dto';

const messageSelect = {
  id: true,
  chatId: true,
  fromId: true,
  toId: true,
  wrappedSessionKeyFrom: true,
  wrappedSessionKeyTo: true,
  iv: true,
  keyDerivationSalt: true,
  ciphertext: true,
  hmac: true,
  signature: true,
  seq: true,
  sentAt: true,
  status: true,
} as const;

const groupMessageSelect = {
  id: true,
  groupId: true,
  fromId: true,
  from: { select: { username: true } },
  iv: true,
  keyDerivationSalt: true,
  ciphertext: true,
  hmac: true,
  signature: true,
  seq: true,
  sentAt: true,
  status: true,
  recipientKeys: { select: { userId: true, wrappedSessionKey: true } },
} as const;

type GroupRow = Prisma.MessageGetPayload<{ select: typeof groupMessageSelect }>;

const rank: Record<MessageStatus, number> = {
  stored: 0,
  delivered: 1,
  read: 2,
};

@Injectable()
export class MessagesService {
  constructor(private readonly prisma: PrismaService) {}

  private async getChatForUser(chatId: string, userId: string) {
    const chat = await this.prisma.chat.findUnique({ where: { id: chatId } });
    if (!chat || (chat.userAId !== userId && chat.userBId !== userId)) {
      throw new NotFoundException({
        status: 'error',
        code: 'CHAT_NOT_FOUND',
        message: 'Chat not found',
      });
    }
    return chat;
  }

  private async getGroupForUser(groupId: string, userId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: { users: { select: { id: true } } },
    });
    if (!group || !group.users.some((u) => u.id === userId)) {
      throw new NotFoundException({
        status: 'error',
        code: 'GROUP_NOT_FOUND',
        message: 'Group not found',
      });
    }
    return group;
  }

  private async findDuplicate(id: string, userId: string, chatId: string) {
    const existing = await this.prisma.message.findUnique({
      where: { id },
      select: messageSelect,
    });
    if (!existing) return null;
    if (existing.fromId !== userId || existing.chatId !== chatId) {
      throw new ConflictException({
        status: 'error',
        code: 'MSG_FORMAT_INVALID',
        message: 'message id already in use',
      });
    }
    return {
      status: 'ok',
      code: 'MSG_DUPLICATE',
      message: 'Message already stored',
      data: existing,
    };
  }

  private async findGroupDuplicate(id: string, userId: string, groupId: string) {
    const existing = await this.prisma.message.findUnique({
      where: { id },
      select: groupMessageSelect,
    });
    if (!existing) return null;
    if (existing.fromId !== userId || existing.groupId !== groupId) {
      throw new ConflictException({
        status: 'error',
        code: 'MSG_FORMAT_INVALID',
        message: 'message id already in use',
      });
    }
    return {
      status: 'ok',
      code: 'MSG_DUPLICATE',
      message: 'Message already stored',
      data: this.toGroupMessage(userId, existing),
    };
  }

  private assertRecipientsMatchMembers(
    memberIds: string[],
    recipients: { userId: string }[],
  ) {
    const sent = new Set(recipients.map((r) => r.userId));
    const ok =
      sent.size === recipients.length &&
      sent.size === memberIds.length &&
      memberIds.every((id) => sent.has(id));

    if (!ok) {
      throw new BadRequestException({
        status: 'error',
        code: 'RECIPIENTS_MISMATCH',
        message: 'Recipients must match the current group members',
      });
    }
  }

  private toGroupMessage(userId: string, row: GroupRow) {
    const { from, recipientKeys, ...rest } = row;
    return {
      ...rest,
      fromUsername: from.username,
      recipientIds: recipientKeys.map((r) => r.userId),
      wrappedSessionKey:
        recipientKeys.find((r) => r.userId === userId)?.wrappedSessionKey ?? null,
    };
  }

  async send(userId: string, dto: SendMessageDto) {
    const chat = await this.getChatForUser(dto.chatId, userId);
    const toId = chat.userAId === userId ? chat.userBId : chat.userAId;

    const duplicate = await this.findDuplicate(dto.id, userId, chat.id);
    if (duplicate) return duplicate;

    try {
      const message = await this.prisma.$transaction(async (tx) => {
        const { lastSeq } = await tx.chat.update({
          where: { id: chat.id },
          data: { lastSeq: { increment: 1 } },
          select: { lastSeq: true },
        });

        return tx.message.create({
          data: {
            id: dto.id,
            chatId: chat.id,
            fromId: userId,
            toId,
            wrappedSessionKeyFrom: dto.wrappedSessionKeyFrom,
            wrappedSessionKeyTo: dto.wrappedSessionKeyTo,
            iv: dto.iv,
            keyDerivationSalt: dto.keyDerivationSalt,
            ciphertext: dto.ciphertext,
            hmac: dto.hmac,
            signature: dto.signature,
            seq: lastSeq,
            sentAt: new Date(dto.sentAt),
          },
          select: messageSelect,
        });
      });

      return {
        status: 'ok',
        code: 'MSG_STORED',
        message: 'Message stored',
        data: message,
      };
    } catch (e) {
      // dois envios simultâneos com o mesmo id
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const dup = await this.findDuplicate(dto.id, userId, chat.id);
        if (dup) return dup;
      }
      throw e;
    }
  }

  async list(userId: string, query: ListMessagesDto) {
    await this.getChatForUser(query.chatId, userId);

    const messages = await this.prisma.message.findMany({
      where: { chatId: query.chatId, seq: { gt: query.afterSeq ?? 0 } },
      orderBy: { seq: 'asc' },
      take: query.limit ?? 50,
      select: messageSelect,
    });

    return {
      status: 'ok',
      code: 'MESSAGES_LISTED',
      message: 'Messages retrieved',
      data: messages,
    };
  }

  async updateStatus(userId: string, id: string, dto: UpdateStatusDto) {
    const message = await this.prisma.message.findUnique({
      where: { id },
      select: messageSelect,
    });

    if (!message || message.toId !== userId) {
      throw new NotFoundException({
        status: 'error',
        code: 'MESSAGE_NOT_FOUND',
        message: 'Message not found',
      });
    }

    const code = dto.status === 'read' ? 'MSG_READ' : 'MSG_DELIVERED';

    if (rank[dto.status] <= rank[message.status]) {
      return { status: 'ok', code, message: 'Status unchanged', data: message };
    }

    const updated = await this.prisma.message.update({
      where: { id },
      data: { status: dto.status },
      select: messageSelect,
    });

    return { status: 'ok', code, message: 'Status updated', data: updated };
  }

  async sendGroupMessage(userId: string, dto: SendGroupMessageDto) {
    const group = await this.getGroupForUser(dto.groupId, userId);

    const duplicate = await this.findGroupDuplicate(dto.id, userId, group.id);
    if (duplicate) return duplicate;

    try {
      const message = await this.prisma.$transaction(async (tx) => {
        const { lastSeq } = await tx.group.update({
          where: { id: group.id },
          data: { lastSeq: { increment: 1 } },
          select: { lastSeq: true },
        });

        const current = await tx.group.findUniqueOrThrow({
          where: { id: group.id },
          select: { users: { select: { id: true } } },
        });

        this.assertRecipientsMatchMembers(
          current.users.map((u) => u.id),
          dto.recipients,
        );

        return tx.message.create({
          data: {
            id: dto.id,
            groupId: group.id,
            fromId: userId,
            iv: dto.iv,
            keyDerivationSalt: dto.keyDerivationSalt,
            ciphertext: dto.ciphertext,
            hmac: dto.hmac,
            signature: dto.signature,
            seq: lastSeq,
            sentAt: new Date(dto.sentAt),
            recipientKeys: {
              create: dto.recipients.map((r) => ({
                userId: r.userId,
                wrappedSessionKey: r.wrappedSessionKey,
              })),
            },
          },
          select: groupMessageSelect,
        });
      });

      return {
        status: 'ok',
        code: 'MSG_STORED',
        message: 'Message stored',
        data: this.toGroupMessage(userId, message),
      };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const dup = await this.findGroupDuplicate(dto.id, userId, group.id);
        if (dup) return dup;
      }
      throw e;
    }
  }

  async listGroupMessages(userId: string, query: ListGroupMessagesDto) {
    await this.getGroupForUser(query.groupId, userId);

    const messages = await this.prisma.message.findMany({
      where: {
        groupId: query.groupId,
        seq: { gt: query.afterSeq ?? 0 },
        recipientKeys: { some: { userId } },
      },
      orderBy: { seq: 'asc' },
      take: query.limit ?? 50,
      select: groupMessageSelect,
    });

    return {
      status: 'ok',
      code: 'MESSAGES_LISTED',
      message: 'Messages retrieved',
      data: messages.map((m) => this.toGroupMessage(userId, m)),
    };
  }
}