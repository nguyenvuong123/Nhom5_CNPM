import { apiClient, unwrapResponse } from '@/services/http';
import type { ApiResponse } from '@/services/http';
import type { SystemRole } from '@/types';

export interface AdminPage<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminListParams {
  search?: string;
  page?: number;
  limit?: number;
  groupId?: string;
}

export interface AdminStats {
  totalUsers: number;
  verifiedUsers: number;
  unverifiedUsers: number;
  lockedUsers: number;
  adminUsers: number;
  totalGroups: number;
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  avatar: string | null;
  role: SystemRole;
  isEmailVerified: boolean;
  isLocked: boolean;
  lockedAt: string | null;
  isGoogleAccount: boolean;
  groupCount: number;
  createdAt: string | null;
}

interface PersonSummary {
  _id: string;
  name: string;
  email: string;
}

export interface AdminGroup {
  _id: string;
  name: string;
  description: string | null;
  owner: PersonSummary | null;
  memberCount: number;
  taskCount: number;
  startDate: string | null;
  endDate: string | null;
  createdAt: string | null;
}

export interface AdminTask {
  _id: string;
  title: string;
  group: { _id: string; name: string } | null;
  status: { _id: string; name: string; color: string; isCompleted: boolean } | null;
  assignee: PersonSummary | null;
  creator: PersonSummary | null;
  deadline: string | null;
  isOverdue: boolean;
  createdAt: string | null;
}

function cleanParams(params: AdminListParams) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  );
}

export const adminApi = {
  getStats: () => unwrapResponse(apiClient.get<ApiResponse<AdminStats>>('/admin/stats')),

  listUsers: (params: AdminListParams) =>
    unwrapResponse(
      apiClient.get<ApiResponse<AdminPage<AdminUser>>>('/admin/users', {
        params: cleanParams(params),
      }),
    ),
  updateUser: (userId: string, body: { role?: SystemRole; isLocked?: boolean }) =>
    apiClient.patch(`/admin/users/${userId}`, body),
  verifyUserEmail: (userId: string) => apiClient.post(`/admin/users/${userId}/verify-email`),
  resetUserPassword: (userId: string, newPassword: string) =>
    apiClient.post(`/admin/users/${userId}/reset-password`, { newPassword }),
  deleteUser: (userId: string) => apiClient.delete(`/admin/users/${userId}`),

  listGroups: (params: AdminListParams) =>
    unwrapResponse(
      apiClient.get<ApiResponse<AdminPage<AdminGroup>>>('/admin/groups', {
        params: cleanParams(params),
      }),
    ),
  deleteGroup: (groupId: string) => apiClient.delete(`/admin/groups/${groupId}`),

  listTasks: (params: AdminListParams) =>
    unwrapResponse(
      apiClient.get<ApiResponse<AdminPage<AdminTask>>>('/admin/tasks', {
        params: cleanParams(params),
      }),
    ),
  deleteTask: (groupId: string, taskId: string) =>
    apiClient.delete(`/admin/groups/${groupId}/tasks/${taskId}`),
};

export const adminKeys = {
  all: ['admin'] as const,
  stats: () => ['admin', 'stats'] as const,
  users: (params: AdminListParams) => ['admin', 'users', params] as const,
  groups: (params: AdminListParams) => ['admin', 'groups', params] as const,
  tasks: (params: AdminListParams) => ['admin', 'tasks', params] as const,
};
