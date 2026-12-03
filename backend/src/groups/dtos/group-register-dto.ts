// group-register-dto.ts
import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class GroupRegisterDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiProperty({
    type: [String],
    description:
      'Usernames dos outros membros. O usuário autenticado é adicionado automaticamente.',
  })
  @IsArray()
  @ArrayMinSize(1)
  // 99 + o criador = 100, o mesmo limite de destinatários por mensagem de grupo
  @ArrayMaxSize(99)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(30, { each: true })
  users: string[];
}