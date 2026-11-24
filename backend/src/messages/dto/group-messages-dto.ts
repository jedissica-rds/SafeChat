
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';

export class SendGroupMessageDto {
  @ApiProperty({ description: 'message_id generated on the client', example: '3f2b8c1e-8d7a-4c5b-9a1e-2b7d6f0c1a11' })
  @IsUUID()
  id!: string;

  @ApiProperty({ description: 'Group of the conversation' })
  @IsUUID()
  groupId!: string;

  @ApiProperty({ description: 'Message content', example: 'Hello everyone!' })
  @IsString()
  @MaxLength(65536)
  ciphertext!: string;

  @ApiProperty({ example: '2026-10-20T22:30:00.000Z' })
  @IsISO8601()
  sentAt!: string;
}

export class ListGroupMessagesDto {
  @ApiProperty()
  @IsUUID()
  groupId!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  afterSeq?: number;

  @ApiProperty({ required: false, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class GroupMessageResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() groupId: string;
  @ApiProperty() fromId: string;
  @ApiProperty() fromUsername: string;
  @ApiProperty() ciphertext: string;
  @ApiProperty() seq: number;
  @ApiProperty() sentAt: Date;
  @ApiProperty({ enum: ['stored', 'delivered', 'read'] }) status: string;
}