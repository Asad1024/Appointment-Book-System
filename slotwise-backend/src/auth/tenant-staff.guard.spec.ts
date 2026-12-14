import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@pkg/shared-types';
import { TenantStaffGuard } from './tenant-staff.guard';
import { IS_PUBLIC_KEY } from './public.decorator';

function mockContext(opts: {
  role?: string;
  url?: string;
  isPublic?: boolean;
}) {
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => {
      if (key === IS_PUBLIC_KEY) return opts.isPublic ?? false;
      return undefined;
    }),
  } as unknown as Reflector;

  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        user: opts.role ? { role: opts.role } : undefined,
        originalUrl: opts.url ?? '/appointments',
      }),
    }),
  };

  return { guard: new TenantStaffGuard(reflector), context };
}

describe('TenantStaffGuard', () => {
  it('allows public routes', () => {
    const { guard, context } = mockContext({
      role: UserRole.SUPER_ADMIN,
      url: '/appointments',
      isPublic: true,
    });
    expect(guard.canActivate(context as never)).toBe(true);
  });

  it('allows non-super-admin users on tenant routes', () => {
    const { guard, context } = mockContext({
      role: UserRole.ORG_ADMIN,
      url: '/appointments',
    });
    expect(guard.canActivate(context as never)).toBe(true);
  });

  it('allows super_admin on /platform and /auth', () => {
    const platform = mockContext({
      role: UserRole.SUPER_ADMIN,
      url: '/platform/organizations',
    });
    expect(platform.guard.canActivate(platform.context as never)).toBe(true);

    const auth = mockContext({
      role: UserRole.SUPER_ADMIN,
      url: '/auth/me',
    });
    expect(auth.guard.canActivate(auth.context as never)).toBe(true);
  });

  it('blocks super_admin from tenant staff APIs', () => {
    const { guard, context } = mockContext({
      role: UserRole.SUPER_ADMIN,
      url: '/appointments?status=confirmed',
    });
    expect(() => guard.canActivate(context as never)).toThrow(ForbiddenException);
  });
});
