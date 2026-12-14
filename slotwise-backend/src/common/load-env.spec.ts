import { existsSync, mkdirSync, writeFileSync, unlinkSync, rmdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { loadEnvFiles } from './load-env';

describe('loadEnvFiles', () => {
  const originalJwt = process.env.JWT_SECRET;

  afterEach(() => {
    if (originalJwt === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwt;
    }
  });

  it('loads JWT_SECRET from a temporary .env directory', () => {
    const dir = join(tmpdir(), `slotwise-env-${Date.now()}`);
    mkdirSync(dir, { recursive: true });
    const envPath = join(dir, '.env');
    writeFileSync(envPath, 'JWT_SECRET=from-temp-env-file\n', 'utf8');

    try {
      delete process.env.JWT_SECRET;
      const loaded = loadEnvFiles(dir);
      expect(loaded.some((p) => p.endsWith('.env'))).toBe(true);
      expect(process.env.JWT_SECRET).toBe('from-temp-env-file');
    } finally {
      unlinkSync(envPath);
      try {
        rmdirSync(dir);
      } catch {
        /* ignore */
      }
    }
  });

  it('returns empty list when no .env exists', () => {
    const dir = join(tmpdir(), `slotwise-env-missing-${Date.now()}`);
    expect(existsSync(join(dir, '.env'))).toBe(false);
    expect(loadEnvFiles(dir)).toEqual([]);
  });
});
