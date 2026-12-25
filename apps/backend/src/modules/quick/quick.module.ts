import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QuickConfigService } from './quick-config.service';
import { QuickOAuthController } from './quick-oauth.controller';
import { QuickOAuthService } from './quick-oauth.service';
import { QuickController } from './quick.controller';

/**
 * QuickModule — tích hợp AWS Quick (Custom OAuth app + OpenAPI connector).
 *
 *   /api/oauth/authorize, /api/oauth/token  → OAuth 2.0 Authorization Code server
 *   /api/quick/openapi.json                 → spec chỉ đọc để import vào Quick
 *   /api/quick/setup                        → dữ liệu cho trang Thiết lập AWS Quick
 *
 * AuthModule cung cấp AuthService (kiểm tra email/password) và JwtModule (ký token).
 */
@Module({
  imports: [AuthModule],
  controllers: [QuickOAuthController, QuickController],
  providers: [QuickConfigService, QuickOAuthService],
})
export class QuickModule {}
