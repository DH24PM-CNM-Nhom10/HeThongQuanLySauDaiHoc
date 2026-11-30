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
