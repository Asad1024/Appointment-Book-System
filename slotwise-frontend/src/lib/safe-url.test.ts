import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { safeHref } from './safe-url';

describe('safeHref', () => {
  it('keeps http(s) and same-site links', () => {
    assert.equal(safeHref('https://crm.example.com/back?x=1'), 'https://crm.example.com/back?x=1');
    assert.equal(safeHref('/manage/abc'), 'http://localhost/manage/abc');
  });

  it('drops script, data and backslash tricks', () => {
    assert.equal(safeHref('javascript:alert(1)'), null);
    assert.equal(safeHref(' JavaScript:alert(1)'), null);
    assert.equal(safeHref('data:text/html,hi'), null);
    assert.equal(safeHref('/\\evil.com'), null);
    assert.equal(safeHref(''), null);
    assert.equal(safeHref(undefined), null);
  });
});
