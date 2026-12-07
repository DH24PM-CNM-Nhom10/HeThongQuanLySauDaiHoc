import { StudentRecordsService } from './student-records.service';
import { UnauthorizedException } from '@nestjs/common';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request } from 'express';

describe('Đăng nhập và đổi mật khẩu học viên', () => {
  let root: string;
  let oldRoot: string | undefined;
  let oldSecret: string | undefined;
  let oldProvisioning: string | undefined;
  beforeEach(() => {
    oldProvisioning = process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING;
    process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING = "true";
    oldRoot = process.env.QLDT_DATA_ROOT;
    oldSecret = process.env.STUDENT_DEMO_AUTH_SECRET;
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'qldt-login-'));
    fs.mkdirSync(path.join(root, 'UI'));
    fs.mkdirSync(path.join(root, 'api'));
    fs.writeFileSync(path.join(root, 'UI/db.json'), JSON.stringify({
      students: [{ MA_HOC_VIEN: 'S001', HO_TEN: 'Học viên', cccd: '00123456789', email: 'learner@example.edu.vn' }],
    }));
    process.env.QLDT_DATA_ROOT = root;
    process.env.STUDENT_DEMO_AUTH_SECRET = 'fixture-student-secret-at-least-32-characters';
  });
  afterEach(() => {
    if (oldProvisioning === undefined) delete process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING;
    else process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING = oldProvisioning;
    if (oldRoot === undefined) delete process.env.QLDT_DATA_ROOT;
    else process.env.QLDT_DATA_ROOT = oldRoot;
    if (oldSecret === undefined) delete process.env.STUDENT_DEMO_AUTH_SECRET;
    else process.env.STUDENT_DEMO_AUTH_SECRET = oldSecret;
    fs.rmSync(root, { recursive: true, force: true });
  });
  it('uses the normalized full name as initial password and requires a change', () => {
    const service = new StudentRecordsService();
    const result = service.login('learner@example.edu.vn', 'hocvien', 'fixture');
    expect(result.user.maHocVien).toBe('S001');
    expect(result.user.mustChangePassword).toBe(true);
    const req = { headers: { cookie: service.cookieName() + '=' + result.session } } as Request;
    expect(service.fromRequest(req, true).maHocVien).toBe('S001');
    expect(() => service.fromRequest(req)).toThrow(UnauthorizedException);
  });
  it('requires the initial password change and invalidates the old session', () => {
    const service = new StudentRecordsService();
    const first = service.login('S001', 'hocvien', 'fixture');
    const oldRequest = { headers: { cookie: service.cookieName() + '=' + first.session } } as Request;
    expect(() => service.fromRequest(oldRequest)).toThrow(UnauthorizedException);
    const changed = service.changePassword(oldRequest, 'hocvien', 'NewSecurePass123');
    const newRequest = { headers: { cookie: service.cookieName() + '=' + changed.session } } as Request;

    expect(changed.user.mustChangePassword).toBe(false);
    expect(service.fromRequest(newRequest).maHocVien).toBe('S001');
    expect(() => service.fromRequest(oldRequest, true)).toThrow(UnauthorizedException);
    expect(service.login('S001', 'NewSecurePass123', 'fixture').user.mustChangePassword).toBe(false);
  });
  it('allows existing accounts with the former first-login flag to access their profile', () => {
    const service = new StudentRecordsService();
    const first = service.login('S001', 'hocvien', 'fixture');
    const file = path.join(root, 'api', '.student-accounts.local.json');
    const accounts = JSON.parse(fs.readFileSync(file, 'utf8'));
    accounts[0].mustChangePassword = true;
    fs.writeFileSync(file, JSON.stringify(accounts));
    const req = { headers: { cookie: service.cookieName() + '=' + first.session } } as Request;
    expect(service.fromRequest(req, true).mustChangePassword).toBe(true);
    expect(service.login('S001', 'hocvien', 'fixture').user.mustChangePassword).toBe(true);
    expect(() => service.changePassword(req, 'wrong', 'NewSecurePass123')).toThrow(UnauthorizedException);
  });
  it.each(['learner@example.edu.vn', 'S001@agu.edu.vn', 's001@student.agu.edu.vn'])(
    'accepts the student email alias %s', username => {
      expect(new StudentRecordsService().login(username, 'hocvien', 'fixture').user.maHocVien).toBe('S001');
    },
  );
  it('refuses a wrong initial password', () => {
    const service = new StudentRecordsService();
    expect(() => service.login('S001', 'wrong', 'fixture')).toThrow(UnauthorizedException);
    expect(() => service.login('S001', '00123456789', 'fixture')).toThrow(UnauthorizedException);
  });
  it('allows first login without CMND/CCCD', () => {
    fs.writeFileSync(path.join(root, 'UI/db.json'), JSON.stringify({
      students: [{ MA_HOC_VIEN: 'S002', HO_TEN: 'Thiếu giấy tờ' }],
    }));
    expect(new StudentRecordsService().login('S002', 'thieugiayto', 'fixture').user.mustChangePassword).toBe(true);
  });
  it.each(['Đã tốt nghiệp', 'Thôi học', 'Xóa tên', 'Xoá tên'])('blocks login and existing sessions for %s', status => {
    const service = new StudentRecordsService();
    const first = service.login('S001', 'hocvien', 'fixture');
    const req = {headers:{cookie:service.cookieName()+'='+first.session}} as Request;
    const file = path.join(root,'UI/db.json');
    const store = JSON.parse(fs.readFileSync(file,'utf8'));
    store.students[0].trangThai = status;
    fs.writeFileSync(file,JSON.stringify(store));
    expect(() => service.login('S001','hocvien','other')).toThrow(UnauthorizedException);
    expect(() => service.fromRequest(req)).toThrow(UnauthorizedException);
  });

});
