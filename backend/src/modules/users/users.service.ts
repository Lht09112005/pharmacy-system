import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { invalidateJwtUserCache } from '../auth/strategies/jwt.strategy.js';

export interface CreateUserPayload {
  fullName: string;
  phone?: string | null;
  isActive?: boolean;
  username: string;
  password?: string;
  accountActive?: boolean;
  roles: string[];
}

export interface UpdateUserPayload {
  fullName?: string;
  phone?: string | null;
  isActive?: boolean;
  accountActive?: boolean;
  password?: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private formatStaff(staff: {
    id: number;
    fullName: string;
    phone: string | null;
    isActive: boolean;
    account: {
      id: number;
      username: string;
      isActive: boolean;
      accountRoles: { role: { id: number; name: string } }[];
    } | null;
  }) {
    return {
      id: staff.id,
      fullName: staff.fullName,
      phone: staff.phone,
      isActive: staff.isActive,
      account: staff.account
        ? {
            id: staff.account.id,
            staffId: staff.id,
            username: staff.account.username,
            isActive: staff.account.isActive,
            roles: staff.account.accountRoles.map((ar) => ar.role.name),
          }
        : null,
    };
  }

  async findAll(search?: string) {
    const list = await this.prisma.staff.findMany({
      where: search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              {
                account: {
                  username: { contains: search, mode: 'insensitive' },
                },
              },
            ],
          }
        : undefined,
      include: {
        account: {
          include: {
            accountRoles: {
              include: { role: true },
            },
          },
        },
      },
      orderBy: { id: 'asc' },
    });

    return {
      data: list.map((s) => this.formatStaff(s)),
      meta: { total: list.length },
    };
  }

  async findActivePharmacists() {
    const list = await this.prisma.staff.findMany({
      where: {
        isActive: true,
        account: {
          isActive: true,
          accountRoles: {
            some: {
              role: {
                name: { in: ['BAN_THUOC', 'QUAN_LY'] },
              },
            },
          },
        },
      },
      include: {
        account: {
          include: {
            accountRoles: {
              include: { role: true },
            },
          },
        },
      },
      orderBy: { id: 'asc' },
    });

    return {
      data: list.map((s) => ({
        id: s.id,
        fullName: s.fullName,
        phone: s.phone,
        roles: s.account?.accountRoles.map((ar) => ar.role.name) ?? [],
      })),
    };
  }

  async create(payload: CreateUserPayload) {
    if (!payload.fullName?.trim() || !payload.username?.trim()) {
      throw new BadRequestException('Họ tên nhân viên và tên đăng nhập là bắt buộc.');
    }

    const existingAcc = await this.prisma.account.findUnique({
      where: { username: payload.username.trim() },
    });
    if (existingAcc) {
      throw new ConflictException('Tên đăng nhập đã tồn tại trong hệ thống.');
    }

    const roleRecords = await this.prisma.role.findMany({
      where: { name: { in: payload.roles?.length ? payload.roles : ['BAN_THUOC'] } },
    });

    const passwordHash = await bcrypt.hash(payload.password?.trim() || 'Password@123', 10);

    const created = await this.prisma.$transaction(async (tx) => {
      const staff = await tx.staff.create({
        data: {
          fullName: payload.fullName.trim(),
          phone: payload.phone?.trim() || null,
          isActive: payload.isActive ?? true,
        },
      });

      const account = await tx.account.create({
        data: {
          staffId: staff.id,
          username: payload.username.trim(),
          passwordHash,
          isActive: payload.accountActive ?? true,
        },
      });

      for (const r of roleRecords) {
        await tx.accountRole.create({
          data: {
            accountId: account.id,
            roleId: r.id,
          },
        });
      }

      return tx.staff.findUniqueOrThrow({
        where: { id: staff.id },
        include: {
          account: {
            include: {
              accountRoles: { include: { role: true } },
            },
          },
        },
      });
    });

    return { data: this.formatStaff(created) };
  }

  private async countOtherActiveManagers(excludeStaffId: number): Promise<number> {
    return this.prisma.staff.count({
      where: {
        id: { not: excludeStaffId },
        isActive: true,
        account: {
          isActive: true,
          accountRoles: {
            some: {
              role: { name: 'QUAN_LY' },
            },
          },
        },
      },
    });
  }

  async update(id: number, payload: UpdateUserPayload, actorStaffId?: number) {
    const existing = await this.prisma.staff.findUnique({
      where: { id },
      include: {
        account: {
          include: {
            accountRoles: { include: { role: true } },
          },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy nhân viên #${id}.`);
    }

    const isDisabling =
      payload.isActive === false || payload.accountActive === false;

    if (isDisabling) {
      if (actorStaffId && actorStaffId === id) {
        throw new ConflictException(
          'Không thể tự khóa tài khoản hoặc cho nghỉ việc tài khoản đang đăng nhập.',
        );
      }

      const holdsManagerRole = existing.account?.accountRoles.some(
        (ar) => ar.role.name === 'QUAN_LY',
      );
      if (holdsManagerRole && existing.isActive && existing.account?.isActive) {
        const otherManagers = await this.countOtherActiveManagers(id);
        if (otherManagers === 0) {
          throw new ConflictException(
            'Không thể khóa tài khoản Quản lý (QUAN_LY) đang hoạt động cuối cùng của hệ thống.',
          );
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.staff.update({
        where: { id },
        data: {
          fullName: payload.fullName !== undefined ? payload.fullName.trim() : undefined,
          phone:
            payload.phone !== undefined
              ? payload.phone
                ? payload.phone.trim()
                : null
              : undefined,
          isActive: payload.isActive,
        },
      });

      if (existing.account && (payload.accountActive !== undefined || payload.password)) {
        const passwordHash = payload.password
          ? await bcrypt.hash(payload.password.trim(), 10)
          : undefined;
        await tx.account.update({
          where: { id: existing.account.id },
          data: {
            isActive: payload.accountActive,
            passwordHash,
          },
        });
      }

      return tx.staff.findUniqueOrThrow({
        where: { id },
        include: {
          account: {
            include: {
              accountRoles: { include: { role: true } },
            },
          },
        },
      });
    });

    invalidateJwtUserCache(existing.account?.id);
    return { data: this.formatStaff(updated) };
  }

  async updateRoles(id: number, roles: string[], actorStaffId?: number) {
    const existing = await this.prisma.staff.findUnique({
      where: { id },
      include: {
        account: {
          include: {
            accountRoles: { include: { role: true } },
          },
        },
      },
    });
    if (!existing || !existing.account) {
      throw new NotFoundException(`Không tìm thấy tài khoản của nhân viên #${id}.`);
    }

    const roleRecords = await this.prisma.role.findMany({
      where: { name: { in: roles } },
    });
    if (roleRecords.length === 0) {
      throw new BadRequestException('Phải gán ít nhất 1 vai trò hợp lệ.');
    }

    const currentlyHasManager = existing.account.accountRoles.some(
      (ar) => ar.role.name === 'QUAN_LY',
    );
    const nextHasManager = roleRecords.some((r) => r.name === 'QUAN_LY');

    if (currentlyHasManager && !nextHasManager) {
      if (actorStaffId && actorStaffId === id) {
        throw new ConflictException(
          'Không thể tự gỡ vai trò Quản lý (QUAN_LY) khỏi tài khoản đang đăng nhập.',
        );
      }
      if (existing.isActive && existing.account.isActive) {
        const otherManagers = await this.countOtherActiveManagers(id);
        if (otherManagers === 0) {
          throw new ConflictException(
            'Hệ thống bắt buộc phải có ít nhất 1 tài khoản Quản lý (QUAN_LY) đang hoạt động.',
          );
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.accountRole.deleteMany({
        where: { accountId: existing.account!.id },
      });

      for (const r of roleRecords) {
        await tx.accountRole.create({
          data: {
            accountId: existing.account!.id,
            roleId: r.id,
          },
        });
      }

      return tx.staff.findUniqueOrThrow({
        where: { id },
        include: {
          account: {
            include: {
              accountRoles: { include: { role: true } },
            },
          },
        },
      });
    });

    invalidateJwtUserCache(existing.account.id);
    return { data: this.formatStaff(updated) };
  }
}
