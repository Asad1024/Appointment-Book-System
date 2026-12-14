import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createWebSessionValue,
  isProtectedStaffPath,
  parseWebSessionValue,
  roleAllowedForPath,
} from './web-session';

describe('web-session gate', () => {
  it('marks protected staff paths', () => {
    assert.equal(isProtectedStaffPath('/admin/dashboard'), true);
    assert.equal(isProtectedStaffPath('/admin/login'), false);
    assert.equal(isProtectedStaffPath('/provider/schedule'), true);
    assert.equal(isProtectedStaffPath('/platform/organizations'), true);
    assert.equal(isProtectedStaffPath('/book'), false);
  });

  it('checks roles per area', () => {
    assert.equal(roleAllowedForPath('/admin/dashboard', 'org_admin'), true);
    assert.equal(roleAllowedForPath('/admin/dashboard', 'provider'), false);
    assert.equal(roleAllowedForPath('/provider/dashboard', 'provider'), true);
    assert.equal(roleAllowedForPath('/platform/dashboard', 'super_admin'), true);
  });

  it('signs and verifies session values', async () => {
    const secret = 'unit-test-web-session-secret-32chars';
    const value = await createWebSessionValue('org_admin', secret, 60);
    const parsed = await parseWebSessionValue(value, secret);
    assert.ok(parsed);
    assert.equal(parsed!.role, 'org_admin');
    assert.equal(await parseWebSessionValue(value + 'x', secret), null);
  });
});
