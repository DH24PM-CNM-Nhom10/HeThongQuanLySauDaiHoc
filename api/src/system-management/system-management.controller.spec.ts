import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request } from 'express';
import { SystemManagementController } from './system-management.controller';

describe('System management account overview', () => {
  let root: string;
  let previousEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    previousEnv = { ...process.env };
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'qldt-system-overview-'));
    fs.mkdirSync(path.join(root, 'UI'));
    fs.mkdirSync(path.join(root, 'api'));
    fs.writeFileSync(path.join(root, 'UI', '.env.local'), 'AGU_ADMIN_USERNAME=bootstrap@example.edu.vn\n');
    fs.writeFileSync(path.join(root, 'UI', 'db.json'), JSON.stringify({ students: [] }));
    process.env.QLDT_DATA_ROOT = root;
    process.env.NODE_ENV = 'test';
    process.env.AGU_SESSION_SECRET = 'system-overview-test-secret-at-least-32-chars';
  });

  afterEach(() => {
    for (const key of Object.keys(process.env))
      if (!(key in previousEnv)) delete process.env[key];
    Object.assign(process.env, previousEnv);
    fs.rmSync(root, { recursive: true, force: true });
  });

  function adminRequest(): Request {
    const body = Buffer.from(
      JSON.stringify({
        user: { role: 'admin' },
        exp: Math.floor(Date.now() / 1000) + 600,
      }),
    ).toString('base64url');
    const signature = crypto
      .createHmac('sha256', process.env.AGU_SESSION_SECRET!)
      .update(body)
      .digest('base64url');
    return { headers: { cookie: `agu_session=${body}.${signature}` } } as Request;
  }

  it('includes the configured bootstrap Admin in system totals', () => {
    const result = new SystemManagementController().overview(adminRequest());
    expect(result.groups.find((group) => group.role === 'admin')).toEqual({
      role: 'admin',
      total: 1,
      active: 1,
      locked: 0,
    });
  });

  it('does not count the bootstrap Admin twice when its account record exists', () => {
    fs.writeFileSync(
      path.join(root, 'api', '.admin-accounts.local.json'),
      JSON.stringify([
        {
          username: 'bootstrap@example.edu.vn',
          active: true,
        },
      ]),
    );
    const result = new SystemManagementController().overview(adminRequest());
    expect(result.groups.find((group) => group.role === 'admin')?.total).toBe(1);
  });
});
