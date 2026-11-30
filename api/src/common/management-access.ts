import type { Request } from 'express';
import { ForbiddenException } from '@nestjs/common';
import { requireAdminIdentity } from './admin-session.guard';
import type { TrainingOfficeService } from '../training-office/training-office.service';
export function requireManager(req: Request, office: TrainingOfficeService) {
  let admin = false;
  try {
    requireAdminIdentity(req);
    admin = true;
  } catch {}
  if (admin)
    throw new ForbiddenException(
      'Nghiệp vụ đào tạo thuộc quyền Phòng đào tạo.',
    );
  const user = office.fromRequest(req);
  return { role: 'training_office' as const, username: user.username };
}
