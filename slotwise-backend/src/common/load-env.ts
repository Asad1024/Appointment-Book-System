import { existsSync } from 'fs';
import { join } from 'path';
import { config as loadDotenv } from 'dotenv';

/**
 * Load .env files before Nest boots so secret validation sees real values.
 * Later paths override earlier ones (cwd .env, then monorepo root .env).
 */
export function loadEnvFiles(cwd = process.cwd()): string[] {
  const envFiles = [join(cwd, '.env'), join(cwd, '..', '..', '.env')].filter(existsSync);
  for (const path of envFiles) {
    loadDotenv({ path, override: true, quiet: true });
  }
  return envFiles;
}
