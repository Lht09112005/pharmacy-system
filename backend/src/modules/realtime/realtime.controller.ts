import { Controller, Get, Sse, type MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
import { RealtimeService } from './realtime.service.js';

@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  @Sse('stream')
  streamEvents(): Observable<MessageEvent> {
    return this.realtimeService.getStream();
  }

  @Get('recent')
  getRecentEvents() {
    return {
      data: this.realtimeService.getRecentEvents(30),
    };
  }
}
