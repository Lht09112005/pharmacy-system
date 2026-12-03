import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { RealtimeService } from './realtime.service.js';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeMutationInterceptor } from './realtime.interceptor.js';
import { AuthModule } from '../auth/auth.module.js';
import { MedicinesModule } from '../medicines/medicines.module.js';

@Global()
@Module({
  imports: [AuthModule, MedicinesModule],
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
