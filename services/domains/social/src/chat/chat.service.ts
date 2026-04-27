import { Injectable } from '@nestjs/common';

@Injectable()
export class ChatService {
  getStatus() {
    return {
      domain: 'chat',
      status: 'active',
      service: 'social',
      timestamp: new Date().toISOString(),
    };
  }
}
