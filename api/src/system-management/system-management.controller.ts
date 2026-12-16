import { Controller, Get, Header, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { requireAdminIdentity } from '../common/admin-session.guard';
import { readAccounts } from '../../../shared/account-files.cjs';
import { readStore } from '../common/data-store';
import { projectRoot } from '../../../shared/system-store.cjs';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
@Controller('api/system-management')
export class SystemManagementController {
  @Get('overview')
  @Header('Cache-Control', 'private, no-store')
  overview(@Req() req: Request) {
    requireAdminIdentity(req);
    const groups = ['admin', 'training_office', 'exam_office', 'teacher', 'student'].map((role) => {
      const rows = readAccounts(role);
      if (role === 'admin') {
        const configPath = path.join(projectRoot(), 'UI', '.env.local');
        const config = fs.existsSync(configPath)
          ? parse(fs.readFileSync(configPath))
          : {};
        const configured = String(
          process.env.AGU_ADMIN_USERNAME ||
            config.AGU_ADMIN_USERNAME ||
            process.env.AGU_DEMO_ADMIN_USERNAME ||
            config.AGU_DEMO_ADMIN_USERNAME ||
            'admin',
        )
          .trim()
          .toLowerCase();
        if (!rows.some((account) => String(account.username).toLowerCase() === configured))
          rows.push({ username: configured, active: true });
      }
      return {
        role,
        total: rows.length,
        active: rows.filter((r) => r.active).length,
        locked: rows.filter((r) => !r.active).length,
      };
    });
    return { success: true, groups };
  }
  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  history(@Req() req: Request, @Query() query: Record<string, string>) {
    requireAdminIdentity(req);
    const store = readStore();
    const sources: Record<string, string> = {
      studentHistory: 'hoc_vien',
      teacherHistory: 'giang_vien',
      assignmentHistory: 'phan_cong',
      gradeHistory: 'bang_diem',
      scheduleHistory: 'thoi_khoa_bieu',
      documentHistory: 'ho_so',
      thesisHistory: 'luan_van',
    };
    const rows = Object.entries(sources).flatMap(([key, entity]) =>
      (store[key] || []).map((row) => ({
        entity,
        action: String(row.action || ''),
        actor: String(row.actor || ''),
        recordId: String(row.code || row.assignmentId || row.documentId || ''),
        at: String(row.at || ''),
        revision: row.revision ?? null,
      })),
    );
    for (const role of ['admin', 'training_office', 'exam_office', 'teacher', 'student'])
      for (const account of readAccounts(role))
        for (const entry of account.managementHistory || [])
          rows.push({
            entity: 'tai_khoan_' + role,
            action: String(entry.action || ''),
            actor: String(entry.actor || ''),
            recordId: String(
              account.username || account.maHocVien || account.teacherId || '',
            ),
            at: String(entry.at || ''),
            revision: entry.revision ?? null,
          });
    const q = String(query.q || '')
        .trim()
        .toLowerCase(),
      filtered = rows
        .filter((row) =>
          Object.values(row).some((value) =>
            String(value ?? '')
              .toLowerCase()
              .includes(q),
          ),
        )
        .sort((a, b) => b.at.localeCompare(a.at));
    const totalPages = Math.max(1, Math.ceil(filtered.length / 20)),
      page = Math.min(
        totalPages,
        Math.max(1, Math.floor(Number(query.page) || 1)),
      );
    return {
      success: true,
      data: filtered.slice((page - 1) * 20, page * 20),
      total: filtered.length,
      page,
      totalPages,
    };
  }
}
