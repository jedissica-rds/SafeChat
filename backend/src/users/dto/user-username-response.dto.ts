import { ApiProperty } from '@nestjs/swagger';

export class UserResponseDto {
  @ApiProperty({
    example: 'cd2798e7-c61b-47ec-9ef3-1053d0f4499e',
    description:
      'Unique user identifier. O cliente deve comparar com o fromId da mensagem antes de confiar na chave de assinatura.',
  })
  id!: string;

  @ApiProperty({ example: 'John Doe' })
  name!: string;

  @ApiProperty({ example: 'johndoe' })
  username!: string;

  @ApiProperty({ description: 'RSA public key (base64)' })
  publicKey!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'ECDSA P-256 public key (base64, SPKI) usada para verificar assinaturas de mensagens',
  })
  signingPublicKey!: string | null;
}