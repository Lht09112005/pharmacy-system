import {
  ConflictException,
  Injectable,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common';
import { Observable, concatMap, catchError } from 'rxjs';
import type { Request } from 'express';
import { RealtimeService, type RealtimeDomain } from './realtime.service.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';

const DOMAINS: Record<string, RealtimeDomain> = {
  sales: 'SALES',
  'goods-receipts': 'GOODS_RECEIPTS',
  stocktakes: 'STOCKTAKES',
  medicines: 'MEDICINES',
  inventory: 'INVENTORY',
  customers: 'CUSTOMERS',
  suppliers: 'SUPPLIERS',
  users: 'USERS',
  prescriptions: 'PRESCRIPTIONS',
  auth: 'PROFILE',
};

@Injectable()
export class RealtimeMutationInterceptor implements NestInterceptor {
  constructor(private readonly realtime: RealtimeService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method) || !request.user)
      return next.handle();
    const parts = (request.originalUrl || request.url)
      .split('?')[0]
      .replace(/^\/api\/v1\//, '')
      .split('/');
    const domain = DOMAINS[parts[0]];
    if (!domain || (domain === 'PROFILE' && parts[1] !== 'profile'))
      return next.handle();
    const entityId = Number(parts[1]) || undefined;
    const action = parts[2] ?? request.method.toLowerCase();
    // Capture ownership before approval handlers remove the request.
    const medicineRequesterId =
      domain === 'MEDICINES' &&
      entityId &&
      ['approve-status', 'reject-status'].includes(action)
        ? this.realtime.getMedicineRequester(entityId)
        : undefined;
    const actor = request.user;
    return next.handle().pipe(
      catchError(async (error: unknown) => {
        // This existing workflow commits KIEM_TRA_LAI before reporting a stale-stock conflict.
        if (
          domain === 'STOCKTAKES' &&
          action === 'approve' &&
          error instanceof ConflictException &&
          (error.getResponse() as { code?: string }).code === 'STOCKTAKE_STALE'
        ) {
          await this.realtime.publish({
            domain,
            action: 'request-recheck',
            entityId,
            actor,
          });
        }
        throw error;
      }),
      concatMap(async (response: unknown) => {
        const data = (
          response as {
            data?: { id?: number; stocktakeId?: number; mode?: string };
          } | null
        )?.data;
        if (
          domain === 'INVENTORY' &&
          data?.stocktakeId &&
          data.mode === 'PENDING_APPROVAL'
        ) {
          await this.realtime.publish({
            domain: 'STOCKTAKES',
            action: 'submit',
            entityId: data.stocktakeId,
            actor,
          });
          return response;
        }
        await this.realtime.publish({
          domain,
          action,
          entityId: entityId ?? data?.id,
          actor,
          medicineRequesterId,
        });
        return response;
      }),
    );
  }
}
