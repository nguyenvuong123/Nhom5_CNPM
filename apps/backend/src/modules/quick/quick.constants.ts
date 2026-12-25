/** Scope đọc: cho phép gọi API dạng GET. */
export const QUICK_READ_SCOPE = 'quick.read';

/** Scope ghi: chỉ cho phép cập nhật công việc (PATCH task). Không có quyền xoá. */
export const QUICK_WRITE_SCOPE = 'quick.write';

/** Các scope cấp cho AWS Quick (phân tách bởi dấu cách theo RFC 6749). */
export const QUICK_GRANTED_SCOPES = `${QUICK_READ_SCOPE} ${QUICK_WRITE_SCOPE}`;

/** Loại token refresh — không được dùng như access token. */
export const QUICK_REFRESH_TOKEN_TYPE = 'quick_refresh';

/** Authorization code sống 5 phút và chỉ dùng được 1 lần. */
export const QUICK_AUTH_CODE_TTL_MS = 5 * 60 * 1000;

/** Access token cấp cho Quick sống 1 giờ. */
export const QUICK_ACCESS_TOKEN_TTL_SECONDS = 60 * 60;

/** Refresh token sống 90 ngày (khớp vòng đời refresh token của AWS Quick). */
export const QUICK_REFRESH_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60;

export const QUICK_OAUTH_AUTHORIZE_PATH = '/api/oauth/authorize';
export const QUICK_OAUTH_TOKEN_PATH = '/api/oauth/token';
export const QUICK_OPENAPI_PATH = '/api/quick/openapi.json';
