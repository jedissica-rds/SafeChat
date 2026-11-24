import { ApiProperty } from '@nestjs/swagger';
import { ContactDto } from 'src/chats/dtos/chat-response-dto';

export class GroupResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() createdAt: Date;
  @ApiProperty() name: string;
  @ApiProperty({ type: [ContactDto] }) members: ContactDto[];
}