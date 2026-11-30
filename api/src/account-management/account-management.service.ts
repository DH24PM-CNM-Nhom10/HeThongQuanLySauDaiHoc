import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
import {
  readAccounts,
  mutateAccounts,
  hashPassword,
} from '../../../shared/account-files.cjs';
import { isMasterStudent } from '../../../shared/masters-scope.cjs';
import { nextTeacherUsername } from '../../../shared/teacher-account-username.cjs';
import { readStore, studentCode, projectRoot } from '../common/data-store';
import { requireAdminIdentity } from '../common/admin-session.guard';
import { TrainingOfficeService } from '../training-office/training-office.service';

type Role = 'student' | 'teacher' | 'training_office';
const norm = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
@Injectable()
export class AccountManagementService {
  constructor(private readonly office: TrainingOfficeService) {}
  private authorize(
    req: Request,
    role: unknown,
  ): { role: Role; actor: string } {
    if (!['student', 'teacher', 'training_office'].includes(String(role)))
      throw new BadRequestException('Loại tài khoản không hợp lệ.');
    let admin = false;
    try {
      requireAdminIdentity(req);
      admin = true;
    } catch {}
    if (admin) {
      if (role !== 'training_office')
        throw new ForbiddenException(
          'Admin chỉ quản lý tài khoản Phòng đào tạo.',
        );
      return { role: role as Role, actor: 'admin' };
    }
    const user = this.office.fromRequest(req);
    if (role === 'training_office')
      throw new ForbiddenException(
        'Chỉ Admin được quản lý tài khoản Phòng đào tạo.',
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
          email: String(s.email || ''),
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
        role === 'training_office'
          ? String(row.displayName)
          : profile?.name || String(row.hoTen || key),
      profileExists: role === 'training_office' || !!profile,
      classCode: profile?.classCode || '',
      email: profile?.email || '',
      active: !!row.active,
      revision: row.revision ?? 0,
      updatedAt: row.updatedAt || null,
    };
  }
  list(req: Request, query: Record<string, string | undefined>) {
    const { role } = this.authorize(req, query.role),
      accounts = readAccounts(role),
      profiles = this.profiles(role),
      q = norm(query.q);
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    if (query.candidates === 'true') {
      if (role === 'training_office')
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
          username:
            role === 'teacher' ? nextTeacherUsername(p.name, usernames) : p.key,
        })),
      };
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
    const configPath = path.join(projectRoot(), 'UI', '.env.local');
    const config = fs.existsSync(configPath)
      ? parse(fs.readFileSync(configPath))
      : {};
    const adminName = norm(
      process.env.AGU_ADMIN_USERNAME ||
        config.AGU_ADMIN_USERNAME ||
        process.env.AGU_DEMO_ADMIN_USERNAME ||
        config.AGU_DEMO_ADMIN_USERNAME ||
        'admin',
    );
    if (
      !/^[a-z0-9][a-z0-9._+@-]{2,199}$/.test(username) ||
      [
        adminName,
        'admin',
        'admin@agu.edu.vn',
        'admin@student.agu.edu.vn',
      ].includes(username)
    )
      throw new BadRequestException(
        'Tên đăng nhập phải từ 3–200 ký tự hợp lệ và không trùng Admin.',
      );
    for (const group of ['teacher', 'training_office'] as Role[])
      if (
        readAccounts(group).some(
          (a) =>
            norm(a.username) === username &&
            !(group === role && this.key(group, a) === exceptKey),
        )
      )
        throw new ConflictException('Tên đăng nhập đã tồn tại.');
    if (
      this.profiles('student').some((p) =>
        [
          norm(p.key),
          norm(p.email),
          norm(p.key + '@agu.edu.vn'),
          norm(p.key + '@student.agu.edu.vn'),
        ].includes(username),
      )
    )
      throw new ConflictException(
        'Tên đăng nhập trùng tài khoản/địa chỉ của học viên.',
      );
    return username;
  }
  private password(value: unknown, fallback?: string) {
    if (value === undefined || value === '') {
      if (fallback) return fallback;
      throw new BadRequestException('Nhập mật khẩu tài khoản Phòng đào tạo.');
    }
    if (
      typeof value !== 'string' ||
      value.trim().length < 8 ||
      value.length > 128
    )
      throw new BadRequestException('Mật khẩu tự nhập cần từ 8 đến 128 ký tự.');
    return value;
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
      const profile =
        role === 'training_office'
          ? null
          : this.profiles(role).filter(
              (p) =>
                p.key && p.name && p.key === String(input?.key || '').trim(),
            );
      if (profile && profile.length !== 1)
        throw new BadRequestException(
          'Chọn một hồ sơ có sẵn và có mã duy nhất trong hệ thống.',
        );
      const p = profile?.[0],
        username =
          role === 'student' ? p!.key : this.username(input?.username, role);
      const key = role === 'training_office' ? username : p!.key;
      if (rows.some((a) => this.key(role, a) === key))
        throw new ConflictException('Hồ sơ này đã có tài khoản.');
      const displayName = String(input?.displayName || '').trim();
      if (
        role === 'training_office' &&
        (!displayName || displayName.length > 150)
      )
        throw new BadRequestException(
          'Nhập họ tên cán bộ Phòng đào tạo (tối đa 150 ký tự).',
        );
      const now = new Date().toISOString(),
        common = {
          passwordHash: hashPassword(this.password(input?.password, p?.key)),
          active: true,
          sessionVersion: 0,
          revision: 0,
          createdAt: now,
          createdBy: actor,
          updatedAt: now,
          updatedBy: actor,
          managementHistory: [{ action: 'create', actor, at: now }],
        };
      const row =
        role === 'student'
          ? { ...common, maHocVien: key, mustChangePassword: false }
          : role === 'teacher'
            ? {
                ...common,
                teacherId: key,
                shcc: key,
                hoTen: p!.name,
                username,
                mustChangePassword: false,
              }
            : { ...common, role, username, displayName };
      rows.push(row);
      return { success: true, data: this.visible(role, row) };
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
        row.active = input.active;
      } else if (action === 'reset-password')
        row.passwordHash = hashPassword(
          this.password(
            input.password,
            role === 'training_office' ? undefined : this.key(role, row),
          ),
        );
      else if (action === 'edit') {
        if (role !== 'student')
          row.username = this.username(
            input.username,
            role,
            this.key(role, row),
          );
        if (role === 'training_office') {
          const name = String(input.displayName || '').trim();
          if (!name || name.length > 150)
            throw new BadRequestException('Họ tên cán bộ không hợp lệ.');
          row.displayName = name;
        }
        if (role === 'student')
          throw new BadRequestException(
            'Tên đăng nhập học viên theo mã/email trong hồ sơ; chỉnh thông tin tại Quản lý học viên.',
          );
      } else throw new BadRequestException('Thao tác không hợp lệ.');
      row.sessionVersion = (row.sessionVersion ?? 0) + 1;
      row.revision = (row.revision ?? 0) + 1;
      row.mustChangePassword = false;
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
