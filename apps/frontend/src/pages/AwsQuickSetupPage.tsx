import { useState, type ReactNode } from 'react';
import { Alert, Button, Checkbox, Input, Result } from 'antd';
import {
  CopyOutlined,
  DownloadOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { AppPageContainer } from '@/app/layout';
import { AppLoading } from '@/components';
import { getQuickOpenApiSpecApi, useQuickSetup } from '@/features/quick';
import { ROUTES } from '@/lib/constants/routes';
import { getErrorMessage, normalizeApiError } from '@/services/http';
import { toastService } from '@/services/ui';

async function copyToClipboard(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toastService.success(`Đã sao chép ${label}`);
  } catch {
    toastService.error('Trình duyệt không cho phép sao chép. Hãy chọn và copy thủ công.');
  }
}

interface CopyFieldProps {
  label: string;
  value: string;
  /** Ẩn giá trị (dùng cho client secret) — vẫn sao chép được */
  secret?: boolean;
  hint?: ReactNode;
}

function CopyField({ label, value, secret = false, hint }: CopyFieldProps) {
  const [revealed, setRevealed] = useState(false);
  const isHidden = secret && !revealed;
  const isEmpty = !value;

  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold text-gray-800">{label}</label>
      <div className="flex items-center gap-2">
        <Input
          readOnly
          value={isEmpty ? '' : isHidden ? '•'.repeat(24) : value}
          placeholder="Chưa cấu hình"
          className="font-mono text-[13px]"
          aria-label={label}
          onFocus={(event) => !isHidden && event.target.select()}
          suffix={
            secret && !isEmpty ? (
              <button
                type="button"
                className="text-gray-400 hover:text-gray-700"
                onClick={() => setRevealed((current) => !current)}
                aria-label={revealed ? 'Ẩn client secret' : 'Hiện client secret'}
              >
                {revealed ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              </button>
            ) : undefined
          }
        />
        <Button
          icon={<CopyOutlined />}
          disabled={isEmpty}
          onClick={() => void copyToClipboard(value, label)}
          className="shrink-0 font-semibold text-green-800"
        >
          Sao chép
        </Button>
      </div>
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="mt-1 text-sm text-gray-600">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function AwsQuickSetupPage() {
  const setupQuery = useQuickSetup();
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownloadSpec = async () => {
    setIsDownloading(true);
    try {
      const spec = await getQuickOpenApiSpecApi();
      const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'tasks-platform-quick-openapi.json';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toastService.error(getErrorMessage(error));
    } finally {
      setIsDownloading(false);
    }
  };

  if (setupQuery.isLoading) {
    return <AppLoading tip="Đang tải cấu hình AWS Quick..." />;
  }

  if (setupQuery.isError || !setupQuery.data) {
    const error = normalizeApiError(setupQuery.error);
    return (
      <AppPageContainer size="narrow">
        <Result
          status={error.statusCode === 403 ? '403' : 'error'}
          title={error.statusCode === 403 ? 'Không có quyền truy cập' : 'Không tải được cấu hình'}
          subTitle={error.message}
          extra={
            <Link to={ROUTES.DASHBOARD}>
              <Button type="primary">Về Dashboard</Button>
            </Link>
          }
        />
      </AppPageContainer>
    );
  }

  const setup = setupQuery.data;
  const redirectUrl = setup.redirectUris.join(', ');

  return (
    <AppPageContainer size="default" className="space-y-6">
      <div>
        <Link
          to={ROUTES.DASHBOARD}
          className="text-sm font-semibold text-green-800 underline underline-offset-2"
        >
          ← Quay lại Dashboard
        </Link>
        <h1 className="mt-3 text-3xl font-bold text-green-900">Thiết lập AWS Quick</h1>
        <p className="mt-1 text-sm text-gray-600">
          Sao chép cấu hình Custom OAuth app và tải OpenAPI spec để tạo connector cho AWS Quick.
        </p>
      </div>

      {!setup.isPublicBaseUrlConfigured && (
        <Alert
          type="warning"
          showIcon
          message="Chưa đặt QUICK_PUBLIC_BASE_URL"
          description="Các URL bên dưới đang suy ra từ request hiện tại và có thể là localhost. AWS Quick cần URL công khai (tunnel hoặc domain)."
        />
      )}
      {!setup.isOAuthConfigured && (
        <Alert
          type="error"
          showIcon
          message="Chưa cấu hình QUICK_OAUTH_CLIENT_ID / QUICK_OAUTH_CLIENT_SECRET trên backend"
        />
      )}

      <SectionCard
        title="Cấu hình Custom OAuth app"
        description="Dán các giá trị này vào form Custom OAuth app của AWS Quick. Các trường chỉ đọc; dùng nút Sao chép để tránh sai ký tự."
      >
        <div className="mb-5 rounded-lg bg-green-100 px-4 py-3 text-sm text-green-900">
          AWS Quick có thể ở bất kỳ AWS Region nào. Người dùng đăng nhập bằng tài khoản Tasks
          Platform (email/mật khẩu). Token được xem dữ liệu và chỉnh sửa công việc, không có quyền
          xoá (scope <code>{setup.scope}</code>).
        </div>

        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
          <CopyField label="Base URL" value={setup.baseUrl} />
          <CopyField label="Client ID" value={setup.clientId} />
          <CopyField label="Domain URL" value={setup.domainUrl} />
          <CopyField label="Authorization URL" value={setup.authorizationUrl} />
          <CopyField label="Token URL" value={setup.tokenUrl} />
          <CopyField
            label="Client secret"
            value={setup.clientSecret}
            secret
            hint="Bấm biểu tượng con mắt để xem. Không chia sẻ giá trị này."
          />
          <div className="md:col-span-2">
            <CopyField
              label="Redirect URL đã đăng ký"
              value={redirectUrl}
              hint={
                setup.redirectUris.length === 0 ? (
                  <span className="text-amber-700">
                    Chưa đăng ký. Copy Redirect URL mà AWS Quick hiển thị trong form Custom OAuth
                    app, thêm vào <code>QUICK_OAUTH_REDIRECT_URIS</code> trong{' '}
                    <code>apps/backend/.env</code> rồi khởi động lại backend.
                  </span>
                ) : (
                  'Phải khớp chính xác với Redirect URL AWS Quick hiển thị.'
                )
              }
            />
          </div>
        </div>

        <div className="mt-5">
          <Checkbox checked={false} disabled>
            <span className="font-semibold text-gray-800">Public OAuth client</span>
          </Checkbox>
          <p className="ml-6 mt-0.5 text-sm text-gray-600">
            Để trống (không chọn). Đây là confidential client dùng client secret; không bật tùy chọn
            này.
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title="OpenAPI spec"
        description={`Spec gồm ${setup.operationCount} operation: xem nhóm, công việc, bình luận, dashboard và chỉnh sửa công việc (không có xoá). Đã tuân thủ giới hạn của AWS Quick.`}
      >
        <div className="space-y-4">
          <CopyField label="OpenAPI spec URL" value={setup.openApiUrl} />
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            loading={isDownloading}
            onClick={() => void handleDownloadSpec()}
            className="bg-green-800"
          >
            Tải OpenAPI spec (.json)
          </Button>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-700">
            <li>
              Trong AWS Quick, chọn <strong>Customize</strong> → <strong>Connectors</strong> →{' '}
              <strong>Create</strong> → <strong>Cloud connector</strong> →{' '}
              <strong>OpenAPI Specification</strong>.
            </li>
            <li>
              Chọn <strong>Import Schema</strong> và tải file JSON vừa tải về.
            </li>
            <li>
              Chọn <strong>Custom OAuth app</strong> và dán các giá trị ở phần trên.
            </li>
            <li>Đăng nhập bằng tài khoản Tasks Platform khi Quick mở cửa sổ xác thực.</li>
          </ol>
        </div>
      </SectionCard>
    </AppPageContainer>
  );
}
