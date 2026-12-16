import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
import {
  studentAccountBlocked,
  syncStudentAccountStatus,
  readAccounts,
  mutateAccounts,
  hashPassword,
  teacherInitialPassword,
} from '../../../shared/account-files.cjs';
import { isMasterStudent } from '../../../shared/masters-scope.cjs';
import { nextTeacherUsername } from '../../../shared/teacher-account-username.cjs';
import { readStore, studentCode, projectRoot } from '../common/data-store';
import { requireAdminIdentity } from '../common/admin-session.guard';
import { adminSessionSecret } from '../../../shared/admin-session-secret.cjs';
import { TrainingOfficeService } from '../training-office/training-office.service';

type Role =
  | 'admin'
  | 'student'
  | 'teacher'
  | 'training_office'
  | 'exam_office';
// Tài khoản cán bộ không gắn hồ sơ, chỉ Admin được quản lý.
const isStaff = (role: Role) =>
  role === 'admin' || role === 'training_office' || role === 'exam_office';
const norm = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
@Injectable()
export class AccountManagementService {
  private readonly adminAttempts = new Map<
    string,
    { count: number; until: number }
  >();

  constructor(private readonly office: TrainingOfficeService) {}
  private authorize(
    req: Request,
    role: unknown,
  ): { role: Role; actor: string } {
    if (
      !['admin', 'student', 'teacher', 'training_office', 'exam_office'].includes(
        String(role),
      )
    )
      throw new BadRequestException('Loại tài khoản không hợp lệ.');
    let admin = false;
    let adminUsername = 'admin';
    try {
      adminUsername = String(requireAdminIdentity(req).username || 'admin');
      admin = true;
    } catch {}
    if (admin) {
      return { role: role as Role, actor: adminUsername };
    }
    const user = this.office.fromRequest(req);
    if (isStaff(role as Role))
      throw new ForbiddenException(
        'Chỉ Admin được quản lý tài khoản nhóm này.',
      );
    return { role: role as Role, actor: user.username };
  }
  private key(role: Role, row: any) {
    return String(
      role === 'student'
        ? String(row.maHocVien).toUpperCase()
        : role === 'teacher'
          ? row.teacherId
          : row.username,
    );
  }
  private profiles(role: Role) {
    const store = readStore();
    return role === 'student'
      ? store.students.filter(isMasterStudent).map((s) => ({
          key: studentCode(s),
          name: String(s.hoTen || s.ho_ten || s.HO_TEN || studentCode(s)),
          classCode: String(s.lop || ''),
          email: String(s.email || `${studentCode(s)}@student.agu.edu.vn`),
          blocked: studentAccountBlocked(s),
        }))
      : role === 'teacher'
        ? store.teachers.map((t) => ({
            key: String(t.shcc || t.id || '').trim(),
            name: String(t.hoten || t.hoTen || ''),
            classCode: String(t.t_dvi || ''),
            email: String(t.email || ''),
          }))
        : [];
  }
  private visible(role: Role, row: any, profiles = this.profiles(role)) {
    const key = this.key(role, row),
      profile = profiles.find((p) => p.key === key);
    return {
      key,
      role,
      username:
        role === 'student'
          ? profile?.email || row.username || key
          : String(row.username),
      name:
        isStaff(role)
          ? String(row.displayName)
          : profile?.name || String(row.hoTen || key),
      profileExists: isStaff(role) || !!profile,
      classCode: profile?.classCode || '',
      email: profile?.email || String(row.username || ''),
      active: !!row.active && !(profile as any)?.blocked,
      statusBlocked: !!(profile as any)?.blocked,
      protected: !!row.protected,
      revision: row.revision ?? 0,
      updatedAt: row.updatedAt || null,
    };
  }
  private configuredAdmin() {
    const configPath = path.join(projectRoot(), 'UI', '.env.local');
    const config = fs.existsSync(configPath)
      ? parse(fs.readFileSync(configPath))
      : {};
    const username = norm(
      process.env.AGU_ADMIN_USERNAME ||
        config.AGU_ADMIN_USERNAME ||
        process.env.AGU_DEMO_ADMIN_USERNAME ||
        config.AGU_DEMO_ADMIN_USERNAME ||
        'admin',
    );
    return {
      username,
      aliases:
        username === 'admin'
          ? ['admin', 'admin@agu.edu.vn', 'admin@student.agu.edu.vn']
          : [username],
    };
  }
  private profileEmail(
    role: Role,
    profile: { key: string; name: string; email?: string },
  ) {
    if (profile.email) return norm(profile.email);
    if (role === 'student')
      return `${profile.key.toLowerCase()}@student.agu.edu.vn`;
    if (role === 'teacher') {
      const usernames = new Set(
        readAccounts('teacher').map((account) => norm(account.username)),
      );
      return nextTeacherUsername(profile.name, usernames);
    }
    return '';
  }
  list(req: Request, query: Record<string, string | undefined>) {
    const { role } = this.authorize(req, query.role);
    if (role === 'student') syncStudentAccountStatus(readStore());
    const accounts = readAccounts(role),
      profiles = this.profiles(role),
      q = norm(query.q);
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    if (query.candidates === 'true') {
      if (isStaff(role))
        return { success: true, data: [], total: 0 };
      const used = new Set(accounts.map((a) => this.key(role, a))),
        usernames = new Set(
          readAccounts('teacher').map((a) => norm(a.username)),
        );
      const candidates = profiles.filter(
        (p) =>
          p.key &&
          p.name &&
          !used.has(p.key) &&
          norm(`${p.key} ${p.name} ${p.classCode}`).includes(q),
      );
      return {
        success: true,
        total: candidates.length,
        data: candidates.slice(0, 50).map((p) => ({
          ...p,
          email: this.profileEmail(role, p),
          username: this.profileEmail(role, p),
        })),
      };
    }
    if (role === 'admin') {
      const configured = this.configuredAdmin();
      if (!accounts.some((a) => norm(a.username) === configured.username)) {
        accounts.unshift({
          role: 'admin',
          username: configured.username,
          displayName: 'Quản trị hệ thống (cấu hình máy chủ)',
          active: true,
          protected: true,
        });
      }
    }
    const data = accounts
      .map((a) => this.visible(role, a, profiles))
      .filter(
        (a) =>
          norm(`${a.key} ${a.username} ${a.name} ${a.classCode}`).includes(q) &&
          (!query.status ||
            query.status === 'all' ||
            a.active === (query.status === 'active')),
      )
      .sort((a, b) => a.username.localeCompare(b.username, 'vi'));
    const totalPages = Math.max(1, Math.ceil(data.length / 20)),
      current = Math.min(page, totalPages);
    return {
      success: true,
      data: data.slice((current - 1) * 20, current * 20),
      total: data.length,
      page: current,
      totalPages,
    };
  }
  private username(value: unknown, role: Role, exceptKey?: string) {
    const username = norm(value);
    const configured = this.configuredAdmin();
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) ||
      [...configured.aliases, 'admin', 'admin@agu.edu.vn', 'admin@student.agu.edu.vn'].includes(username)
    )
      throw new BadRequestException(
        'Tên đăng nhập phải là email hợp lệ và không trùng Admin.',
      );
    for (const group of ['admin', 'teacher', 'training_office', 'exam_office'] as Role[])
      if (
        readAccounts(group).some(
          (a) =>
            norm(a.username) === username &&
            !(group === role && this.key(group, a) === exceptKey),
        )
      )
        throw new ConflictException('Tên đăng nhập đã tồn tại.');
    if (
      this.profiles('student').some(
        (p) =>
          p.key !== exceptKey &&
          [
            norm(p.key),
            norm(p.email),
            norm(p.key + '@agu.edu.vn'),
            norm(p.key + '@student.agu.edu.vn'),
          ].includes(username),
      )
    )
      throw new ConflictException('Email đã thuộc hồ sơ học viên khác.');
    for (const group of ['student', 'teacher'] as Role[])
      if (
        this.profiles(group).some(
          (p) =>
            (group !== role || p.key !== exceptKey) &&
            norm(p.email) === username,
        )
      )
        throw new ConflictException('Email đã thuộc hồ sơ người dùng khác.');
    return username;
  }
  private transaction<T>(role: Role, operation: (rows: any[]) => T) {
    try {
      return mutateAccounts(role, operation);
    } catch (error) {
      if ((error as any)?.code === 'ACCOUNT_CONFLICT')
        throw new ConflictException((error as Error).message);
      throw error;
    }
  }
  create(req: Request, input: any) {
    const { role, actor } = this.authorize(req, input?.role);
    return this.transaction(role, (rows) => {
      const needsProfile = role === 'student' || role === 'teacher';
      const profile = needsProfile
        ? this.profiles(role).filter((p) => {
            const email = norm(input?.email || input?.username);
            return (
              p.key &&
              p.name &&
              (p.key === String(input?.key || '').trim() ||
                (email && this.profileEmail(role, p) === email) ||
                (role === 'teacher' &&
                  !p.email &&
                  norm(input?.name) === norm(p.name)))
            );
          })
        : [];
      if (needsProfile && profile.length !== 1)
        throw new BadRequestException(
          'Email phải khớp duy nhất với hồ sơ học viên/giảng viên đang có.',
        );
      const p = profile[0],
        suppliedEmail = norm(input?.email || input?.username),
        expectedEmail = needsProfile
          ? this.profileEmail(role, p!)
          : '',
        email =
          role === 'teacher' && suppliedEmail && !p?.email
            ? suppliedEmail
            : expectedEmail || suppliedEmail,
        displayName = String(
          input?.name || input?.displayName || p?.name || '',
        ).trim(),
        username = this.username(email, role, p?.key),
        key = needsProfile ? p!.key : username;
      if (
        needsProfile &&
        suppliedEmail &&
        expectedEmail &&
        (role === 'student' || !!p?.email) &&
        suppliedEmail !== expectedEmail
      )
        throw new BadRequestException(
          'Email không khớp với email của hồ sơ đã chọn.',
        );
      if (rows.some((a) => this.key(role, a) === key))
        throw new ConflictException('Email/hồ sơ này đã có tài khoản.');
      if (
        isStaff(role) &&
        (!displayName || displayName.length > 150)
      )
        throw new BadRequestException(
          'Nhập họ tên người dùng (tối đa 150 ký tự).',
        );
      if (
        needsProfile &&
        input?.name &&
        norm(input.name) !== norm(p!.name)
      )
        throw new BadRequestException(
          'Họ tên trong Excel không khớp với hồ sơ hiện có.',
        );
      const initialPassword = teacherInitialPassword(displayName);
      if (!initialPassword || initialPassword.length > 128)
        throw new BadRequestException(
          'Họ tên không hợp lệ để tạo mật khẩu ban đầu.',
        );
      const now = new Date().toISOString(),
        common = {
          passwordHash: hashPassword(initialPassword),
          active: role !== 'student' || !(p as any)?.blocked,
          sessionVersion: 0,
          revision: 0,
          mustChangePassword: true,
          createdAt: now,
          createdBy: actor,
          updatedAt: now,
          updatedBy: actor,
          managementHistory: [{ action: 'create', actor, at: now }],
        };
      const row =
        role === 'student'
          ? { ...common, maHocVien: key }
          : role === 'teacher'
            ? {
                ...common,
                teacherId: key,
                shcc: key,
                hoTen: p!.name,
                username,
              }
            : { ...common, role, username, displayName };
      rows.push(row);
      return { success: true, data: this.visible(role, row) };
    });
  }
  bulkCreate(req: Request, input: any) {
    if (!Array.isArray(input?.rows) || !input.rows.length)
      throw new BadRequestException('Excel chưa có dòng tài khoản hợp lệ.');
    if (input.rows.length > 500)
      throw new BadRequestException('Mỗi lần chỉ nhập tối đa 500 tài khoản.');
    const results: Array<{
      row: number;
      email: string;
      role: string;
      message: string;
    }> = [];
    for (const [index, raw] of input.rows.entries()) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        results.push({
          row: index + 2,
          email: '',
          role: '',
          message: 'Dòng dữ liệu không hợp lệ.',
        });
        continue;
      }
      const row = raw as Record<string, unknown>;
      try {
        this.create(req, row);
        results.push({
          row: index + 2,
          email: String(row.email || row.username || ''),
          role: String(row.role || ''),
          message: 'Đã tạo tài khoản.',
        });
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        results.push({
          row: index + 2,
          email: String(row.email || row.username || ''),
          role: String(row.role || ''),
          message: error.message,
        });
      }
    }
    return {
      success: true,
      created: results.filter((result) => result.message === 'Đã tạo tài khoản.')
        .length,
      total: results.length,
      results,
    };
  }
  private adminUser(account: any) {
    return {
      role: 'admin' as const,
      username: account.username,
      email: account.username,
      hoTen: account.displayName,
      mustChangePassword: !!account.mustChangePassword,
    };
  }
  private adminSession(account: any) {
    const body = Buffer.from(
      JSON.stringify({
        user: this.adminUser(account),
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 8,
        nonce: crypto.randomBytes(16).toString('hex'),
        v: account.sessionVersion ?? 0,
      }),
    ).toString('base64url');
    const signature = crypto
      .createHmac('sha256', adminSessionSecret())
      .update(body)
      .digest('base64url');
    return `${body}.${signature}`;
  }
  private matchesAdminPassword(password: string, encoded: string) {
    const [algorithm, salt, digest, ...extra] = encoded.split('$');
    if (
      algorithm !== 'scrypt' ||
      extra.length ||
      !/^[a-f0-9]{32}$/.test(salt || '') ||
      !/^[a-f0-9]{128}$/.test(digest || '')
    )
      return false;
    return crypto.timingSafeEqual(
      crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64),
      Buffer.from(digest, 'hex'),
    );
  }
  loginAdmin(username: unknown, password: unknown, ip: string) {
    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      !username.trim() ||
      !password ||
      username.length > 200 ||
      password.length > 200
    )
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng.');
    const normalized = norm(username),
      throttleKey = `${ip}:${normalized}`,
      now = Date.now(),
      previous = this.adminAttempts.get(throttleKey);
    if (previous && previous.until > now && previous.count >= 5)
      throw new UnauthorizedException('Tạm khóa đăng nhập 15 phút.');
    const account = readAccounts('admin').find(
      (row) => norm(row.username) === normalized && row.active,
    );
    if (
      !account ||
      !this.matchesAdminPassword(password, String(account.passwordHash || ''))
    ) {
      this.adminAttempts.set(throttleKey, {
        count: previous && previous.until > now ? previous.count + 1 : 1,
        until: now + 15 * 60_000,
      });
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không đúng.');
    }
    this.adminAttempts.delete(throttleKey);
    return { user: this.adminUser(account), session: this.adminSession(account) };
  }
  adminMe(req: Request) {
    return requireAdminIdentity(req, true);
  }
  changeAdminPassword(
    req: Request,
    currentPassword: unknown,
    newPassword: unknown,
  ) {
    if (
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.trim().length < 8 ||
      newPassword.length > 128 ||
      currentPassword === newPassword
    )
      throw new BadRequestException(
        'Mật khẩu mới cần từ 8 đến 128 ký tự và khác mật khẩu hiện tại.',
      );
    const identity = requireAdminIdentity(req, true);
    if (!identity.username)
      throw new ForbiddenException(
        'Tài khoản Admin gốc được quản lý trong cấu hình máy chủ.',
      );
    return this.transaction('admin', (rows) => {
      const account = rows.find(
        (row) => norm(row.username) === norm(identity.username),
      );
      if (
        !account ||
        !account.active ||
        !this.matchesAdminPassword(
          currentPassword,
          String(account.passwordHash || ''),
        )
      )
        throw new UnauthorizedException('Mật khẩu hiện tại không đúng.');
      account.passwordHash = hashPassword(newPassword);
      account.mustChangePassword = false;
      account.sessionVersion = (account.sessionVersion ?? 0) + 1;
      account.revision = (account.revision ?? 0) + 1;
      account.updatedAt = new Date().toISOString();
      account.updatedBy = identity.username;
      return {
        user: this.adminUser(account),
        session: this.adminSession(account),
      };
    });
  }
  update(req: Request, input: any) {
    const { role, actor } = this.authorize(req, input?.role);
    return this.transaction(role, (rows) => {
      const matches = rows.filter((a) => this.key(role, a) === input?.key);
      if (matches.length !== 1)
        throw new NotFoundException('Không tìm thấy một tài khoản duy nhất.');
      const row = matches[0];
      if (
        !Number.isInteger(input?.revision) ||
        input.revision !== (row.revision ?? 0)
      )
        throw new ConflictException(
          'Tài khoản đã thay đổi. Hãy tải lại trước khi thao tác.',
        );
      const action = input?.action;
      if (action === 'status') {
        if (typeof input.active !== 'boolean')
          throw new BadRequestException('Trạng thái không hợp lệ.');
        if (role === 'student' && input.active && (this.profiles(role).find(p => p.key === this.key(role, row)) as any)?.blocked)
          throw new BadRequestException('Không thể mở khóa học viên đã tốt nghiệp, thôi học hoặc xóa tên. Hãy kiểm tra hồ sơ học tập trước.');
        if (role === 'admin' && !input.active && row.username === actor)
          throw new BadRequestException(
            'Không thể khóa tài khoản Admin đang đăng nhập.',
          );
        if (
          role === 'admin' &&
          !input.active &&
          rows.filter((account) => account.active && account.username !== row.username)
            .length === 0
        )
          throw new BadRequestException(
            'Không thể khóa Admin đang hoạt động cuối cùng.',
          );
        row.active = input.active;
      } else if (action === 'reset-password') {
        const profile = this.profiles(role).find(
          (item) => item.key === this.key(role, row),
        );
        const name =
          isStaff(role)
            ? row.displayName
            : profile?.name || row.hoTen || this.key(role, row);
        row.passwordHash = hashPassword(teacherInitialPassword(name));
        row.mustChangePassword = true;
      }
      else if (action === 'edit') {
        if (role !== 'student')
          row.username = this.username(
            input.username,
            role,
            this.key(role, row),
          );
        if (isStaff(role)) {
          const name = String(input.name || input.displayName || '').trim();
          if (!name || name.length > 150)
            throw new BadRequestException('Họ tên người dùng không hợp lệ.');
          row.displayName = name;
        }
        if (role === 'student')
          throw new BadRequestException(
            'Tên đăng nhập học viên theo mã/email trong hồ sơ; chỉnh thông tin tại Quản lý học viên.',
          );
      } else throw new BadRequestException('Thao tác không hợp lệ.');
      row.sessionVersion = (row.sessionVersion ?? 0) + 1;
      row.revision = (row.revision ?? 0) + 1;
      row.updatedAt = new Date().toISOString();
      row.updatedBy = actor;
      row.managementHistory ??= [];
      row.managementHistory.push({
        action,
        actor,
        at: row.updatedAt,
        revision: row.revision,
      });
      return { success: true, data: this.visible(role, row) };
    });
  }
}
