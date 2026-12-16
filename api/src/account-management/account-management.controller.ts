import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AccountManagementService } from './account-management.service';
import { TrainingOfficeService } from '../training-office/training-office.service';
import { ExamOfficeService } from '../exam-office/exam-office.service';
import { TeacherAuthService } from '../teacher-auth/teacher-auth.service';
import { StudentRecordsService } from '../student-records/student-records.service';
import { readAccounts } from '../../../shared/account-files.cjs';

@Controller('api/account-management')
export class AccountManagementController {
  constructor(
    private readonly accounts: AccountManagementService,
    private readonly office: TrainingOfficeService,
    private readonly teacher: TeacherAuthService,
    private readonly student: StudentRecordsService,
    private readonly exam: ExamOfficeService,
  ) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Req() req: Request, @Query() query: Record<string, string>) {
    return this.accounts.list(req, query);
  }
  @Post()
  @Header('Cache-Control', 'private, no-store')
  create(@Req() req: Request, @Body() body: unknown) {
    return this.accounts.create(req, body);
  }
  @Patch()
  @Header('Cache-Control', 'private, no-store')
  update(@Req() req: Request, @Body() body: unknown) {
    return this.accounts.update(req, body);
  }
  @Post('bulk')
  @Header('Cache-Control', 'private, no-store')
  bulkCreate(@Req() req: Request, @Body() body: unknown) {
    return this.accounts.bulkCreate(req, body);
  }
  @Get('me')
  @Header('Cache-Control', 'private, no-store')
  me(@Req() req: Request) {
    return { success: true, user: this.accounts.adminMe(req) };
  }
  @Post('change-password')
  @Header('Cache-Control', 'private, no-store')
  changeAdminPassword(
    @Req() req: Request,
    @Body() body: { currentPassword?: unknown; newPassword?: unknown },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = this.accounts.changeAdminPassword(
      req,
      body?.currentPassword,
      body?.newPassword,
    );
    res.cookie('agu_session', result.session, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
    });
    return { success: true, user: result.user };
  }
  @Post('login')
  @Header('Cache-Control', 'private, no-store')
  login(
    @Req() req: Request,
    @Body() body: { username?: unknown; password?: unknown },
    @Res({ passthrough: true }) res: Response,
  ) {
    const name =
      typeof body?.username === 'string'
        ? body.username.trim().toLowerCase()
        : '';
    let user: any, session: string, cookie: string, maxAge: number;
    if (
      readAccounts('admin').some(
        (a) => String(a.username).toLowerCase() === name,
      )
    ) {
      const result = this.accounts.loginAdmin(
        body?.username,
        body?.password,
        req.ip || 'unknown',
      );
      user = result.user;
      session = result.session;
      cookie = 'agu_session';
      maxAge = 8 * 60 * 60 * 1000;
    } else if (
      readAccounts('training_office').some(
        (a) => String(a.username).toLowerCase() === name,
      )
    ) {
      const result = this.office.login(
        body?.username,
        body?.password,
        req.ip || 'unknown',
      );
      user = result.identity;
      session = result.session;
      cookie = this.office.cookieName();
      maxAge = this.office.cookieMaxAgeMs();
    } else if (
      readAccounts('exam_office').some(
        (a) => String(a.username).toLowerCase() === name,
      )
    ) {
      const result = this.exam.login(
        body?.username,
        body?.password,
        req.ip || 'unknown',
      );
      user = result.identity;
      session = result.session;
      cookie = this.exam.cookieName();
      maxAge = this.exam.cookieMaxAgeMs();
    } else if (
      readAccounts('teacher').some(
        (a) => String(a.username).toLowerCase() === name,
      ) ||
      name.endsWith('@teacher.agu.edu.vn')
    ) {
      const result = this.teacher.login(
        body?.username,
        body?.password,
        req.ip || 'unknown',
      );
      user = result.identity;
      session = result.session;
      cookie = this.teacher.cookieName();
      maxAge = this.teacher.cookieMaxAgeMs();
    } else {
      const result = this.student.login(
        body?.username,
        body?.password,
        req.ip || 'unknown',
      );
      user = result.user;
      session = result.session;
      cookie = this.student.cookieName();
      maxAge = this.student.cookieMaxAgeMs();
    }
    res.cookie(cookie, session, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge,
    });
    return { success: true, user };
  }
}
