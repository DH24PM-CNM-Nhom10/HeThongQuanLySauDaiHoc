import { UnauthorizedException } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request } from 'express';
import { TeacherAuthService } from './teacher-auth.service';

describe('Teacher password onboarding and change', () => {
  let root: string;
  let oldRoot: string | undefined;
  let oldSecret: string | undefined;
  let oldNodeEnv: string | undefined;

  let oldProvisioning: string | undefined;
  beforeEach(() => {
    oldProvisioning = process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING;
    process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING = "true";
    oldRoot = process.env.QLDT_DATA_ROOT;
    oldSecret = process.env.TEACHER_AUTH_SECRET;
    oldNodeEnv = process.env.NODE_ENV;
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'qldt-teacher-auth-'));
    fs.mkdirSync(path.join(root, 'UI'));
    fs.mkdirSync(path.join(root, 'api'));
    fs.writeFileSync(path.join(root, 'UI', 'db.json'), JSON.stringify({ teachers: [{ shcc: 'GV001', hoten: 'Giảng viên thử nghiệm' }], students: [] }));

    process.env.QLDT_DATA_ROOT = root;
    process.env.TEACHER_AUTH_SECRET = 'fixture-teacher-secret-at-least-32-characters';
    process.env.NODE_ENV = 'test';
    const salt = crypto.randomBytes(16);
    const passwordHash = `scrypt$${salt.toString('hex')}$${crypto.scryptSync('giangvienthungnghiem', salt, 64).toString('hex')}`;
    fs.writeFileSync(path.join(root, 'api', '.teacher-accounts.local.json'), JSON.stringify([{
      teacherId: 'GV001',
      shcc: 'GV001',
      hoTen: 'Giảng viên thử nghiệm',
      username: 'lehoanganh@teacher.agu.edu.vn',
      passwordHash,
      mustChangePassword: true,
      sessionVersion: 0,
      active: true,
    }]));
  });

  afterEach(() => {
    if (oldProvisioning === undefined) delete process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING;
    else process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING = oldProvisioning;
    if (oldRoot === undefined) delete process.env.QLDT_DATA_ROOT;
    else process.env.QLDT_DATA_ROOT = oldRoot;
    if (oldSecret === undefined) delete process.env.TEACHER_AUTH_SECRET;
    else process.env.TEACHER_AUTH_SECRET = oldSecret;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldNodeEnv;
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('forces the initial teacher code password to be changed and revokes the old session', () => {
    const service = new TeacherAuthService();
    const result = service.login('LEHOANGANH@TEACHER.AGU.EDU.VN', 'giangvienthungnghiem', 'fixture');
    expect(result.identity.mustChangePassword).toBe(true);

    const oldRequest = {
      headers: { cookie: `${service.cookieName()}=${result.session}` },
    } as Request;
    expect(service.fromRequest(oldRequest, true).teacherId).toBe('GV001');
    expect(() => service.fromRequest(oldRequest)).toThrow(UnauthorizedException);

    const changed = service.changePassword(oldRequest, 'giangvienthungnghiem', 'NewSecurePass123');
    const newRequest = {
      headers: { cookie: `${service.cookieName()}=${changed.session}` },
    } as Request;
    expect(changed.identity.mustChangePassword).toBe(false);
    expect(service.fromRequest(newRequest).teacherId).toBe('GV001');
    expect(() => service.fromRequest(oldRequest, true)).toThrow(UnauthorizedException);
    expect(service.login('lehoanganh@teacher.agu.edu.vn', 'NewSecurePass123', 'fixture').identity.mustChangePassword).toBe(false);
  });

  it('creates a teacher account on first login from source data without a seed file', () => {
    fs.unlinkSync(path.join(root, 'api', '.teacher-accounts.local.json'));
    fs.writeFileSync(path.join(root, 'UI', 'db.json'), JSON.stringify({
      teachers: [{ id: 'GV002', shcc: 'GV002', hoten: 'Lê Hoàng Anh' }],
    }));

    const service = new TeacherAuthService();
    const result = service.login('lehoanganh@teacher.agu.edu.vn', 'lehoanganh', 'fixture');
    const request = { headers: { cookie: `${service.cookieName()}=${result.session}` } } as Request;

    expect(result.identity.mustChangePassword).toBe(true);
    expect(() => service.fromRequest(request)).toThrow(UnauthorizedException);
    expect(service.fromRequest(request, true).teacherId).toBe('GV002');
    expect(JSON.parse(fs.readFileSync(path.join(root, 'api', '.teacher-accounts.local.json'), 'utf8')))
      .toHaveLength(1);
  });

  it('does not provision an unregistered teacher from source in production', () => {
    fs.unlinkSync(path.join(root, 'api', '.teacher-accounts.local.json'));
    fs.writeFileSync(path.join(root, 'UI', 'db.json'), JSON.stringify({
      teachers: [{ id: 'GV002', shcc: 'GV002', hoten: 'Lê Hoàng Anh' }],
    }));
    process.env.NODE_ENV = 'production';

    expect(() => new TeacherAuthService().login('lehoanganh@teacher.agu.edu.vn', 'GV002', 'fixture'))
      .toThrow(UnauthorizedException);
    expect(fs.existsSync(path.join(root, 'api', '.teacher-accounts.local.json'))).toBe(false);
  });
  it('rejects new logins and existing sessions when the teacher profile has been deleted', () => {
    const service = new TeacherAuthService();
    const result = service.login('lehoanganh@teacher.agu.edu.vn', 'giangvienthungnghiem', 'fixture');
    const req = { headers: { cookie: service.cookieName() + '=' + result.session } } as Request;
    fs.writeFileSync(path.join(root, 'UI', 'db.json'), JSON.stringify({ teachers: [], students: [] }));
    expect(() => service.fromRequest(req)).toThrow(UnauthorizedException);
    expect(() => service.login('lehoanganh@teacher.agu.edu.vn', 'giangvienthungnghiem', 'fixture')).toThrow(UnauthorizedException);
  });
});
