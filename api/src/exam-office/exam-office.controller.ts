import { Body, Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { TeacherGradesService } from '../teacher-auth/teacher-grades.service';
import { ExamOfficeService } from './exam-office.service';

@Controller('api/exam-office')
export class ExamOfficeController {
  constructor(
    private readonly auth: ExamOfficeService,
    private readonly grades: TeacherGradesService,
  ) {}

  private cookie() {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    };
  }

  @Get('me')
  me(@Req() req: Request) {
    return { success: true, user: this.auth.fromRequest(req, true) };
  }

  @Post('change-password')
  changePassword(
    @Req() req: Request,
    @Body() body: { currentPassword?: unknown; newPassword?: unknown },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = this.auth.changePassword(
      req,
      body?.currentPassword,
      body?.newPassword,
    );
    res.cookie(this.auth.cookieName(), result.session, {
      ...this.cookie(),
      maxAge: this.auth.cookieMaxAgeMs(),
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return { success: true, user: result.identity };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(this.auth.cookieName(), this.cookie());
    return { success: true };
  }

  @Get('gradebooks')
  gradebooks(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.auth.fromRequest(req);
    res.setHeader('Cache-Control', 'private, no-store');
    return this.grades.officeGradebooks();
  }

  @Post('grade-adjustments/:id')
  decideAdjustment(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const identity = this.auth.fromRequest(req);
    return this.grades.decideAdjustment(identity.username, id, body);
  }
}
