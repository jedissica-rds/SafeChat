import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class GroupRegisterDto {
    @ApiProperty()
    @IsNotEmpty()
    @IsString()
    @MaxLength(255)
    name: string;


    @ApiProperty()
    @IsNotEmpty()
    @IsString({ each: true })
    users: string[];

}