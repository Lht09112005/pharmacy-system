import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';
import type { AuthenticatedUser } from './decorators/current-user.decorator.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto, res: Response) {
    const account = await this.prisma.account.findUnique({
      where: { username: loginDto.username },
      include: {
        staff: true,
        accountRoles: {
          include: { role: true },
        },
      },
    });

    if (!account) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    if (!account.isActive) {
      throw new UnauthorizedException('Tài khoản đã bị vô hiệu hóa.');
    }

    if (!account.staff.isActive) {
      throw new UnauthorizedException('Nhân viên này đã nghỉ việc.');
    }

    const isPasswordValid = await bcrypt.compare(loginDto.password, account.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    const roles = account.accountRoles.map((ar) => ar.role.name);

    const payload = {
      sub: account.id,
      username: account.username,
      staffId: account.staff.id,
      roles,
    };

    const accessToken = this.jwtService.sign(payload);

    // Lưu JWT vào HttpOnly Cookie
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000, // 1 ngày
    });

    const user: AuthenticatedUser = {
      id: account.id,
      username: account.username,
      staffId: account.staff.id,
      fullName: account.staff.fullName,
      phone: account.staff.phone,
      roles,
    };

    return {
      message: 'Đăng nhập thành công',
      data: {
        accessToken,
        user,
      },
    };
  }

  async logout(res: Response) {
    res.clearCookie('access_token', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });

    return {
      data: {
        message: 'Đăng xuất thành công',
      },
    };
  }

  async getMe(userId: number) {
    const account = await this.prisma.account.findUnique({
      where: { id: userId },
      include: {
        staff: true,
        accountRoles: {
          include: { role: true },
        },
      },
    });

    if (!account) {
      throw new UnauthorizedException('Không tìm thấy tài khoản.');
    }

    const roles = account.accountRoles.map((ar) => ar.role.name);

    return {
      data: {
        id: account.id,
        username: account.username,
        staffId: account.staff.id,
        fullName: account.staff.fullName,
        phone: account.staff.phone,
        isActive: account.isActive,
        roles,
      },
    };
  }

  async getProfileSummary(userId: number) {
    const meRes = await this.getMe(userId);
    const user = meRes.data;
    const staffId = user.staffId;
    const isManager = user.roles.includes('QUAN_LY');
    const isWarehouse = user.roles.includes('QUAN_LY_KHO');

    const [
      staffInvoices,
      prescriptionsReviewed,
      staffReceipts,
      stocktakesCreated,
      stocktakesApproved,
    ] = await Promise.all([
      this.prisma.invoice.findMany({
        where: isManager ? undefined : { staffId },
        include: { items: true },
        orderBy: { id: 'desc' },
      }),
      this.prisma.prescription.findMany({
        where: isManager ? undefined : { reviewedByStaffId: staffId },
        orderBy: { id: 'desc' },
      }),
      this.prisma.goodsReceipt.findMany({
        where: isManager || isWarehouse ? undefined : { staffId },
        include: { items: true, supplier: { select: { name: true } } },
        orderBy: { id: 'desc' },
      }),
      this.prisma.stocktake.findMany({
        where: isManager || isWarehouse ? undefined : { createdById: staffId },
        include: { items: true },
        orderBy: { id: 'desc' },
      }),
      this.prisma.stocktake.findMany({
        where: isManager
          ? { status: 'DA_DUYET' }
          : { approvedById: staffId, status: 'DA_DUYET' },
      }),
    ]);

    const completedInvoices = staffInvoices.filter(
      (i) => i.status === 'HOAN_TAT',
    );
    const draftInvoices = staffInvoices.filter((i) => i.status === 'NHAP');
    const totalSalesRevenue = completedInvoices.reduce(
      (s, i) => s + Number(i.totalAmount.toFixed(0)),
      0,
    );
    const confirmedReceipts = staffReceipts.filter(
      (gr) => gr.status === 'HOAN_TAT',
    );

    const activities = [
      ...staffInvoices.map((inv) => ({
        id: `inv-${inv.id}`,
        category: 'BAN_HANG' as const,
        title: `HD-${String(inv.id).padStart(4, '0')}`,
        subtitle: `${inv.items.length} mặt hàng • ${Number(inv.totalAmount.toFixed(0)).toLocaleString('vi-VN')} ₫`,
        timestamp: (inv.completedAt ?? inv.updatedAt).toISOString(),
        status: inv.status,
        href: `/invoices/${inv.id}`,
      })),
      ...prescriptionsReviewed.map((rx) => ({
        id: `rx-${rx.id}`,
        category: 'DON_THUOC' as const,
        title: `DT-${String(rx.id).padStart(4, '0')}`,
        subtitle: `Bệnh nhân: ${rx.patientName} • Bác sĩ: ${rx.prescriberName}`,
        timestamp: (rx.reviewedAt ?? rx.prescriptionDate).toISOString(),
        status: 'DA_DUYET',
        href: `/prescriptions/${rx.id}`,
      })),
      ...staffReceipts.map((gr) => ({
        id: `gr-${gr.id}`,
        category: 'NHAP_KHO' as const,
        title: `PN-${String(gr.id).padStart(4, '0')}`,
        subtitle: `${gr.items.length} lô thuốc • ${Number(gr.totalAmount.toFixed(0)).toLocaleString('vi-VN')} ₫`,
        timestamp: (gr.completedAt ?? gr.updatedAt).toISOString(),
        status: gr.status,
        href: `/goods-receipts/${gr.id}`,
      })),
      ...stocktakesCreated.map((st) => ({
        id: `st-${st.id}`,
        category: 'KIEM_KE' as const,
        title: `KK-${String(st.id).padStart(4, '0')}`,
        subtitle: `${st.items.length} lô kiểm đếm`,
        timestamp: (st.completedAt ?? st.updatedAt).toISOString(),
        status: st.status,
        href: `/stocktakes/${st.id}`,
      })),
    ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return {
      data: {
        user,
        stats: {
          completedInvoicesCount: completedInvoices.length,
          draftInvoicesCount: draftInvoices.length,
          totalSalesRevenue: totalSalesRevenue.toString(),
          prescriptionsReviewedCount: prescriptionsReviewed.length,
          confirmedReceiptsCount: confirmedReceipts.length,
          stocktakesCreatedCount: stocktakesCreated.length,
          stocktakesApprovedCount: stocktakesApproved.length,
        },
        recentActivities: activities.slice(0, 15),
      },
    };
  }

  async updateProfile(
    userId: number,
    payload: { fullName?: string; phone?: string | null },
  ) {
    const account = await this.prisma.account.findUnique({
      where: { id: userId },
      include: { staff: true },
    });
    if (!account) {
      throw new UnauthorizedException('Không tìm thấy tài khoản.');
    }

    await this.prisma.staff.update({
      where: { id: account.staffId },
      data: {
        fullName:
          payload.fullName !== undefined && payload.fullName.trim()
            ? payload.fullName.trim()
            : undefined,
        phone:
          payload.phone !== undefined
            ? payload.phone?.trim() || null
            : undefined,
      },
    });

    return this.getMe(userId);
  }
}
