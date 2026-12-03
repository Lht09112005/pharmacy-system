import {
  Injectable,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import type { Request } from 'express';
import {
  RealtimeService,
  type RealtimeDomain,
  type RealtimeEventPayload,
} from './realtime.service.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';

function pad4(val: unknown): string {
  const num = Number(val || 0);
  return String(Number.isFinite(num) ? num : 0).padStart(4, '0');
}

function formatVnd(val: unknown): string {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0 ₫';
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
}

@Injectable()
export class RealtimeMutationInterceptor implements NestInterceptor {
  constructor(private readonly realtimeService: RealtimeService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const method = (req.method ?? 'GET').toUpperCase();

    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next.handle();
    }

    const rawUrl = (req.originalUrl || req.url || '').split('?')[0];
    // Không phát sự kiện cho login/logout/health
    if (
      rawUrl.endsWith('/auth/login') ||
      rawUrl.endsWith('/auth/logout') ||
      rawUrl.endsWith('/health')
    ) {
      return next.handle();
    }

    return next.handle().pipe(
      tap((responseBody) => {
        try {
          const built = this.buildEventFromMutation(
            method,
            rawUrl,
            req.user,
            req.body,
            responseBody,
          );
          if (built) {
            this.realtimeService.broadcast(built);
          }
        } catch {
          // Không để lỗi phát thông báo ảnh hưởng tới luồng chính
        }
      }),
    );
  }

  private buildEventFromMutation(
    method: string,
    url: string,
    user: AuthenticatedUser | undefined,
    requestBody: unknown,
    responseBody: unknown,
  ): Omit<RealtimeEventPayload, 'id' | 'timestamp'> | null {
    const path = url.replace(/^\/api\/v1/, '');
    const actorName = user?.fullName || 'Nhân viên';
    const actorId = user?.id ?? null;

    const body =
      requestBody && typeof requestBody === 'object'
        ? (requestBody as Record<string, unknown>)
        : undefined;

    const rec =
      responseBody && typeof responseBody === 'object'
        ? ((responseBody as Record<string, unknown>).data as
            | Record<string, unknown>
            | undefined)
        : undefined;

    // 1. SALES / INVOICES
    // Chỉ phát thông báo khi hóa đơn HOÀN TẤT thu tiền & xuất kho.
    // Tuyệt đối không phát thông báo "Lưu đơn chờ" / "Tạm giữ đơn chờ" sau mỗi đơn hàng.
    if (path.startsWith('/sales')) {
      const invId = rec?.id ?? path.split('/')[2];
      const code = `HĐ-${pad4(invId)}`;
      const total = formatVnd(rec?.totalAmount);
      const custName =
        (rec?.customer as { fullName?: string } | null)?.fullName ??
        'Khách lẻ';
      const itemCount = Array.isArray(rec?.items) ? rec.items.length : 1;

      if (path.endsWith('/confirm') || rec?.status === 'HOAN_TAT') {
        return {
          domain: 'SALES',
          action: 'CONFIRM_SALE',
          title: `${code} • ${custName}`,
          message: `${total} • ${itemCount} mặt hàng`,
          href: `/invoices/${invId}`,
          tone: 'success',
          actorId,
          actorName,
        };
      }
      return null;
    }

    // 2. GOODS RECEIPTS
    if (path.startsWith('/goods-receipts')) {
      const grId = rec?.id ?? path.split('/')[2];
      const code = `PN${pad4(grId)}`;
      const total = formatVnd(rec?.totalAmount);
      const supName =
        (rec?.supplier as { name?: string } | null)?.name ?? 'Nhà cung cấp';
      const itemCount = Array.isArray(rec?.items) ? rec.items.length : 1;

      if (path.endsWith('/confirm')) {
        return {
          domain: 'GOODS_RECEIPTS',
          action: 'CONFIRM_RECEIPT',
          title: `Đã nhập kho ${code}`,
          message: `${total} • ${itemCount} lô • ${supName}`,
          href: `/goods-receipts/${grId}`,
          tone: 'success',
          actorId,
          actorName,
        };
      }
      if (path.endsWith('/cancel')) {
        return {
          domain: 'GOODS_RECEIPTS',
          action: 'CANCEL_RECEIPT',
          title: `Hủy phiếu nhập ${code}`,
          message: `${actorName} • ${supName}`,
          href: `/goods-receipts/${grId}`,
          tone: 'warning',
          actorId,
          actorName,
        };
      }
      if (method === 'POST') {
        return {
          domain: 'GOODS_RECEIPTS',
          action: 'CREATE_RECEIPT',
          title: `Duyệt nhập kho ${code}`,
          message: `${total} • ${itemCount} lô • ${supName}`,
          href: `/goods-receipts/${grId}`,
          tone: 'warning',
          actorId,
          actorName,
        };
      }
      return {
        domain: 'GOODS_RECEIPTS',
        action: 'UPDATE_RECEIPT',
        title: `Cập nhật ${code}`,
        message: `${actorName} • ${supName}`,
        href: `/goods-receipts/${grId}`,
        tone: 'info',
        actorId,
        actorName,
      };
    }

    // 3. STOCKTAKES
    if (path.startsWith('/stocktakes')) {
      const stId = rec?.id ?? path.split('/')[2];
      const code = `KK${pad4(stId)}`;
      const itemCount = Array.isArray(rec?.items) ? rec.items.length : 0;

      if (path.endsWith('/approve')) {
        return {
          domain: 'STOCKTAKES',
          action: 'APPROVE_STOCKTAKE',
          title: `Đã cân bằng kho ${code}`,
          message: `${actorName} • ${itemCount} lô thuốc`,
          href: `/stocktakes/${stId}`,
          tone: 'success',
          actorId,
          actorName,
        };
      }
      if (path.endsWith('/submit')) {
        return {
          domain: 'STOCKTAKES',
          action: 'SUBMIT_STOCKTAKE',
          title: `Duyệt kiểm kho ${code}`,
          message: `${actorName} • ${itemCount} lô thuốc`,
          href: `/stocktakes/${stId}`,
          tone: 'warning',
          actorId,
          actorName,
        };
      }
      if (path.endsWith('/request-recheck')) {
        return {
          domain: 'STOCKTAKES',
          action: 'RECHECK_STOCKTAKE',
          title: `Đếm lại kiểm kho ${code}`,
          message: `${actorName} • ${itemCount} lô thuốc`,
          href: `/stocktakes/${stId}`,
          tone: 'warning',
          actorId,
          actorName,
        };
      }
      if (method === 'POST') {
        return {
          domain: 'STOCKTAKES',
          action: 'CREATE_STOCKTAKE',
          title: `Tạo phiếu kiểm kê ${code}`,
          message: `${actorName} • ${itemCount} lô thuốc`,
          href: `/stocktakes/${stId}`,
          tone: 'info',
          actorId,
          actorName,
        };
      }
      return {
        domain: 'STOCKTAKES',
        action: 'UPDATE_STOCKTAKE',
        title: `Cập nhật kiểm kê ${code}`,
        message: `${actorName} • ${itemCount} lô thuốc`,
        href: `/stocktakes/${stId}`,
        tone: 'info',
        actorId,
        actorName,
      };
    }

    // 3.5. INVENTORY LOTS (Đưa lô về 0 / Xóa lô)
    if (path.startsWith('/inventory/lots/')) {
      const batchNo =
        typeof rec?.batchNumber === 'string' ? rec.batchNumber : 'Lô thuốc';
      const medName =
        typeof rec?.medicineName === 'string' ? rec.medicineName : 'Thuốc';
      if (path.endsWith('/zero-out')) {
        const isPending = rec?.mode === 'PENDING_APPROVAL';
        const stId = rec?.stocktakeId;
        return {
          domain: 'STOCKTAKES',
          action: isPending ? 'SUBMIT_STOCKTAKE' : 'APPROVE_STOCKTAKE',
          title: isPending
            ? `Duyệt hủy lô ${batchNo}`
            : `Đã đưa lô ${batchNo} về 0`,
          message: `${medName} • ${actorName}`,
          href: stId ? `/stocktakes/${stId}` : '/inventory',
          tone: isPending ? 'warning' : 'success',
          actorId,
          actorName,
        };
      }
      if (method === 'DELETE') {
        return {
          domain: 'INVENTORY',
          action: 'DELETE_LOT',
          title: `Đã xóa lô ${batchNo}`,
          message: `${medName} • ${actorName}`,
          href: rec?.medicineId ? `/medicines/${rec.medicineId}` : '/inventory',
          tone: 'warning',
          actorId,
          actorName,
        };
      }
    }

    // 4. MEDICINES
    if (path.startsWith('/medicines')) {
      const medId = rec?.id ?? path.split('/')[2];
      const medName =
        typeof rec?.name === 'string' ? rec.name : `TH${pad4(medId)}`;
      const unitStr = typeof rec?.unit === 'string' ? rec.unit : 'đơn vị';

      if (path.endsWith('/approve-status')) {
        const nowActive = Boolean(rec?.isActive);
        return {
          domain: 'MEDICINES',
          action: nowActive
            ? 'APPROVE_MEDICINE_REACTIVATE'
            : 'APPROVE_MEDICINE_DEACTIVATE',
          title: nowActive
            ? `Đã mở bán: ${medName}`
            : `Đã ngừng KD: ${medName}`,
          message: `Duyệt bởi ${actorName} • TH${pad4(medId)}`,
          href: `/medicines/${medId}`,
          tone: nowActive ? 'success' : 'warning',
          actorId,
          actorName,
        };
      }

      if (path.endsWith('/reject-status')) {
        return {
          domain: 'MEDICINES',
          action: 'REJECT_MEDICINE_STATUS',
          title: `Từ chối đề xuất: ${medName}`,
          message: `${actorName} • TH${pad4(medId)}`,
          href: `/medicines/${medId}`,
          tone: 'info',
          actorId,
          actorName,
        };
      }

      if (
        rec?.approvalEvent === 'REQUESTED' ||
        rec?.mode === 'PENDING_APPROVAL'
      ) {
        const pendingObj = rec?.pendingStatusApproval as
          | { targetIsActive?: boolean }
          | undefined;
        const targetActive =
          pendingObj?.targetIsActive ?? Boolean(body?.isActive ?? false);
        const isCreatingNew = method === 'POST';
        return {
          domain: 'MEDICINES',
          action: 'REQUEST_MEDICINE_STATUS',
          title: isCreatingNew
            ? `Duyệt thuốc mới: ${medName}`
            : targetActive
              ? `Duyệt mở bán: ${medName}`
              : `Duyệt ngừng KD: ${medName}`,
          message: `${actorName} • ${formatVnd(rec?.price)}/${unitStr}`,
          href: `/medicines/${medId}`,
          tone: 'warning',
          actorId,
          actorName,
        };
      }

      if (method === 'POST') {
        return {
          domain: 'MEDICINES',
          action: 'CREATE_MEDICINE',
          title: `Thuốc mới: ${medName}`,
          message: `${formatVnd(rec?.price)}/${unitStr} • ${actorName}`,
          href: `/medicines/${medId}`,
          tone: 'success',
          actorId,
          actorName,
        };
      }
      if (method === 'DELETE') {
        const isDeactivated = rec?.mode === 'DEACTIVATED';
        return {
          domain: 'MEDICINES',
          action: isDeactivated ? 'DEACTIVATE_MEDICINE' : 'DELETE_MEDICINE',
          title: isDeactivated
            ? `Ngừng KD: ${medName}`
            : `Đã xóa: ${medName}`,
          message: `${actorName} • TH${pad4(medId)}`,
          href: `/medicines`,
          tone: 'warning',
          actorId,
          actorName,
        };
      }

      const bodyKeys = body ? Object.keys(body) : [];
      if (body?.isActive === false) {
        return {
          domain: 'MEDICINES',
          action: 'DEACTIVATE_MEDICINE',
          title: `Ngừng KD: ${medName}`,
          message: `${actorName} • TH${pad4(medId)}`,
          href: `/medicines/${medId}`,
          tone: 'warning',
          actorId,
          actorName,
        };
      }
      if (body?.isActive === true && bodyKeys.length === 1) {
        return {
          domain: 'MEDICINES',
          action: 'REACTIVATE_MEDICINE',
          title: `Mở bán: ${medName}`,
          message: `${actorName} • TH${pad4(medId)}`,
          href: `/medicines/${medId}`,
          tone: 'success',
          actorId,
          actorName,
        };
      }
      if (body?.warningThreshold !== undefined && bodyKeys.length === 1) {
        return {
          domain: 'MEDICINES',
          action: 'UPDATE_MEDICINE_THRESHOLD',
          title: `Định mức: ${medName}`,
          message: `Tối thiểu ${String(rec?.warningThreshold ?? body.warningThreshold)} ${unitStr}`,
          href: `/medicines/${medId}`,
          tone: 'info',
          actorId,
          actorName,
        };
      }

      return {
        domain: 'MEDICINES',
        action: 'UPDATE_MEDICINE',
        title: `Cập nhật: ${medName}`,
        message: `${formatVnd(rec?.price)}/${unitStr} • ${actorName}`,
        href: `/medicines/${medId}`,
        tone: 'info',
        actorId,
        actorName,
      };
    }

    // 5. CUSTOMERS — Không phát thông báo chuông khi tạo/sửa khách hàng tại quầy
    if (path.startsWith('/customers')) {
      return null;
    }

    // 6. SUPPLIERS
    if (path.startsWith('/suppliers')) {
      const supName =
        typeof rec?.name === 'string' ? rec.name : 'Nhà cung cấp';
      return {
        domain: 'SUPPLIERS',
        action: method === 'POST' ? 'CREATE_SUPPLIER' : 'UPDATE_SUPPLIER',
        title:
          method === 'POST'
            ? `Thêm NCC: ${supName}`
            : `Cập nhật NCC: ${supName}`,
        message: `${actorName} vừa ${method === 'POST' ? 'thêm mới' : 'cập nhật'} nhà cung cấp "${supName}".`,
        href: '/suppliers',
        tone: method === 'POST' ? 'success' : 'info',
        actorId,
        actorName,
      };
    }

    // 7. USERS / STAFF
    if (path.startsWith('/users')) {
      const staffName =
        typeof rec?.fullName === 'string' ? rec.fullName : 'Nhân viên';
      const isRoles = path.endsWith('/roles');
      return {
        domain: 'USERS',
        action: isRoles
          ? 'UPDATE_ROLES'
          : method === 'POST'
            ? 'CREATE_USER'
            : 'UPDATE_USER',
        title: isRoles
          ? `Cập nhật phân quyền: ${staffName}`
          : method === 'POST'
            ? `Thêm nhân sự: ${staffName}`
            : `Cập nhật nhân sự: ${staffName}`,
        message: `${actorName} vừa ${
          isRoles
            ? 'thay đổi phân quyền vai trò của'
            : method === 'POST'
              ? 'tạo tài khoản cho'
              : 'cập nhật hồ sơ của'
        } "${staffName}".`,
        href: '/staff',
        tone: isRoles ? 'warning' : method === 'POST' ? 'success' : 'info',
        actorId,
        actorName,
      };
    }

    // 8. PRESCRIPTIONS
    if (path.startsWith('/prescriptions')) {
      const rxId = rec?.id ?? path.split('/')[2];
      return {
        domain: 'PRESCRIPTIONS',
        action: 'UPDATE_PRESCRIPTION',
        title: `Cập nhật đơn kê ĐT-${pad4(rxId)}`,
        message: `${actorName} vừa cập nhật thông tin đơn thuốc ĐT-${pad4(rxId)}.`,
        href: `/prescriptions/${rxId}`,
        tone: 'info',
        actorId,
        actorName,
      };
    }

    // 9. PROFILE
    if (path.startsWith('/auth/profile')) {
      return {
        domain: 'PROFILE' as RealtimeDomain,
        action: 'UPDATE_PROFILE',
        title: 'Cập nhật hồ sơ cá nhân',
        message: `${actorName} vừa cập nhật thông tin hồ sơ cá nhân.`,
        href: '/profile',
        tone: 'info',
        actorId,
        actorName,
      };
    }

    return null;
  }
}
