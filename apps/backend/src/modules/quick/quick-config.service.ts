import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import {
  QUICK_OAUTH_AUTHORIZE_PATH,
  QUICK_OAUTH_TOKEN_PATH,
  QUICK_OPENAPI_PATH,
} from './quick.constants';

export interface QuickPublicUrls {
  /** Origin công khai của backend, ví dụ https://abc.trycloudflare.com */
  domainUrl: string;
  /** Base URL của API (servers trong OpenAPI spec) */
  baseUrl: string;
  authorizationUrl: string;
  tokenUrl: string;
  openApiUrl: string;
}

function splitCsv(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

/**
 * Đọc cấu hình AWS Quick từ env.
 *
 * QUICK_PUBLIC_BASE_URL       Origin công khai của backend (tunnel/domain). Bắt buộc
 *                             để Quick gọi được; nếu trống sẽ suy ra từ request.
 * QUICK_OAUTH_CLIENT_ID       Client ID của Custom OAuth app.
 * QUICK_OAUTH_CLIENT_SECRET   Client secret (confidential client).
 * QUICK_OAUTH_REDIRECT_URIS   Danh sách Redirect URL Quick hiển thị, phân tách bởi dấu phẩy.
 * QUICK_SETUP_ADMIN_EMAILS    Email được xem trang Thiết lập AWS Quick, phân tách bởi dấu phẩy.
 */
@Injectable()
export class QuickConfigService {
  constructor(private readonly configService: ConfigService) {}

  get clientId(): string {
    return (
      this.configService.get<string>('QUICK_OAUTH_CLIENT_ID')?.trim() ?? ''
    );
  }

  get clientSecret(): string {
    return (
      this.configService.get<string>('QUICK_OAUTH_CLIENT_SECRET')?.trim() ?? ''
    );
  }

  get redirectUris(): string[] {
    return splitCsv(
      this.configService.get<string>('QUICK_OAUTH_REDIRECT_URIS'),
    );
  }

  get adminEmails(): string[] {
    return splitCsv(
      this.configService.get<string>('QUICK_SETUP_ADMIN_EMAILS'),
    ).map((email) => email.toLowerCase());
  }

  get isOAuthConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  get isPublicBaseUrlConfigured(): boolean {
    return Boolean(
      this.configService.get<string>('QUICK_PUBLIC_BASE_URL')?.trim(),
    );
  }

  isAdmin(email: string | undefined): boolean {
    return Boolean(email) && this.adminEmails.includes(email!.toLowerCase());
  }

  /**
   * Origin công khai. Ưu tiên QUICK_PUBLIC_BASE_URL; nếu trống thì suy ra
   * từ header của request (Cloudflare Tunnel gửi x-forwarded-proto/host).
   */
  resolveDomainUrl(request?: Request): string {
    const configured = this.configService.get<string>('QUICK_PUBLIC_BASE_URL');
    if (configured?.trim()) {
      return trimTrailingSlash(configured.trim());
    }

    if (request) {
      const forwardedProto = request.headers['x-forwarded-proto'];
      const forwardedHost = request.headers['x-forwarded-host'];
      const proto =
        (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)
          ?.split(',')[0]
          .trim() ?? request.protocol;
      const host =
        (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) ??
        request.headers.host;
      if (host) {
        return `${proto}://${host}`;
      }
    }

    return trimTrailingSlash(
      this.configService.get<string>('APP_BASE_URL') ?? 'http://localhost:6868',
    );
  }

  resolvePublicUrls(request?: Request): QuickPublicUrls {
    const domainUrl = this.resolveDomainUrl(request);
    return {
      domainUrl,
      baseUrl: `${domainUrl}/api`,
      authorizationUrl: `${domainUrl}${QUICK_OAUTH_AUTHORIZE_PATH}`,
      tokenUrl: `${domainUrl}${QUICK_OAUTH_TOKEN_PATH}`,
      openApiUrl: `${domainUrl}${QUICK_OPENAPI_PATH}`,
    };
  }
}
