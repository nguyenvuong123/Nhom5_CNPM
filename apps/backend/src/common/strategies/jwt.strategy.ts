import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { isValidObjectId, Model } from 'mongoose';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  SystemRole,
  User,
  UserDocument,
} from '../../modules/auth/schemas/user.schema';
import { JwtPayload } from '../types/jwt-payload.type';

/*
 * Token cấp cho AWS Quick có scope `quick.*`. Quyền được giới hạn theo whitelist:
 * - quick.read  → GET/HEAD mọi endpoint (các guard nghiệp vụ vẫn áp dụng)
 * - quick.write → chỉ PATCH /api/groups/:groupId/tasks/:taskId (sửa công việc)
 * Mọi method/đường dẫn khác, kể cả DELETE, đều bị từ chối.
 */
const QUICK_SCOPE_PREFIX = 'quick.';
const QUICK_READ_SCOPE = 'quick.read';
const QUICK_WRITE_SCOPE = 'quick.write';
const READ_METHODS = new Set(['GET', 'HEAD']);
const QUICK_WRITE_ROUTES: { method: string; pattern: RegExp }[] = [
  { method: 'PATCH', pattern: /^\/api\/groups\/[^/]+\/tasks\/[^/]+\/?$/ },
];

function isQuickRequestAllowed(request: Request, scopes: string[]): boolean {
  const method = request.method.toUpperCase();

  if (READ_METHODS.has(method)) {
    return scopes.includes(QUICK_READ_SCOPE);
  }

  return (
    scopes.includes(QUICK_WRITE_SCOPE) &&
    QUICK_WRITE_ROUTES.some(
      (route) => route.method === method && route.pattern.test(request.path),
    )
  );
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') ?? '',
      passReqToCallback: true,
    });
  }

  async validate(request: Request, payload: JwtPayload): Promise<JwtPayload> {
    // Refresh token (vd: quick_refresh) không được dùng như access token.
    if (payload.typ) {
      throw new UnauthorizedException('Token không hợp lệ');
    }

    const scopes = payload.scope?.split(' ').filter(Boolean) ?? [];
    const isQuickToken = scopes.some((scope) =>
      scope.startsWith(QUICK_SCOPE_PREFIX),
    );

    if (isQuickToken && !isQuickRequestAllowed(request, scopes)) {
      throw new ForbiddenException(
        'Token AWS Quick chỉ được xem dữ liệu và chỉnh sửa công việc, không được xoá hoặc thao tác khác',
      );
    }

    // Kiểm tra trạng thái tài khoản mỗi request để khoá/thu quyền có hiệu lực ngay.
    if (!isValidObjectId(payload.sub)) {
      throw new UnauthorizedException('Token không hợp lệ');
    }
    const account = await this.userModel
      .findById(payload.sub)
      .select({ role: 1, isLocked: 1 })
      .lean()
      .exec();
    if (!account) {
      throw new UnauthorizedException('Tài khoản không tồn tại');
    }
    if (account.isLocked) {
      throw new UnauthorizedException('Tài khoản đã bị khoá');
    }

    return {
      ...payload,
      // Token AWS Quick (có scope) không bao giờ mang quyền admin hệ thống.
      isSystemAdmin: !isQuickToken && account.role === SystemRole.ADMIN,
    };
  }
}
