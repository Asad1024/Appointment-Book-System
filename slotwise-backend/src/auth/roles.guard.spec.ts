import { Reflector } from '@nestjs/core';
import { UserRole } from '@pkg/shared-types';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from './roles.decorator';

function mockContext(opts: { role?: string; required?: UserRole[] }) {
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => {
      if (key === ROLES_KEY) return opts.required;
      return undefined;
    }),
  } as unknown as Reflector;

  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        user: opts.role ? { role: opts.role } : undefined,
      }),
    }),
  };

  return { guard: new RolesGuard(reflector), context };
}

describe('RolesGuard', () => {
  it('allows when no roles are required', () => {
    const { guard, context } = mockContext({ role: UserRole.CUSTOMER });
    expect(guard.canActivate(context as never)).toBe(true);
  });

  it('allows matching roles', () => {
    const { guard, context } = mockContext({
      role: UserRole.ORG_ADMIN,
      required: [UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN],
    });
    expect(guard.canActivate(context as never)).toBe(true);
  });

  it('denies non-matching roles', () => {
    const { guard, context } = mockContext({
      role: UserRole.CUSTOMER,
      required: [UserRole.ORG_ADMIN],
    });
    expect(guard.canActivate(context as never)).toBe(false);
  });
});
