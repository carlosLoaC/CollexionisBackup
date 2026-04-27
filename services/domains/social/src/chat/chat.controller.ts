import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ChatService } from './chat.service';

@ApiTags('Chat')
@Controller('social/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('status')
  @ApiOperation({ summary: 'Chat domain status' })
  @ApiResponse({ status: 200, description: 'Chat domain is active' })
  getStatus() {
    return this.chatService.getStatus();
  }
}
