import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { JwtPayload } from '../../common/types/jwt-payload.type';
import { AuthService } from '../auth/auth.service';
import { QuickConfigService } from './quick-config.service';
import {
  QUICK_ACCESS_TOKEN_TTL_SECONDS,
  QUICK_AUTH_CODE_TTL_MS,
  QUICK_GRANTED_SCOPES,
  QUICK_REFRESH_TOKEN_TTL_SECONDS,
  QUICK_REFRESH_TOKEN_TYPE,
} from './quick.constants';

/** Tham số của request /oauth/authorize sau khi đã kiểm tra hợp lệ. */
export interface AuthorizeRequest {
  clientId: string;
  redirectUri: string;
  state: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
}

interface StoredAuthCode {
  userId: string;
  email: string;
  clientId: string;
  redirectUri: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  expiresAt: number;
}

export interface OAuthTokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

interface RefreshTokenPayload {
  sub: string;
  email: string;
  typ: string;
  cid: string;
  scope: string;
}

/** Lỗi OAuth theo RFC 6749 §5.2 — body dạng { error, error_description }. */
export class OAuthError extends HttpException {
  constructor(error: string, description: string, status = 400) {
    super({ error, error_description: description }, status);
  }
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function safeEqual(a: string, b: string): boolean {
  // So sánh hash để độ dài luôn bằng nhau, tránh timing attack.
  return timingSafeEqual(sha256(a), sha256(b));
}

/**
 * OAuth 2.0 Authorization Code server tối giản dành riêng cho AWS Quick.
 *
 * - Một client duy nhất (confidential) cấu hình qua env.
 * - Authorization code lưu in-memory (5 phút, dùng 1 lần). Restart backend
 *   giữa bước authorize và token sẽ làm code mất hiệu lực — Quick chỉ cần đăng nhập lại.
 * - Access token là JWT cùng secret với app, có scope `quick.read quick.write`;
 *   JwtStrategy chỉ cho phép GET và PATCH /groups/:groupId/tasks/:taskId, chặn mọi thứ khác (kể cả DELETE).
 * - Refresh token là JWT riêng (typ=quick_refresh), JwtStrategy từ chối dùng nó làm access token.
 */
@Injectable()
export class QuickOAuthService {
  private readonly logger = new Logger(QuickOAuthService.name);
  private readonly authCodes = new Map<string, StoredAuthCode>();

  constructor(
    private readonly quickConfig: QuickConfigService,
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
  ) {}

  /** Kiểm tra tham số authorize; ném BadRequestException với thông báo hiển thị được. */
  validateAuthorizeRequest(query: Record<string, unknown>): AuthorizeRequest {
    const read = (key: string): string =>
      typeof query[key] === 'string' ? query[key].trim() : '';

    if (!this.quickConfig.isOAuthConfigured) {
      throw new BadRequestException(
        'Chưa cấu hình QUICK_OAUTH_CLIENT_ID / QUICK_OAUTH_CLIENT_SECRET trên backend.',
      );
    }

    const clientId = read('client_id');
    if (!clientId || !safeEqual(clientId, this.quickConfig.clientId)) {
      throw new BadRequestException('client_id không hợp lệ.');
    }

    const redirectUri = read('redirect_uri');
    const allowedRedirectUris = this.quickConfig.redirectUris;
    if (allowedRedirectUris.length === 0) {
      throw new BadRequestException(
        'Chưa đăng ký Redirect URL. Thêm Redirect URL của AWS Quick vào QUICK_OAUTH_REDIRECT_URIS.',
      );
    }
    if (!redirectUri || !allowedRedirectUris.includes(redirectUri)) {
      throw new BadRequestException(
        `redirect_uri chưa được đăng ký: ${redirectUri || '(trống)'}`,
      );
    }

    if (read('response_type') !== 'code') {
      throw new BadRequestException('Chỉ hỗ trợ response_type=code.');
    }

    const codeChallenge = read('code_challenge');
    const codeChallengeMethod = codeChallenge
      ? read('code_challenge_method') || 'plain'
      : '';
    if (codeChallenge && !['S256', 'plain'].includes(codeChallengeMethod)) {
      throw new BadRequestException('code_challenge_method không được hỗ trợ.');
    }

    return {
      clientId,
      redirectUri,
      state: read('state'),
      // Luôn cấp đúng bộ scope cố định (đọc + sửa task), bất kể Quick yêu cầu gì thêm.
      scope: QUICK_GRANTED_SCOPES,
      codeChallenge,
      codeChallengeMethod,
    };
  }

  /** Xác thực email/password bằng logic đăng nhập sẵn có rồi cấp authorization code. */
  async authenticateAndIssueCode(
    request: AuthorizeRequest,
    email: string,
    password: string,
  ): Promise<string> {
    const { user } = await this.authService.login({ email, password });

    this.pruneExpiredCodes();
    const code = randomBytes(32).toString('base64url');
    this.authCodes.set(sha256(code).toString('hex'), {
      userId: user._id,
      email: user.email,
      clientId: request.clientId,
      redirectUri: request.redirectUri,
      scope: request.scope,
      codeChallenge: request.codeChallenge,
      codeChallengeMethod: request.codeChallengeMethod,
      expiresAt: Date.now() + QUICK_AUTH_CODE_TTL_MS,
    });

    this.logger.log(`Issued Quick authorization code for user ${user._id}`);
    return code;
  }

