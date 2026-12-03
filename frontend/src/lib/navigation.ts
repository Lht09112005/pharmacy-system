import type { RoleName } from './api-client';

export interface NavigationItem {
  href: string;
  label: string;
  icon: string;
  allowedRoles: readonly RoleName[];
}

export const navigationItems: readonly NavigationItem[] = [
  {
    href: '/',
    label: 'Tổng quan',
    icon: 'dashboard',
    allowedRoles: ['QUAN_LY', 'QUAN_LY_KHO', 'BAN_THUOC'],
  },
  {
    href: '/sales',
    label: 'Bán hàng tại quầy',
    icon: 'point_of_sale',
    allowedRoles: ['BAN_THUOC'],
  },
  {
    href: '/invoices',
    label: 'Hóa đơn bán hàng',
    icon: 'receipt_long',
    allowedRoles: ['BAN_THUOC', 'QUAN_LY'],
  },
  {
    href: '/customers',
    label: 'Khách hàng',
    icon: 'group',
    allowedRoles: ['BAN_THUOC', 'QUAN_LY'],
  },
  {
    href: '/medicines',
    label: 'Danh mục thuốc',
    icon: 'medication',
    allowedRoles: ['QUAN_LY', 'QUAN_LY_KHO', 'BAN_THUOC'],
  },
  {
    href: '/suppliers',
    label: 'Nhà cung cấp',
    icon: 'local_shipping',
    allowedRoles: ['QUAN_LY', 'QUAN_LY_KHO'],
  },
  {
    href: '/goods-receipts',
    label: 'Nhập kho',
    icon: 'move_to_inbox',
    allowedRoles: ['QUAN_LY_KHO', 'QUAN_LY'],
  },
  {
    href: '/inventory',
    label: 'Tồn kho & Hạn dùng',
    icon: 'inventory_2',
    allowedRoles: ['QUAN_LY_KHO', 'QUAN_LY'],
  },
  {
    href: '/inventory/alerts',
    label: 'Cảnh báo tồn & hạn',
    icon: 'notification_important',
    allowedRoles: ['QUAN_LY_KHO', 'QUAN_LY'],
  },
  {
    href: '/stocktakes',
    label: 'Kiểm kê kho',
    icon: 'fact_check',
    allowedRoles: ['QUAN_LY_KHO', 'QUAN_LY'],
  },
  {
    href: '/reports',
    label: 'Báo cáo thống kê',
    icon: 'analytics',
    allowedRoles: ['QUAN_LY'],
  },
  {
    href: '/staff',
    label: 'Nhân sự & Phân quyền',
    icon: 'badge',
    allowedRoles: ['QUAN_LY'],
  },
  {
    href: '/profile',
    label: 'Hồ sơ cá nhân',
    icon: 'account_circle',
    allowedRoles: ['QUAN_LY', 'QUAN_LY_KHO', 'BAN_THUOC'],
  },
] as const;

export function hasAnyRole(
  userRoles: readonly RoleName[],
  allowedRoles: readonly RoleName[],
): boolean {
  return allowedRoles.some((role) => userRoles.includes(role));
}

export function canAccessRoute(
  pathname: string,
  userRoles: readonly RoleName[],
): boolean {
  if (pathname === '/login') return true;
  if (!userRoles || userRoles.length === 0) return false;
  if (pathname.startsWith('/goods-receipts/')) {
    return hasAnyRole(userRoles, ['QUAN_LY_KHO', 'QUAN_LY']);
  }
  if (pathname === '/prescriptions' || pathname.startsWith('/prescriptions/')) {
    return hasAnyRole(userRoles, ['BAN_THUOC', 'QUAN_LY']);
  }
  const exact = navigationItems.find((nav) => nav.href === pathname);
  if (exact) {
    return hasAnyRole(userRoles, exact.allowedRoles);
  }
  const matchedPrefix = [...navigationItems]
    .filter((nav) => nav.href !== '/' && pathname.startsWith(`${nav.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (matchedPrefix) {
    return hasAnyRole(userRoles, matchedPrefix.allowedRoles);
  }
  return true;
}

export function getDefaultRouteForRoles(
  userRoles: readonly RoleName[],
): string {
  void userRoles;
  return '/';
}

