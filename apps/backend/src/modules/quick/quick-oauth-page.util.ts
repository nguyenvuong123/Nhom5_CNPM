import type { AuthorizeRequest } from './quick-oauth.service';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BASE_STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: #F3F6F4; color: #1F2937;
    min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px;
  }
  .card {
    background: #fff; border: 1px solid #E5E7EB; border-radius: 16px;
    padding: 32px; width: 100%; max-width: 420px; box-shadow: 0 4px 16px rgba(0,0,0,.06);
  }
  h1 { font-size: 22px; color: #14532D; margin-bottom: 8px; }
  p { font-size: 14px; line-height: 1.5; color: #4B5563; }
  .notice { background: #DCFCE7; color: #14532D; border-radius: 10px; padding: 10px 12px; margin: 16px 0; font-size: 13px; }
  .error { background: #FEE2E2; color: #991B1B; border-radius: 10px; padding: 10px 12px; margin: 16px 0; font-size: 13px; }
  label { display: block; font-size: 13px; font-weight: 600; margin: 14px 0 6px; }
  input[type=email], input[type=password] {
    width: 100%; padding: 10px 12px; border: 1px solid #D1D5DB; border-radius: 8px; font-size: 14px;
  }
  input:focus { outline: 2px solid #16A34A; border-color: transparent; }
  button {
    margin-top: 20px; width: 100%; padding: 11px; border: 0; border-radius: 8px;
    background: #166534; color: #fff; font-size: 15px; font-weight: 600; cursor: pointer;
  }
  button:hover { background: #14532D; }
  ul { margin: 8px 0 0 18px; font-size: 13px; color: #4B5563; }
`;

function layout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>${escapeHtml(title)} — Tasks Platform</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <main class="card">${body}</main>
</body>
</html>`;
}

/** Trang đăng nhập + đồng ý cấp quyền cho AWS Quick. */
export function buildQuickAuthorizePage(options: {
  request: AuthorizeRequest;
  actionUrl: string;
  email?: string;
  errorMessage?: string;
}): string {
  const { request, actionUrl, email = '', errorMessage } = options;
  const hidden = {
    response_type: 'code',
    client_id: request.clientId,
    redirect_uri: request.redirectUri,
    state: request.state,
    scope: request.scope,
    code_challenge: request.codeChallenge,
    code_challenge_method: request.codeChallengeMethod,
  };

  const hiddenInputs = Object.entries(hidden)
    .filter(([, value]) => value)
    .map(
      ([name, value]) =>
        `<input type="hidden" name="${name}" value="${escapeHtml(value)}" />`,
    )
    .join('\n      ');

  return layout(
    'Kết nối AWS Quick',
    `
    <h1>Kết nối AWS Quick</h1>
    <p>AWS Quick muốn truy cập dữ liệu Tasks Platform của bạn.</p>
    <div class="notice">
      Quyền được cấp:
      <ul>
        <li>Xem nhóm, thành viên, trạng thái và nhãn</li>
        <li>Xem công việc, bình luận và dashboard</li>
        <li>Chỉnh sửa công việc (tiêu đề, mô tả, trạng thái, người được giao, deadline)</li>
        <li><strong>Không</strong> có quyền xoá</li>
      </ul>
    </div>
    ${errorMessage ? `<div class="error" role="alert">${escapeHtml(errorMessage)}</div>` : ''}
    <form method="post" action="${escapeHtml(actionUrl)}">
      ${hiddenInputs}
      <label for="email">Email</label>
      <input id="email" name="email" type="email" autocomplete="username" required value="${escapeHtml(email)}" />
      <label for="password">Mật khẩu</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required />
      <button type="submit">Đăng nhập và cho phép</button>
    </form>`,
  );
}

/** Trang lỗi khi request authorize không hợp lệ (không redirect về client). */
export function buildQuickErrorPage(message: string): string {
  return layout(
    'Không thể kết nối AWS Quick',
    `
    <h1>Không thể kết nối AWS Quick</h1>
    <div class="error" role="alert">${escapeHtml(message)}</div>
    <p>Kiểm tra lại cấu hình Custom OAuth app trong trang Thiết lập AWS Quick.</p>`,
  );
}