  buildRedirectUrl(
    redirectUri: string,
    params: Record<string, string | undefined>,
  ): string {
    const url = new URL(redirectUri);
    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        url.searchParams.set(key, value);
      }
    });
    return url.toString();
  }

  /** Xử lý POST /oauth/token cho grant authorization_code và refresh_token. */
  exchangeToken(
    body: Record<string, unknown>,
    authorizationHeader: string | undefined,
  ): OAuthTokenResponse {
    const read = (key: string): string =>
      typeof body[key] === 'string' ? body[key].trim() : '';

    if (!this.quickConfig.isOAuthConfigured) {
      throw new OAuthError(
        'server_error',
        'Quick OAuth client chưa được cấu hình',
        500,
      );
    }

    this.authenticateClient(
      read('client_id'),
      read('client_secret'),
      authorizationHeader,
    );

    const grantType = read('grant_type');
    if (grantType === 'authorization_code') {
      return this.exchangeAuthorizationCode(
        read('code'),
        read('redirect_uri'),
        read('code_verifier'),
      );
    }
    if (grantType === 'refresh_token') {
      return this.exchangeRefreshToken(read('refresh_token'));
    }

    throw new OAuthError(
      'unsupported_grant_type',
      'Chỉ hỗ trợ authorization_code và refresh_token',
    );
  }

  private authenticateClient(
    bodyClientId: string,
    bodyClientSecret: string,
    authorizationHeader: string | undefined,
  ): void {
    let clientId = bodyClientId;
    let clientSecret = bodyClientSecret;

    // client_secret_basic: Authorization: Basic base64(client_id:client_secret)
    if (authorizationHeader?.startsWith('Basic ')) {
      const decoded = Buffer.from(
        authorizationHeader.slice('Basic '.length).trim(),
        'base64',
      ).toString('utf8');
      const separatorIndex = decoded.indexOf(':');
      if (separatorIndex > 0) {
        clientId = decodeURIComponent(decoded.slice(0, separatorIndex));
        clientSecret = decodeURIComponent(decoded.slice(separatorIndex + 1));
      }
    }

    const isValid =
      Boolean(clientId && clientSecret) &&
      safeEqual(clientId, this.quickConfig.clientId) &&
      safeEqual(clientSecret, this.quickConfig.clientSecret);

    if (!isValid) {
      throw new OAuthError(
        'invalid_client',
        'Client authentication failed',
        401,
      );
    }
  }

  private exchangeAuthorizationCode(
    code: string,
    redirectUri: string,
    codeVerifier: string,
  ): OAuthTokenResponse {
    if (!code) {
      throw new OAuthError('invalid_request', 'Thiếu code');
    }

    const key = sha256(code).toString('hex');
    const stored = this.authCodes.get(key);
    // Code chỉ dùng 1 lần — xoá ngay kể cả khi kiểm tra sau đó thất bại.
    this.authCodes.delete(key);

    if (!stored || stored.expiresAt < Date.now()) {
      throw new OAuthError(
        'invalid_grant',
        'Code không hợp lệ hoặc đã hết hạn',
      );
    }
    if (stored.clientId !== this.quickConfig.clientId) {
      throw new OAuthError('invalid_grant', 'Code không thuộc client này');
    }
    if (redirectUri && redirectUri !== stored.redirectUri) {
      throw new OAuthError('invalid_grant', 'redirect_uri không khớp');
    }
    if (stored.codeChallenge) {
      const computed =
        stored.codeChallengeMethod === 'S256'
          ? sha256(codeVerifier).toString('base64url')
          : codeVerifier;
      if (!codeVerifier || !safeEqual(computed, stored.codeChallenge)) {
        throw new OAuthError('invalid_grant', 'code_verifier không hợp lệ');
      }
    }

    return this.issueTokens(stored.userId, stored.email, stored.scope);
  }

  private exchangeRefreshToken(refreshToken: string): OAuthTokenResponse {
    if (!refreshToken) {
      throw new OAuthError('invalid_request', 'Thiếu refresh_token');
    }

    let payload: RefreshTokenPayload;
    try {
      payload = this.jwtService.verify<RefreshTokenPayload>(refreshToken);
    } catch {
      throw new OAuthError(
        'invalid_grant',
        'refresh_token không hợp lệ hoặc đã hết hạn',
      );
    }

    if (
      payload.typ !== QUICK_REFRESH_TOKEN_TYPE ||
      payload.cid !== this.quickConfig.clientId
    ) {
      throw new OAuthError('invalid_grant', 'refresh_token không hợp lệ');
    }

    return this.issueTokens(payload.sub, payload.email, payload.scope);
  }

  private issueTokens(
    userId: string,
    email: string,
    scope: string,
  ): OAuthTokenResponse {
    const accessPayload: JwtPayload = { sub: userId, email, scope };
    const refreshPayload: RefreshTokenPayload = {
      sub: userId,
      email,
      scope,
      typ: QUICK_REFRESH_TOKEN_TYPE,
      cid: this.quickConfig.clientId,
    };

    return {
      access_token: this.jwtService.sign(accessPayload, {
        expiresIn: QUICK_ACCESS_TOKEN_TTL_SECONDS,
      }),
      token_type: 'Bearer',
      expires_in: QUICK_ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: this.jwtService.sign(refreshPayload, {
        expiresIn: QUICK_REFRESH_TOKEN_TTL_SECONDS,
      }),
      scope,
    };
  }

  private pruneExpiredCodes(): void {
    const now = Date.now();
    for (const [key, value] of this.authCodes) {
      if (value.expiresAt < now) {
        this.authCodes.delete(key);
      }
    }
  }
}
