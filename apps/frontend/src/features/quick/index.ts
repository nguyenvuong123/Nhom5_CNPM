import { useQuery } from '@tanstack/react-query';
import { getQuickSetupApi, type QuickSetupData } from './api/quickApi';

export { getQuickOpenApiSpecApi, getQuickSetupApi } from './api/quickApi';
export type { QuickSetupData } from './api/quickApi';

export const quickSetupQueryKey = ['quick', 'setup'] as const;

export function useQuickSetup() {
  return useQuery<QuickSetupData>({
    queryKey: quickSetupQueryKey,
    queryFn: getQuickSetupApi,
    staleTime: 60_000,
    retry: false,
  });
}
