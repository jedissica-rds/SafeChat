// group-update-dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class GroupUpdateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'URL da imagem do grupo. Envie null para remover.',
  })
  @IsOptional()
  @IsUrl()
  @MaxLength(2048)
  imageUrl?: string | null;
}
