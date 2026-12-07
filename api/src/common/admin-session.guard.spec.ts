import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adminSessionSecret } from '../../../shared/admin-session-secret.cjs';
import { AdminSessionGuard } from './admin-session.guard';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { createHmac } from 'node:crypto';

describe('Quyền quản trị tại API', () => {
  const secret = 'test-only-admin-secret-long-enough';
  let old: string | undefined;
  beforeEach(() => {
    old = process.env.AGU_SESSION_SECRET;
    process.env.AGU_SESSION_SECRET = secret;
  });
  afterEach(() => {
    if (old === undefined) delete process.env.AGU_SESSION_SECRET;
    else process.env.AGU_SESSION_SECRET = old;
  });
  function context(cookie = '') {
    return {
      switchToHttp: () => ({ getRequest: () => ({ headers: { cookie } }) }),
    } as unknown as ExecutionContext;
  }
  function cookie(role: string, exp = Math.floor(Date.now() / 1000) + 60) {
    const body = Buffer.from(JSON.stringify({ user: { role }, exp })).toString(
      'base64url',
    );
    return (
      'agu_session=' +
      body +
      '.' +
      createHmac('sha256', secret).update(body).digest('base64url')
    );
  }
  it('chặn thiếu phiên, sai vai trò và phiên hết hạn', () => {
    const guard = new AdminSessionGuard();
    expect(() => guard.canActivate(context())).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(context(cookie('student')))).toThrow(
      UnauthorizedException,
    );
    expect(() => guard.canActivate(context(cookie('admin', 1)))).toThrow(
      UnauthorizedException,
    );
  });
  it('chỉ nhận cookie quản trị có chữ ký hợp lệ', () => {
    const guard = new AdminSessionGuard();
    expect(guard.canActivate(context(cookie('admin')))).toBe(true);
    expect(() => guard.canActivate(context(cookie('admin') + 'bad'))).toThrow(
      UnauthorizedException,
    );
  });
});

describe('Khóa phiên Admin dùng chung giữa giao diện và backend', () => {
  let root: string, old: NodeJS.ProcessEnv;
  beforeEach(() => {
    old = { ...process.env };
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'qldt-admin-secret-'));
    fs.mkdirSync(path.join(root, 'UI'));
    process.env.QLDT_DATA_ROOT = root;
    process.env.NODE_ENV = 'development';
    delete process.env.AGU_SESSION_SECRET;
  });
  afterEach(() => {
    for (const key of Object.keys(process.env))
      if (!(key in old)) delete process.env[key];
    Object.assign(process.env, old);
    const relative = path.relative(os.tmpdir(), root);
    if (
      relative.startsWith('..') ||
      path.isAbsolute(relative) ||
      !path.basename(root).startsWith('qldt-admin-secret-')
    )
      throw new Error('Unsafe cleanup');
    fs.rmSync(root, { recursive: true, force: true });
  });
  function request(key: string) {
    const body = Buffer.from(
      JSON.stringify({
        user: { role: 'admin' },
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
    ).toString('base64url');
    return {
      headers: {
        cookie:
          'agu_session=' +
          body +
          '.' +
          createHmac('sha256', key).update(body).digest('base64url'),
      },
    };
  }
  it('dev đọc cùng cấu hình dự án dù một tiến trình còn biến môi trường cũ', () => {
    const current = 'current-project-admin-secret-longer-than-32',
      stale = 'stale-process-admin-secret-longer-than-32';
    fs.writeFileSync(
      path.join(root, 'UI/.env.local'),
      'AGU_SESSION_SECRET="' + current + '"\n',
    );
    process.env.AGU_SESSION_SECRET = stale;
    expect(adminSessionSecret()).toBe(current);
    expect(() =>
      require('./admin-session.guard').requireAdminIdentity(request(current)),
    ).not.toThrow();
    expect(() =>
      require('./admin-session.guard').requireAdminIdentity(request(stale)),
    ).toThrow(UnauthorizedException);
  });
  it('backend đọc được khóa dev mà giao diện tạo ở vị trí chuẩn', () => {
    const secret = adminSessionSecret({ allowCreate: true });
    expect(secret.length).toBeGreaterThanOrEqual(32);
    expect(fs.existsSync(path.join(root, 'UI/.agu-session-secret'))).toBe(true);
    expect(() =>
      require('./admin-session.guard').requireAdminIdentity(request(secret)),
    ).not.toThrow();
  });
  it('production không dùng khóa dev tự tạo thay cho khóa được cấu hình', () => {
    const dev = adminSessionSecret({ allowCreate: true });
    process.env.NODE_ENV = 'production';
    expect(() => adminSessionSecret()).toThrow();
    expect(() =>
      require('./admin-session.guard').requireAdminIdentity(request(dev)),
    ).toThrow(UnauthorizedException);
  });
});
