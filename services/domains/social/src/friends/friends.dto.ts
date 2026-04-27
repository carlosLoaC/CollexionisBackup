import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsUUID } from 'class-validator';

export class SendFriendRequestDto {
  @ApiProperty({ description: 'Target actor ID to send friend request to' })
  @IsUUID()
  @IsNotEmpty()
  toActorId: string;
}

export class RespondFriendRequestDto {
  @ApiProperty({ enum: ['ACCEPTED', 'REJECTED'] })
  @IsIn(['ACCEPTED', 'REJECTED'])
  status: 'ACCEPTED' | 'REJECTED';
}

export class BlockUserDto {
  @ApiProperty({ description: 'Target actor ID to block' })
  @IsUUID()
  @IsNotEmpty()
  toActorId: string;
}

export class FollowActorDto {
  @ApiProperty({ description: 'Actor ID to follow' })
  @IsUUID()
  @IsNotEmpty()
  followingActorId: string;
}
