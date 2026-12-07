import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';
import { AccountManagementService } from './account-management.service';
import { AccountManagementController } from './account-management.controller';
import { TrainingOfficeService } from '../training-office/training-office.service';
import { TeacherAuthService } from '../teacher-auth/teacher-auth.service';
import { StudentRecordsService } from '../student-records/student-records.service';
import {
  hashPassword,
  provisionProfileAccount,
  teacherInitialPassword,
  readAccounts,
  writeAccounts,
} from '../../../shared/account-files.cjs';

describe('Quản lý tài khoản theo cấp quyền', () => {
  let root: string,
    oldEnv: NodeJS.ProcessEnv,
    office: TrainingOfficeService,
    service: AccountManagementService,
    teacher: TeacherAuthService,
    student: StudentRecordsService,
    admin: Request,
    staff: Request;
  beforeEach(() => {
    oldEnv = { ...process.env };
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'qldt-accounts-'));
    fs.mkdirSync(path.join(root, 'UI'));
    fs.mkdirSync(path.join(root, 'api'));
    process.env.QLDT_DATA_ROOT = root;
    process.env.NODE_ENV = 'test';
    delete process.env.ENABLE_LEGACY_ACCOUNT_PROVISIONING;
    process.env.AGU_SESSION_SECRET =
      'test-admin-secret-longer-than-32-characters';
    process.env.TRAINING_OFFICE_AUTH_SECRET =
      'test-office-secret-longer-than-32-characters';
    process.env.TEACHER_AUTH_SECRET =
      'test-teacher-secret-longer-than-32-characters';
    process.env.STUDENT_DEMO_AUTH_SECRET =
      'test-student-secret-longer-than-32-characters';
    fs.writeFileSync(
      path.join(root, 'UI/db.json'),
      JSON.stringify({
        students: [
          {
            maHocVien: 'S1',
            hoTen: 'Học viên 1',
            lop: 'L1',
            trinhDo: 'Thạc sĩ',
          },
          { maHocVien: 'NCS1', hoTen: 'Ngoài phạm vi', trinhDo: 'Tiến sĩ' },
        ],
        teachers: [{ shcc: 'T1', hoten: 'Giảng viên 1', t_dvi: 'Khoa' }],
      }),
    );
    fs.writeFileSync(
      path.join(root, 'api/.training-office-account.local.json'),
      JSON.stringify({
        role: 'training_office',
        username: 'office@agu.edu.vn',
        displayName: 'Cán bộ',
        passwordHash: hashPassword('OfficePass123'),
        active: true,
      }),
    );
    const body = Buffer.from(
      JSON.stringify({
        user: { role: 'admin' },
        exp: Math.floor(Date.now() / 1000) + 600,
      }),
    ).toString('base64url');
    admin = {
      headers: {
        cookie:
          'agu_session=' +
          body +
          '.' +
          crypto
            .createHmac('sha256', process.env.AGU_SESSION_SECRET)
            .update(body)
            .digest('base64url'),
      },
    } as Request;
    office = new TrainingOfficeService();
    const login = office.login('office@agu.edu.vn', 'OfficePass123', 'test');
    staff = {
      headers: { cookie: office.cookieName() + '=' + login.session },
    } as Request;
    service = new AccountManagementService(office);
    teacher = new TeacherAuthService();
    student = new StudentRecordsService();
  });
  afterEach(() => {
    for (const key of Object.keys(process.env))
      if (!(key in oldEnv)) delete process.env[key];
    Object.assign(process.env, oldEnv);
    if (
      !path
        .resolve(root)
        .startsWith(path.resolve(os.tmpdir()) + path.sep + 'qldt-accounts-')
    )
      throw new Error('Unsafe cleanup');
    fs.rmSync(root, { recursive: true });
  });
  it('tạo tài khoản email khi lưu hồ sơ, đăng nhập được và không ghi đè tài khoản cũ', () => {
    const file = path.join(root, 'UI/db.json');
    const store = JSON.parse(fs.readFileSync(file, 'utf8'));
    const sv = {
      maHocVien: 'CHNEW1',
      hoTen: 'Học viên mới',
      trinhDo: 'Thạc sĩ',
      email: 'new.student@example.edu.vn',
    };
    const gv = {
      shcc: 'GVNEW1',
      hoten: 'Nguyễn Văn Đạt',
      email: 'new.teacher@example.edu.vn',
    };
    store.students.push(sv);
    store.teachers.push(gv);
    const save = () => fs.writeFileSync(file, JSON.stringify(store));
    provisionProfileAccount('student', sv, store, 'office', save);
    provisionProfileAccount('teacher', gv, store, 'office', save);
    expect(teacherInitialPassword('  ĐẶNG  Thị Ánh  ')).toBe('dangthianh');
    const studentLogin = student.login(sv.email, 'hocvienmoi', 'test');
    expect(studentLogin.user.maHocVien).toBe(
      'CHNEW1',
    );
    expect(studentLogin.user.mustChangePassword).toBe(true);
    expect(
      teacher.login(gv.email, 'nguyenvandat', 'test').identity.teacherId,
    ).toBe('GVNEW1');
    expect(service.list(staff, { role: 'student' }).data[0].username).toBe(
      sv.email,
    );
    const before = JSON.stringify(readAccounts('teacher'));
    expect(() =>
      provisionProfileAccount('teacher', gv, store, 'office', save),
    ).toThrow();
    expect(JSON.stringify(readAccounts('teacher'))).toBe(before);
    expect(() =>
      provisionProfileAccount(
        'teacher',
        { ...gv, shcc: 'GVNEW2', email: sv.email },
        store,
        'office',
        save,
      ),
    ).toThrow();
  });
  it('hoàn tác tài khoản nếu lưu hồ sơ thất bại và nhả khóa để thử lại', () => {
    const profile = {
      shcc: 'GVNEW2',
      hoten: 'Lê Minh',
      email: 'rollback@example.edu.vn',
    };
    const store = { students: [], teachers: [profile] };
    expect(() =>
      provisionProfileAccount('teacher', profile, store, 'office', () => {
        throw new Error('Save failed');
      }),
    ).toThrow('Save failed');
    expect(readAccounts('teacher')).toHaveLength(0);
    provisionProfileAccount('teacher', profile, store, 'office', () => {});
    expect(readAccounts('teacher')).toHaveLength(1);
  });
  it('chặn tự cấp hồ sơ có email đã dùng bởi tài khoản Admin', () => {
    const profile = {
      maHocVien: 'S2',
      hoTen: 'Học viên hai',
      trinhDo: 'Thạc sĩ',
      email: 'admin.user@example.edu.vn',
    };
    const admins = readAccounts('admin');
    admins.push({
      username: profile.email,
      active: true,
    });
    writeAccounts('admin', admins);
    expect(() =>
      provisionProfileAccount(
        'student',
        profile,
        { students: [profile], teachers: [] },
        'office',
        () => {},
      ),
    ).toThrow('Email hoặc hồ sơ đã có tài khoản');
  });
  it('hồ sơ giảng viên trả metadata của chính người đăng nhập',()=>{
    const file=path.join(root,'UI/db.json'),store=JSON.parse(fs.readFileSync(file,'utf8'));
    Object.assign(store.teachers[0],{ngaySinh:'1980-01-01',maNgach:'V.07.01.02',quocGiaDaoTao:'Việt Nam',maPhanLoaiTT74:'140101'});fs.writeFileSync(file,JSON.stringify(store));
    service.create(staff,{role:'teacher',key:'T1',username:'metadata@example.edu.vn',password:'IgnoredCustomPass123'});
    const login=teacher.login('metadata@example.edu.vn','giangvien1','test');
    const changed=teacher.changePassword({headers:{cookie:teacher.cookieName()+'='+login.session}} as Request,'giangvien1','ChangedTeacher123');
    const profile=teacher.getOwnProfile({headers:{cookie:teacher.cookieName()+'='+changed.session}} as Request);
    expect(profile.metadata?.ngaySinh).toBe('1980-01-01');expect(profile.metadata?.maNgach).toBe('V.07.01.02');
    expect(JSON.stringify(profile)).not.toContain('passwordHash');
  });
  it('Admin quản lý mọi vai trò; Phòng đào tạo chỉ quản lý giảng viên/học viên', () => {
    expect(service.list(admin, { role: 'training_office' }).total).toBe(1);
    for (const role of ['teacher', 'student']) {
      expect(service.list(admin, { role }).total).toBe(0);
      expect(service.list(staff, { role }).total).toBe(0);
    }
    expect(service.list(admin, { role: 'admin' }).total).toBe(1);
    expect(() => service.list(staff, { role: 'training_office' })).toThrow(
      ForbiddenException,
    );
    expect(() => service.list(staff, { role: 'admin' })).toThrow(
      ForbiddenException,
    );
    expect(() =>
      service.list({ headers: {} } as Request, { role: 'teacher' }),
    ).toThrow(UnauthorizedException);
    expect(() => service.create(staff, { role: 'admin' })).toThrow(
      ForbiddenException,
    );
  });
  it('cấp tài khoản Admin theo email, mật khẩu tên chuẩn hóa và bắt buộc đổi lần đầu', () => {
    const created = service.create(admin, {
      role: 'admin',
      email: 'new.admin@example.edu.vn',
      name: 'Đặng Thị Ánh',
    }).data;
    expect(created.username).toBe('new.admin@example.edu.vn');
    const login = service.loginAdmin(
        'NEW.ADMIN@example.edu.vn',
        'dangthianh',
        'test',
      ),
      req = {
        headers: { cookie: `agu_session=${login.session}` },
      } as Request;
    expect(login.user.mustChangePassword).toBe(true);
    expect(require('../../../shared/account-files.cjs').readAccounts('admin'))
      .toHaveLength(1);
    expect(() => require('../common/admin-session.guard').requireAdminIdentity(req))
      .toThrow(UnauthorizedException);
    expect(
      require('../common/admin-session.guard').requireAdminIdentity(req, true)
        .username,
    ).toBe('new.admin@example.edu.vn');
    const changed = service.changeAdminPassword(
      req,
      'dangthianh',
      'StrongerPass123',
    );
    expect(changed.user.mustChangePassword).toBe(false);
    expect(
      require('../common/admin-session.guard').requireAdminIdentity(
        { headers: { cookie: `agu_session=${changed.session}` } } as Request,
      ).username,
    ).toBe('new.admin@example.edu.vn');
    expect(() =>
      require('../common/admin-session.guard').requireAdminIdentity(req, true),
    ).toThrow(UnauthorizedException);
  });
  it('nhập Excel theo từng dòng, gán vai trò và báo lỗi email/hồ sơ không khớp', () => {
    const result = service.bulkCreate(admin, {
      rows: [
        {
          role: 'training_office',
          email: 'bulk.office@example.edu.vn',
          name: 'Cán bộ Excel',
        },
        {
          role: 'student',
          email: 'S1@student.agu.edu.vn',
          name: 'Học viên 1',
        },
        {
          role: 'teacher',
          email: 'teacher@example.edu.vn',
          name: 'Giảng viên 1',
        },
        {
          role: 'student',
          email: 'not-a-profile@example.edu.vn',
          name: 'Không có hồ sơ',
        },
      ],
    });
    expect(result.created).toBe(3);
    expect(result.total).toBe(4);
    expect(result.results[3].message).toContain('khớp');
    expect(
      require('../../../shared/account-files.cjs').readAccounts('teacher')[0]
        .username,
    ).toBe('teacher@example.edu.vn');
    expect(
      service.list(admin, { role: 'student' }).data[0].username,
    ).toBe('S1@student.agu.edu.vn');
  });
  it('cấp nhiều tài khoản Phòng đào tạo và đăng nhập ngay từ trang chủ', () => {
    service.create(admin, {
      role: 'training_office',
      username: 'canbo2@agu.edu.vn',
      displayName: 'Cán bộ 2',
      password: 'IgnoredCustomPass123',
    });
    expect(
      office.login('office@agu.edu.vn', 'OfficePass123', 'test').identity
        .username,
    ).toBe('office@agu.edu.vn');
    const controller = new AccountManagementController(
        service,
        office,
        teacher,
        student,
      ),
      cookie = jest.fn();
    const result = controller.login(
      { headers: {}, ip: 'test' } as Request,
      { username: 'canbo2@agu.edu.vn', password: 'canbo2' },
      { cookie } as unknown as Response,
    );
    expect(result.user.role).toBe('training_office');
    expect(cookie.mock.calls[0][0]).toBe(office.cookieName());
    const json = JSON.stringify(
      service.list(admin, { role: 'training_office' }),
    );
    expect(json).not.toContain('passwordHash');
    expect(json).not.toContain('StaffPass123');
  });
  it('chỉ cấp tài khoản gắn một hồ sơ có sẵn và chặn trùng tên đăng nhập', () => {
    expect(() =>
      service.create(staff, { role: 'student', key: 'MISSING' }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.create(staff, { role: 'student', key: 'NCS1' }),
    ).toThrow(BadRequestException);
    service.create(staff, { role: 'student', key: 'S1' });
    const login = student.login('S1', 'hocvien1', 'test');
    expect(login.user.maHocVien).toBe('S1');
    expect(login.user.mustChangePassword).toBe(true);
    const req = {
      headers: { cookie: student.cookieName() + '=' + login.session },
    } as Request;
    expect(() => student.fromRequest(req)).toThrow(UnauthorizedException);
    expect(student.fromRequest(req, true).mustChangePassword).toBe(true);
    expect(() => service.create(staff, { role: 'student', key: 'S1' })).toThrow(
      ConflictException,
    );
    expect(() =>
      service.create(staff, {
        role: 'teacher',
        key: 'T1',
        username: 's1@agu.edu.vn',
      }),
    ).toThrow(ConflictException);
    service.create(staff, {
      role: 'teacher',
      key: 'T1',
      username: 'gv1@agu.edu.vn',
    });
    expect(
      teacher.login('gv1@agu.edu.vn', 'giangvien1', 'test').identity.teacherId,
    ).toBe('T1');
    expect(
      service.list(staff, { role: 'student', candidates: 'true' }).data,
    ).toHaveLength(0);
  });
  it('đăng nhập không tự tạo tài khoản khi chưa được cấp', () => {
    expect(() => student.login('S1', 'S1', 'test')).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      teacher.login('giangvien1@teacher.agu.edu.vn', 'T1', 'test'),
    ).toThrow(UnauthorizedException);
    expect(readAccounts('student')).toHaveLength(0);
    expect(readAccounts('teacher')).toHaveLength(0);
  });
  it('khóa, mở khóa và đặt lại mật khẩu học viên thu hồi phiên cũ, không khôi phục tài khoản bằng đăng nhập', () => {
    const created = service.create(staff, { role: 'student', key: 'S1' }).data;
    const first = student.login('S1', 'hocvien1', 'test');
    const req = {
      headers: { cookie: student.cookieName() + '=' + first.session },
    } as Request;
    const locked = service.update(staff, {
      role: 'student',
      key: 'S1',
      revision: created.revision,
      action: 'status',
      active: false,
    }).data;
    expect(() => student.fromRequest(req)).toThrow(UnauthorizedException);
    expect(() => student.login('S1', 'hocvien1', 'other')).toThrow(
      UnauthorizedException,
    );
    const unlocked = service.update(staff, {
      role: 'student',
      key: 'S1',
      revision: locked.revision,
      action: 'status',
      active: true,
    }).data;
    expect(() => student.fromRequest(req)).toThrow(UnauthorizedException);
    const changedLogin = student.login('S1', 'hocvien1', 'before-reset'),
      changedRequest = {
        headers: {
          cookie: student.cookieName() + '=' + changedLogin.session,
        },
      } as Request;
    student.changePassword(changedRequest, 'hocvien1', 'ChangedStudent123');
    const resetRow = service.list(staff, { role: 'student' }).data[0];
    service.update(staff, {
      role: 'student',
      key: 'S1',
      revision: resetRow.revision,
      action: 'reset-password',
    });
    expect(() => student.login('S1', 'ChangedStudent123', 'new')).toThrow(
      UnauthorizedException,
    );
    expect(student.login('S1', 'hocvien1', 'new').user.maHocVien).toBe(
      'S1',
    );
  });
  it('sửa tên đăng nhập giảng viên, đổi mật khẩu và khóa thu hồi phiên cũ', () => {
    let row = service.create(staff, {
      role: 'teacher',
      key: 'T1',
      username: 'teacher1@agu.edu.vn',
    }).data;
    const first = teacher.login(row.username, 'giangvien1', 'test'),
      req = {
        headers: { cookie: teacher.cookieName() + '=' + first.session },
      } as Request;
    row = service.update(staff, {
      role: 'teacher',
      key: 'T1',
      revision: row.revision,
      action: 'edit',
      username: 'newteacher@agu.edu.vn',
    }).data;
    expect(() => teacher.fromRequest(req)).toThrow(UnauthorizedException);
    expect(() => teacher.login('teacher1@agu.edu.vn', 'T1', 'a')).toThrow(
      UnauthorizedException,
    );
    row =     service.update(staff, {
      role: 'teacher',
      key: 'T1',
      revision: row.revision,
      action: 'reset-password',
    }).data;
    const latest = teacher.login(row.username, 'giangvien1', 'b'),
      request = {
        headers: { cookie: teacher.cookieName() + '=' + latest.session },
      } as Request;
    service.update(staff, {
      role: 'teacher',
      key: 'T1',
      revision: row.revision,
      action: 'status',
      active: false,
    });
    expect(() => teacher.fromRequest(request)).toThrow(UnauthorizedException);
  });
  it('đặt lại mật khẩu hoặc khóa Phòng đào tạo làm mất hiệu lực quyền quản lý', () => {
    let row = service.list(admin, { role: 'training_office' }).data[0];
    row = service.update(admin, {
      role: 'training_office',
      key: row.key,
      revision: row.revision,
      action: 'reset-password',
    }).data;
    expect(() => service.list(staff, { role: 'student' })).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      office.login('office@agu.edu.vn', 'OfficePass123', 'a'),
    ).toThrow(UnauthorizedException);
    const login =         office.login('office@agu.edu.vn', 'canbo', 'b'),
      req = {
        headers: { cookie: office.cookieName() + '=' + login.session },
      } as Request;
    service.update(admin, {
      role: 'training_office',
      key: row.key,
      revision: row.revision,
      action: 'status',
      active: false,
    });
    expect(() => office.fromRequest(req)).toThrow(UnauthorizedException);
  });
  it('giữ kiểm tra phiên bản, chống ghi đè và không trả hash/mật khẩu', () => {
    service.create(staff, { role: 'student', key: 'S1' });
    service.update(staff, {
      role: 'student',
      key: 'S1',
      revision: 0,
      action: 'status',
      active: false,
    });
    expect(() =>
      service.update(staff, {
        role: 'student',
        key: 'S1',
        revision: 0,
        action: 'status',
        active: true,
      }),
    ).toThrow(ConflictException);
    const first = readAccounts('student'),
      stale = readAccounts('student');
    first[0].sessionVersion++;
    writeAccounts('student', first);
    expect(() => writeAccounts('student', stale)).toThrow('đã thay đổi');
    expect(
      JSON.stringify(service.list(staff, { role: 'student' })),
    ).not.toContain('scrypt$');
  });
  it('tài khoản đã được cấp đăng nhập production không cần bật chế độ demo', () => {
    service.create(staff, { role: 'student', key: 'S1' });
    process.env.NODE_ENV = 'production';
    delete process.env.ENABLE_DEMO_STUDENT_AUTH;
    expect(student.login('S1', 'hocvien1', 'p').user.maHocVien).toBe('S1');
  });
  it('không cấp tài khoản trùng tên Admin được cấu hình riêng', () => {
    process.env.AGU_ADMIN_USERNAME = 'root.it@agu.edu.vn';
    expect(() =>
      service.create(staff, {
        role: 'teacher',
        key: 'T1',
        username: 'root.it@agu.edu.vn',
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      service.create(admin, {
        role: 'training_office',
        username: 'root.it@agu.edu.vn',
        displayName: 'Office',
        password: 'OfficePass123',
      }),
    ).toThrow(BadRequestException);
    expect(readAccounts('teacher')).toHaveLength(0);
  });
});
