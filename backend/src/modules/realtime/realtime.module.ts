import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { RealtimeService } from './realtime.service.js';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeMutationInterceptor } from './realtime.interceptor.js';

@Global()
@Module({
  controllers: [RealtimeController],
  providers: [
    RealtimeService,
    {
      provide: APP_INTERCEPTOR,
      useClass: RealtimeMutationInterceptor,
    },
  ],
  exports: [RealtimeService],
})
export class RealtimeModule {}
