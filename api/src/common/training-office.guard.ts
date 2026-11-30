import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { TrainingOfficeService } from '../training-office/training-office.service';
import { requireManager } from './management-access';
@Injectable()
export class TrainingOfficeGuard implements CanActivate {
  constructor(private readonly office: TrainingOfficeService) {}
  canActivate(context: ExecutionContext) {
    requireManager(context.switchToHttp().getRequest(), this.office);
    return true;
  }
}
