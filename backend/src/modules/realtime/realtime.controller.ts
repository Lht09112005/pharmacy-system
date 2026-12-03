import {
  Controller,
  Get,
  Req,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RealtimeService } from './realtime.service.js';

@Controller('realtime')
@UseGuards(JwtAuthGuard)
export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  private token(request: Request): string {
    const bearer =
      request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    return bearer ?? request.cookies?.access_token ?? '';
  }

  @Sse('stream')
  async streamEvents(
    @Req() request: Request,
  ): Promise<Observable<MessageEvent>> {
    const token = this.token(request);
    await this.realtimeService.authenticate(token);
    return this.realtimeService.getStream(token);
  }

  @Get('recent')
  async getRecentEvents(@Req() request: Request) {
    return this.realtimeService.getSnapshot(this.token(request));
  }
}
