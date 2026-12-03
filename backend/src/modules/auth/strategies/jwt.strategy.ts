import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';

const USER_CACHE_TTL_MS = 60_000;
const validatedUserCache = new Map<
  number,
  { user: AuthenticatedUser; expiresAt: number }
>();

export function invalidateJwtUserCache(accountId?: number): void {
  if (typeof accountId === 'number') {
    validatedUserCache.delete(accountId);
  } else {
    validatedUserCache.clear();
  }
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (request: Request) => {
          return request?.cookies?.access_token || null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: { sub: number; username: string }): Promise<AuthenticatedUser> {
    const now = Date.now();
    const cached = validatedUserCache.get(payload.sub);
    if (cached && cached.expiresAt > now) {
      return cached.user;
    }

    const account = await this.prisma.account.findUnique({
      where: { id: payload.sub },
      include: {
        staff: true,
        accountRoles: {
          include: { role: true },
        },
      },
    });

    if (!account || !account.isActive || !account.staff.isActive) {
      validatedUserCache.delete(payload.sub);
      throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.');
    }

    const roles = account.accountRoles.map((ar) => ar.role.name);

    const user: AuthenticatedUser = {
      id: account.id,
      username: account.username,
      staffId: account.staff.id,
      fullName: account.staff.fullName,
      phone: account.staff.phone,
      roles,
    };

    validatedUserCache.set(payload.sub, {
      user,
      expiresAt: now + USER_CACHE_TTL_MS,
    });

    return user;
  }
}
