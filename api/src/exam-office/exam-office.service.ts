import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Request } from 'express';
import {
  readAccounts,
  mutateAccounts,
  hashPassword,
} from '../../../shared/account-files.cjs';
import { projectRoot } from '../common/data-store';

type ExamAccount = {
  username: string;
  displayName: string;
  passwordHash: string;
  active: boolean;
  sessionVersion?: number;
  mustChangePassword?: boolean;
  revision?: number;
};
export type ExamIdentity = {
  role: 'exam_office';
  username: string;
  hoTen: string;
  mustChangePassword: boolean;
};

const COOKIE = 'agu_exam_office_session';
const MAX_AGE = 8 * 60 * 60;

/** Tài khoản và phiên của phòng Khảo thí và Đảm bảo chất lượng. */
@Injectable()
export class ExamOfficeService {
  private secret: Buffer | null = null;
  private readonly attempts = new Map<
    string,
    { count: number; deadline: number }
  >();

  cookieName() {
    return COOKIE;
  }
  cookieMaxAgeMs() {
    return MAX_AGE * 1000;
  }

  private accounts() {
    return readAccounts('exam_office') as ExamAccount[];
  }

  private secretKey() {
    if (this.secret) return this.secret;
    const file = path.join(projectRoot(), 'api', '.exam-office-auth-secret');
    if (!fs.existsSync(file)) {
      try {
        fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), {
          flag: 'wx',
          mode: 0o600,
        });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
    }
    this.secret = Buffer.from(fs.readFileSync(file, 'utf8').trim());
    return this.secret;
  }

  private sign(body: string) {
    return crypto.createHmac('sha256', this.secretKey()).update(body).digest();
  }

  private matches(password: string, encoded: string) {
    const [algorithm, salt, digest] = String(encoded).split('$');
    if (
      algorithm !== 'scrypt' ||
      !/^[a-f\d]{32}$/.test(salt || '') ||
      !/^[a-f\d]{128}$/.test(digest || '')
    )
      return false;
    return crypto.timingSafeEqual(
      crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64),
      Buffer.from(digest, 'hex'),
    );
  }

  private identity(account: ExamAccount): ExamIdentity {
    return {
      role: 'exam_office',
      username: account.username,
      hoTen: account.displayName,
      mustChangePassword: !!account.mustChangePassword,
    };
  }

  login(username: unknown, password: unknown, ip: string) {
    const invalid = 'Sai tên đăng nhập hoặc mật khẩu';
    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      !password ||
      username.length > 200 ||
      password.length > 200
    )
      throw new UnauthorizedException(invalid);
    const name = username.trim().toLowerCase();
    const key = `${ip}:${name}`;
    const now = Date.now();
    const old = this.attempts.get(key);
    const recent = old && old.deadline > now ? old.count : 0;
    if (recent >= 5)
      throw new UnauthorizedException('Tạm khóa đăng nhập 15 phút');
    const account = this.accounts().find(
      (row) => row.username.toLowerCase() === name,
    );
    if (
      !account ||
      !account.active ||
      !this.matches(password, account.passwordHash)
    ) {
      this.attempts.set(key, {
        count: recent + 1,
        deadline: now + 15 * 60_000,
      });
      throw new UnauthorizedException(invalid);
    }
    this.attempts.delete(key);
    const body = Buffer.from(
      JSON.stringify({
        sub: account.username,
        exp: Math.floor(now / 1000) + MAX_AGE,
        v: account.sessionVersion ?? 0,
      }),
    ).toString('base64url');
    return {
      identity: this.identity(account),
      session: `${body}.${this.sign(body).toString('base64url')}`,
    };
  }

  fromRequest(req: Request, allowPasswordChange = false): ExamIdentity {
    const token = (req.headers.cookie || '')
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);
    const [body, signature, extra] = (token || '').split('.');
    if (!body || !signature || extra)
      throw new UnauthorizedException('Phòng Khảo thí chưa đăng nhập');
    const expected = this.sign(body);
    const received = Buffer.from(signature, 'base64url');
    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(expected, received)
    )
      throw new UnauthorizedException('Phiên không hợp lệ');
    const payload = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8'),
    ) as { sub: string; exp: number; v?: number };
    const account = this.accounts().find((row) => row.username === payload.sub);
    if (
      !(payload.exp > Date.now() / 1000) ||
      !account?.active ||
      (payload.v ?? 0) !== (account.sessionVersion ?? 0)
    )
      throw new UnauthorizedException('Phiên hết hạn hoặc bị khóa');
    if (account.mustChangePassword && !allowPasswordChange)
      throw new UnauthorizedException(
        'Cần đổi mật khẩu trước khi sử dụng hệ thống.',
      );
    return this.identity(account);
  }

  changePassword(req: Request, current: unknown, next: unknown) {
    if (
      typeof current !== 'string' ||
      typeof next !== 'string' ||
      next.trim().length < 8 ||
      next.length > 128 ||
      current === next
    )
      throw new BadRequestException(
        'Mật khẩu mới cần từ 8 đến 128 ký tự và khác mật khẩu hiện tại.',
      );
    const identity = this.fromRequest(req, true);
    mutateAccounts('exam_office', (rows) => {
      const account = (rows as ExamAccount[]).find(
        (row) => row.username === identity.username && row.active,
      );
      if (!account || !this.matches(current, account.passwordHash))
        throw new UnauthorizedException('Mật khẩu hiện tại không đúng.');
      account.passwordHash = hashPassword(next);
      account.mustChangePassword = false;
      account.sessionVersion = (account.sessionVersion ?? 0) + 1;
      account.revision = (account.revision ?? 0) + 1;
    });
    return this.login(identity.username, next, req.ip || 'unknown');
  }
}
