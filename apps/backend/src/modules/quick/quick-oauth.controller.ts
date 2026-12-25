import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { QUICK_OAUTH_AUTHORIZE_PATH } from './quick.constants';
import {
  buildQuickAuthorizePage,
  buildQuickErrorPage,
} from './quick-oauth-page.util';
import {
  type AuthorizeRequest,
  type OAuthTokenResponse,
  QuickOAuthService,
} from './quick-oauth.service';

function errorMessageOf(error: unknown, fallback: string): string {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    if (typeof response === 'string') {
      return response;
    }
    const message = (response as { message?: unknown }).message;
    if (Array.isArray(message)) {
      return message.join(', ');
    }
    if (typeof message === 'string') {
      return message;
    }
  }
  return fallback;
}

/**
 * OAuth 2.0 endpoints cho AWS Quick Custom OAuth app.
 *
 * GET  /api/oauth/authorize  → trang đăng nhập + đồng ý
 * POST /api/oauth/authorize  → xác thực, redirect về Quick kèm code
 * POST /api/oauth/token      → đổi code / refresh_token lấy access token
 */
@ApiExcludeController()
@Controller('oauth')
export class QuickOAuthController {
  constructor(private readonly quickOAuthService: QuickOAuthService) {}

  @Get('authorize')
  showAuthorizePage(
    @Query() query: Record<string, unknown>,
    @Res() res: Response,
  ): void {
    let request: AuthorizeRequest;
    try {
      request = this.quickOAuthService.validateAuthorizeRequest(query);
    } catch (error) {
      this.sendHtml(
        res,
        HttpStatus.BAD_REQUEST,
        buildQuickErrorPage(errorMessageOf(error, 'Yêu cầu không hợp lệ')),
      );
      return;
    }

    this.sendHtml(
      res,
      HttpStatus.OK,
      buildQuickAuthorizePage({
        request,
        actionUrl: QUICK_OAUTH_AUTHORIZE_PATH,
      }),
    );
  }

  @Post('authorize')
  async submitAuthorizePage(
    @Body() body: Record<string, unknown>,
    @Res() res: Response,
  ): Promise<void> {
    let request: AuthorizeRequest;
    try {
      request = this.quickOAuthService.validateAuthorizeRequest(body);
    } catch (error) {
      this.sendHtml(
        res,
        HttpStatus.BAD_REQUEST,
        buildQuickErrorPage(errorMessageOf(error, 'Yêu cầu không hợp lệ')),
      );
      return;
    }

    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    try {
      const code = await this.quickOAuthService.authenticateAndIssueCode(
        request,
        email,
        password,
      );
      res.redirect(
        HttpStatus.FOUND,
        this.quickOAuthService.buildRedirectUrl(request.redirectUri, {
          code,
          state: request.state,
        }),
      );
    } catch (error) {
      this.sendHtml(
        res,
        HttpStatus.UNAUTHORIZED,
        buildQuickAuthorizePage({
          request,
          actionUrl: QUICK_OAUTH_AUTHORIZE_PATH,
          email,
          errorMessage: errorMessageOf(error, 'Đăng nhập thất bại'),
        }),
      );
    }
  }

  @Post('token')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  issueToken(
    @Body() body: Record<string, unknown>,
    @Headers('authorization') authorization?: string,
  ): OAuthTokenResponse {
    return this.quickOAuthService.exchangeToken(body ?? {}, authorization);
  }

  private sendHtml(res: Response, status: number, html: string): void {
    res
      .status(status)
      .setHeader('Cache-Control', 'no-store')
      .setHeader('X-Frame-Options', 'DENY')
      .type('html')
      .send(html);
  }
}
