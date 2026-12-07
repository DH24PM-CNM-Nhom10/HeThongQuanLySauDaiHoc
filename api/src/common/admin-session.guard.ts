import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { adminSessionSecret } from '../../../shared/admin-session-secret.cjs';
import { readAccounts } from '../../../shared/account-files.cjs';
import type { Request } from 'express';

export type AdminIdentity = {
  role: 'admin';
  username?: string;
  hoTen?: string;
  mustChangePassword?: boolean;
};

export function requireAdminIdentity(
  req: Pick<Request, 'headers'>,
  allowPasswordChange = false,
): AdminIdentity {
  const token = String(req.headers.cookie || '')
    .split(';')
    .map((v) => v.trim())
    .find((v) => v.startsWith('agu_session='))
    ?.slice('agu_session='.length);
  try {
    const secret = adminSessionSecret();
    if (!token) throw new Error();
    const [body, signature, extra] = token.split('.');
    if (!body || !signature || extra) throw new Error();
    const expected = createHmac('sha256', secret).update(body).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
      throw new Error();
    const session = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (
      session.user?.role !== 'admin' ||
      !Number.isFinite(session.exp) ||
      session.exp <= Date.now() / 1000
    )
      throw new Error();
    if (typeof session.user.username === 'string') {
      const account = readAccounts('admin').find(
        (row) =>
          String(row.username).toLowerCase() ===
          session.user.username.toLowerCase(),
      );
      if (
        !account ||
        !account.active ||
        !Number.isInteger(session.v) ||
        session.v !== (account.sessionVersion ?? 0) ||
        (account.mustChangePassword && !allowPasswordChange)
      )
        throw new Error();
      return {
        role: 'admin' as const,
        username: account.username,
        hoTen: account.displayName,
        mustChangePassword: !!account.mustChangePassword,
      };
    }
    return session.user as { role: 'admin'; hoTen?: string };
  } catch {
    throw new UnauthorizedException('Cần đăng nhập quản trị viên');
  }
}

@Injectable()
export class AdminSessionGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    req.adminUser = requireAdminIdentity(req);
    return true;
  }
}
