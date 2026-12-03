// group-response-dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContactDto } from 'src/chats/dtos/chat-response-dto';

export class GroupResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  name: string;

  @ApiProperty()
  createdById: string;

  @ApiPropertyOptional({ nullable: true })
  imageUrl: string | null;

  @ApiProperty({ type: [ContactDto] })
  members: ContactDto[];
}
