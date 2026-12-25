import { apiClient, unwrapResponse } from '@/services/http';
import type { ApiResponse } from '@/services/http';

/** Cấu hình Custom OAuth app + OpenAPI connector cho AWS Quick. */
export interface QuickSetupData {
  /** Origin công khai của backend */
  domainUrl: string;
  /** Base URL của API (servers trong OpenAPI spec) */
  baseUrl: string;
  authorizationUrl: string;
  tokenUrl: string;
  openApiUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUris: string[];
  scope: string;
  operationCount: number;
  isPublicBaseUrlConfigured: boolean;
  isOAuthConfigured: boolean;
}

export function getQuickSetupApi(): Promise<QuickSetupData> {
  return unwrapResponse(apiClient.get<ApiResponse<QuickSetupData>>('/quick/setup'));
}

/** Tải OpenAPI spec dạng object (để lưu thành file .json). */
export async function getQuickOpenApiSpecApi(): Promise<unknown> {
  const response = await apiClient.get<unknown>('/quick/openapi.json');
  return response.data;
}
