import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpStatus,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { JwtPayload } from '../../common/types/jwt-payload.type';
import { QuickConfigService } from './quick-config.service';
import {
  buildQuickOpenApiSpec,
  QUICK_OPENAPI_OPERATION_COUNT,
} from './quick-openapi';
import { QUICK_GRANTED_SCOPES } from './quick.constants';

@ApiTags('AWS Quick')
@Controller('quick')
export class QuickController {
  constructor(private readonly quickConfig: QuickConfigService) {}

  /** OpenAPI spec công khai để import vào AWS Quick. */
  @Get('openapi.json')
  @ApiExcludeEndpoint()
  @Header('Cache-Control', 'no-store')
  getOpenApiSpec(@Req() request: Request) {
    return buildQuickOpenApiSpec(this.quickConfig.resolvePublicUrls(request));
  }

  /** Dữ liệu cho trang Thiết lập AWS Quick (chỉ admin trong QUICK_SETUP_ADMIN_EMAILS). */
  @Get('setup')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cấu hình Custom OAuth app cho AWS Quick' })
  @ApiOkResponse({ description: 'Các giá trị cần dán vào AWS Quick' })
  @ApiForbiddenResponse({ description: 'Không có quyền xem cấu hình' })
  getSetup(@CurrentUser() user: JwtPayload, @Req() request: Request) {
    if (
      user.scope ||
      (!user.isSystemAdmin && !this.quickConfig.isAdmin(user.email))
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền xem cấu hình AWS Quick. Cần tài khoản admin hệ thống hoặc email trong QUICK_SETUP_ADMIN_EMAILS.',
      );
    }

    const urls = this.quickConfig.resolvePublicUrls(request);
    return {
      statusCode: HttpStatus.OK,
      data: {
        ...urls,
        clientId: this.quickConfig.clientId,
        clientSecret: this.quickConfig.clientSecret,
        redirectUris: this.quickConfig.redirectUris,
        scope: QUICK_GRANTED_SCOPES,
        operationCount: QUICK_OPENAPI_OPERATION_COUNT,
        isPublicBaseUrlConfigured: this.quickConfig.isPublicBaseUrlConfigured,
        isOAuthConfigured: this.quickConfig.isOAuthConfigured,
      },
    };
  }
}
