import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBase64,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class RecipientKeyDto {
  @ApiProperty({ description: 'Membro do grupo dono desta chave' })
  @IsUUID()
  userId!: string;

  @ApiProperty({
    description: 'Session key cifrada (RSA-OAEP) com a chave pública do membro',
    example: 'QUJDREVGRw==',
  })
  @IsString()
  @IsBase64()
  @MaxLength(1024)
  wrappedSessionKey!: string;
}

export class SendGroupMessageDto {
  @ApiProperty({
    description: 'message_id gerado no cliente',
    example: '3f2b8c1e-8d7a-4c5b-9a1e-2b7d6f0c1a11',
  })
  @IsUUID()
  id!: string;

  @ApiProperty({ description: 'Grupo da conversa' })
  @IsUUID()
  groupId!: string;

  @ApiProperty({
    description:
      'Uma session key encapsulada por membro atual do grupo (incluindo o remetente)',
    type: [RecipientKeyDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((r: RecipientKeyDto) => r.userId)
  @ValidateNested({ each: true })
  @Type(() => RecipientKeyDto)
  recipients!: RecipientKeyDto[];

  @ApiProperty({ description: 'IV de 16 bytes em Base64', example: 'QUJDREVGR0hJSktMTU5PUA==' })
  @IsString()
  @IsBase64()
  @Length(24, 24)
  @Matches(/^[A-Za-z0-9+/]{22}==$/)
  iv!: string;

  @ApiProperty({ description: 'Salt HKDF de 32 bytes em Base64' })
  @IsString()
  @IsBase64()
  @Length(44, 44)
  @Matches(/^[A-Za-z0-9+/]{43}=$/)
  keyDerivationSalt!: string;

  @ApiProperty({ description: 'Mensagem cifrada (Base64)' })
  @IsString()
  @IsBase64()
  @MaxLength(65536)
  ciphertext!: string;

  @ApiProperty({ description: 'HMAC-SHA256 de 32 bytes em Base64' })
  @IsString()
  @IsBase64()
  @Length(44, 44)
  @Matches(/^[A-Za-z0-9+/]{43}=$/)
  hmac!: string;

  @ApiProperty({
    description: 'Assinatura ECDSA P-256 (r||s, 64 bytes) em Base64',
  })
  @IsString()
  @IsBase64()
  @Length(88, 88)
  @Matches(/^[A-Za-z0-9+/]{86}==$/)
  signature!: string;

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
  @ApiProperty() iv: string;
  @ApiProperty() keyDerivationSalt: string;
  @ApiProperty() ciphertext: string;
  @ApiProperty() hmac: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Assinatura ECDSA P-256 do remetente (null em mensagens antigas)',
  })
  signature: string | null;
  @ApiProperty({
    type: [String],
    description: 'IDs de todos os destinatários (cobertos pelo HMAC e pela assinatura)',
  })
  recipientIds: string[];
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Session key encapsulada para o usuário autenticado',
  })
  wrappedSessionKey: string | null;
  @ApiProperty() seq: number;
  @ApiProperty()@Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) sentAt: Date;
  @ApiProperty({ enum: ['stored', 'delivered', 'read'] }) status: string;
}