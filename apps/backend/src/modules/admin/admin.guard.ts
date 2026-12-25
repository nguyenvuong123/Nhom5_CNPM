import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { JwtPayload } from '../../common/types/jwt-payload.type';

/**
 * Chỉ cho admin hệ thống (role=admin) đi qua. Phải dùng sau JwtAuthGuard —
 * JwtStrategy đã tra role trong DB và gắn `isSystemAdmin` vào request.user.
 */
@Injectable()
export class SystemAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    if (!request.user?.isSystemAdmin) {
      throw new ForbiddenException('Chỉ quản trị viên hệ thống được truy cập');
    }
    return true;
  }
}
