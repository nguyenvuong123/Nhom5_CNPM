export interface JwtPayload {
  /** User ObjectId string. */
  sub: string;
  email: string;
  /**
   * Scope giới hạn quyền của token. Token đăng nhập thường không có scope.
   * Token cấp cho AWS Quick có scope `quick.read` (chỉ GET).
   */
  scope?: string;
  /** Loại token đặc biệt (vd: `quick_refresh`) — không được dùng làm access token. */
  typ?: string;
  /**
   * Gắn bởi JwtStrategy lúc xác thực (không nằm trong token): true nếu user có
   * role admin hệ thống. Token có scope (AWS Quick) không bao giờ có quyền này.
   */
  isSystemAdmin?: boolean;
  iat?: number;
  exp?: number;
}
