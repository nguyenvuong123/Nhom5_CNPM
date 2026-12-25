import { useState, type ReactNode } from 'react';
import {
  Button,
  Dropdown,
  Input,
  Modal,
  Result,
  Select,
  Table,
  Tabs,
  Tag,
  Tooltip,
  type MenuProps,
  type TableColumnsType,
} from 'antd';
import {
  DeleteOutlined,
  EyeOutlined,
  KeyOutlined,
  LockOutlined,
  MoreOutlined,
  SafetyCertificateOutlined,
  UnlockOutlined,
  UserOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AppPageContainer } from '@/app/layout';
import { useAuth } from '@/app/providers';
import {
  adminApi,
  adminKeys,
  type AdminGroup,
  type AdminListParams,
  type AdminTask,
  type AdminUser,
} from '@/features/admin';
import { groupDetailTabPath, ROUTES } from '@/lib/constants/routes';
import { formatDate, formatDateTime } from '@/lib/utils/formatDate';
import { getErrorMessage } from '@/services/http';
import { modalService, toastService } from '@/services/ui';

const PAGE_SIZE = 20;

// ─────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────

function useAdminAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ run }: { run: () => Promise<unknown>; success: string }) => run(),
    onSuccess: (_data, variables) => {
      toastService.success(variables.success);
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: (error) => toastService.error(getErrorMessage(error)),
  });
}

function confirmDanger(title: string, content: string, onOk: () => Promise<unknown>) {
  modalService.confirmDelete({
    title,
    content,
    okText: 'Xác nhận',
    onOk: () => onOk().then(() => undefined),
  });
}

function SearchBar({
  placeholder,
  onSearch,
  extra,
}: {
  placeholder: string;
  onSearch: (value: string) => void;
  extra?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Input.Search
        allowClear
        placeholder={placeholder}
        onSearch={(value) => onSearch(value.trim())}
        className="max-w-sm"
      />
      {extra}
    </div>
  );
}

function usePagedParams(initial: AdminListParams = {}) {
  const [params, setParams] = useState<AdminListParams>({ page: 1, limit: PAGE_SIZE, ...initial });
  return {
    params,
    setSearch: (search: string) => setParams((current) => ({ ...current, search, page: 1 })),
    setPage: (page: number) => setParams((current) => ({ ...current, page })),
    setFilter: (patch: AdminListParams) =>
      setParams((current) => ({ ...current, ...patch, page: 1 })),
  };
}

// ─────────────────────────────────────────────────────────────────
// Tổng quan
// ─────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: number | undefined;
  tone?: 'default' | 'warn' | 'good';
}) {
  const toneClass =
    tone === 'warn' ? 'text-red-600' : tone === 'good' ? 'text-green-700' : 'text-slate-900';
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${toneClass}`}>{value ?? '—'}</p>
    </div>
  );
}

function OverviewTab() {
  const stats = useQuery({ queryKey: adminKeys.stats(), queryFn: adminApi.getStats });
  const data = stats.data;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
      <StatCard label="Người dùng" value={data?.totalUsers} />
      <StatCard label="Đã xác nhận email" value={data?.verifiedUsers} tone="good" />
      <StatCard label="Chưa xác nhận email" value={data?.unverifiedUsers} />
      <StatCard label="Tài khoản bị khoá" value={data?.lockedUsers} tone="warn" />
      <StatCard label="Quản trị viên" value={data?.adminUsers} />
      <StatCard label="Nhóm" value={data?.totalGroups} />
      <StatCard label="Ticket" value={data?.totalTasks} />
      <StatCard label="Ticket hoàn thành" value={data?.completedTasks} tone="good" />
      <StatCard label="Ticket quá hạn" value={data?.overdueTasks} tone="warn" />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// Người dùng
// ─────────────────────────────────────────────────────────────────

function ResetPasswordModal({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const action = useAdminAction();
  const isValid = password.length >= 8;

  return (
    <Modal
      open={Boolean(user)}
      title={`Đặt lại mật khẩu cho ${user?.email ?? ''}`}
      okText="Đặt lại"
      cancelText="Huỷ"
      okButtonProps={{ disabled: !isValid, loading: action.isPending }}
      onCancel={() => {
        setPassword('');
        onClose();
      }}
      onOk={async () => {
        if (!user) return;
        await action.mutateAsync({
          run: () => adminApi.resetUserPassword(user._id, password),
          success: 'Đã đặt lại mật khẩu',
        });
        setPassword('');
        onClose();
      }}
      destroyOnClose
    >
      <p className="mb-2 text-sm text-slate-600">
        Người dùng sẽ đăng nhập bằng mật khẩu mới. Hãy gửi mật khẩu cho họ qua kênh an toàn.
      </p>
      <Input.Password
        autoFocus
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="Mật khẩu mới (tối thiểu 8 ký tự)"
        autoComplete="new-password"
      />
    </Modal>
  );
}

function UsersTab() {
  const { user: currentUser } = useAuth();
  const { params, setSearch, setPage } = usePagedParams();
  const users = useQuery({
    queryKey: adminKeys.users(params),
    queryFn: () => adminApi.listUsers(params),
    placeholderData: keepPreviousData,
  });
  const action = useAdminAction();
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);

  const buildMenu = (record: AdminUser): MenuProps['items'] => {
    const isSelf = record._id === currentUser?._id;
    return [
      !record.isEmailVerified && {
        key: 'verify',
        icon: <CheckCircleOutlined />,
        label: 'Xác nhận email',
        onClick: () =>
          action.mutate({
            run: () => adminApi.verifyUserEmail(record._id),
            success: `Đã xác nhận email ${record.email}`,
          }),
      },
      {
        key: 'reset',
        icon: <KeyOutlined />,
        label: 'Đặt lại mật khẩu',
        onClick: () => setResetTarget(record),
      },
      {
        key: 'role',
        icon: record.role === 'admin' ? <UserOutlined /> : <SafetyCertificateOutlined />,
        label: record.role === 'admin' ? 'Thu quyền admin' : 'Cấp quyền admin',
        disabled: isSelf,
        onClick: () =>
          confirmDanger(
            record.role === 'admin' ? 'Thu quyền admin?' : 'Cấp quyền admin?',
            record.role === 'admin'
              ? `${record.email} sẽ mất quyền quản trị hệ thống.`
              : `${record.email} sẽ có toàn quyền: vào mọi nhóm, sửa và xoá mọi dữ liệu.`,
            () =>
              action.mutateAsync({
                run: () =>
                  adminApi.updateUser(record._id, {
                    role: record.role === 'admin' ? 'user' : 'admin',
                  }),
                success: 'Đã cập nhật quyền',
              }),
          ),
      },
      {
        key: 'lock',
        icon: record.isLocked ? <UnlockOutlined /> : <LockOutlined />,
        label: record.isLocked ? 'Mở khoá tài khoản' : 'Khoá tài khoản',
        disabled: isSelf,
        danger: !record.isLocked,
        onClick: () =>
          record.isLocked
            ? action.mutate({
                run: () => adminApi.updateUser(record._id, { isLocked: false }),
                success: `Đã mở khoá ${record.email}`,
              })
            : confirmDanger(
                'Khoá tài khoản?',
                `${record.email} sẽ bị đăng xuất và không thể đăng nhập cho đến khi được mở khoá.`,
                () =>
                  action.mutateAsync({
                    run: () => adminApi.updateUser(record._id, { isLocked: true }),
                    success: `Đã khoá ${record.email}`,
                  }),
              ),
      },
      !record.isEmailVerified && { type: 'divider' as const },
      !record.isEmailVerified && {
        key: 'delete',
        icon: <DeleteOutlined />,
        label: 'Xoá tài khoản',
        danger: true,
        disabled: isSelf,
        onClick: () =>
          confirmDanger(
            'Xoá tài khoản chưa xác nhận?',
            `Tài khoản ${record.email} sẽ bị xoá vĩnh viễn. Email này có thể đăng ký lại.`,
            () =>
              action.mutateAsync({
                run: () => adminApi.deleteUser(record._id),
                success: `Đã xoá ${record.email}`,
              }),
          ),
      },
    ].filter(Boolean) as MenuProps['items'];
  };

  const columns: TableColumnsType<AdminUser> = [
    {
      title: 'Người dùng',
      key: 'user',
      render: (_, record) => (
        <div>
          <div className="font-semibold text-slate-900">
            {record.name}
            {record._id === currentUser?._id && (
              <span className="ml-1 text-xs text-slate-400">(bạn)</span>
            )}
          </div>
          <div className="text-xs text-slate-500">{record.email}</div>
        </div>
      ),
    },
    {
      title: 'Vai trò',
      dataIndex: 'role',
      width: 110,
      render: (role: AdminUser['role']) =>
        role === 'admin' ? <Tag color="gold">Admin</Tag> : <Tag>Người dùng</Tag>,
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 200,
      render: (_, record) => (
        <div className="flex flex-wrap gap-1">
          {record.isLocked ? <Tag color="red">Đã khoá</Tag> : <Tag color="green">Hoạt động</Tag>}
          {!record.isEmailVerified && <Tag color="orange">Chưa xác nhận</Tag>}
          {record.isGoogleAccount && <Tag color="blue">Google</Tag>}
        </div>
      ),
    },
    { title: 'Số nhóm', dataIndex: 'groupCount', width: 90, align: 'center' },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      width: 130,
      render: (value: string | null) => (value ? formatDate(value) : '—'),
    },
    {
      key: 'actions',
      width: 60,
      render: (_, record) => (
        <Dropdown menu={{ items: buildMenu(record) }} trigger={['click']}>
          <Button type="text" icon={<MoreOutlined />} aria-label="Thao tác" />
        </Dropdown>
      ),
    },
  ];

  return (
    <>
      <SearchBar placeholder="Tìm theo tên hoặc email" onSearch={setSearch} />
      <Table
        rowKey="_id"
        columns={columns}
        dataSource={users.data?.items}
        loading={users.isFetching}
        pagination={{
          current: params.page,
          pageSize: PAGE_SIZE,
          total: users.data?.total,
          onChange: setPage,
          showSizeChanger: false,
        }}
        scroll={{ x: 800 }}
      />
      <ResetPasswordModal user={resetTarget} onClose={() => setResetTarget(null)} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────
// Nhóm
// ─────────────────────────────────────────────────────────────────

function GroupsTab({ onShowTasks }: { onShowTasks: (group: AdminGroup) => void }) {
  const { params, setSearch, setPage } = usePagedParams();
  const groups = useQuery({
    queryKey: adminKeys.groups(params),
    queryFn: () => adminApi.listGroups(params),
    placeholderData: keepPreviousData,
  });
  const action = useAdminAction();

  const columns: TableColumnsType<AdminGroup> = [
    {
      title: 'Nhóm',
      key: 'name',
      render: (_, record) => (
        <div>
          <Link to={groupDetailTabPath(record._id, 'overview')} className="font-semibold">
            {record.name}
          </Link>
          {record.description && (
            <div className="line-clamp-1 text-xs text-slate-500">{record.description}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Owner',
      key: 'owner',
      render: (_, record) =>
        record.owner ? (
          <div>
            <div>{record.owner.name}</div>
            <div className="text-xs text-slate-500">{record.owner.email}</div>
          </div>
        ) : (
          '—'
        ),
    },
    { title: 'Thành viên', dataIndex: 'memberCount', width: 100, align: 'center' },
    { title: 'Ticket', dataIndex: 'taskCount', width: 80, align: 'center' },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      width: 130,
      render: (value: string | null) => (value ? formatDate(value) : '—'),
    },
    {
      key: 'actions',
      width: 150,
      render: (_, record) => (
        <div className="flex gap-1">
          <Tooltip title="Mở nhóm (quyền owner)">
            <Link to={groupDetailTabPath(record._id, 'tasks')}>
              <Button type="text" icon={<EyeOutlined />} aria-label="Mở nhóm" />
            </Link>
          </Tooltip>
          <Button type="link" size="small" onClick={() => onShowTasks(record)}>
            Ticket
          </Button>
          <Tooltip title="Xoá nhóm">
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label="Xoá nhóm"
              onClick={() =>
                confirmDanger(
                  `Xoá nhóm "${record.name}"?`,
                  `Toàn bộ ${record.taskCount} ticket, bình luận, tệp đính kèm, ${record.memberCount} thành viên và lời mời của nhóm sẽ bị xoá vĩnh viễn. Không thể hoàn tác.`,
                  () =>
                    action.mutateAsync({
                      run: () => adminApi.deleteGroup(record._id),
                      success: `Đã xoá nhóm ${record.name}`,
                    }),
                )
              }
            />
          </Tooltip>
        </div>
      ),
    },
  ];

  return (
    <>
      <SearchBar placeholder="Tìm theo tên nhóm" onSearch={setSearch} />
      <Table
        rowKey="_id"
        columns={columns}
        dataSource={groups.data?.items}
        loading={groups.isFetching}
        pagination={{
          current: params.page,
          pageSize: PAGE_SIZE,
          total: groups.data?.total,
          onChange: setPage,
          showSizeChanger: false,
        }}
        scroll={{ x: 800 }}
      />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────
// Ticket
// ─────────────────────────────────────────────────────────────────

function TasksTab({
  groupFilter,
  onClearGroup,
}: {
  groupFilter: AdminGroup | null;
  onClearGroup: () => void;
}) {
  const { params, setSearch, setPage } = usePagedParams();
  const effectiveParams = { ...params, groupId: groupFilter?._id };
  const tasks = useQuery({
    queryKey: adminKeys.tasks(effectiveParams),
    queryFn: () => adminApi.listTasks(effectiveParams),
    placeholderData: keepPreviousData,
  });
  const action = useAdminAction();

  const columns: TableColumnsType<AdminTask> = [
    {
      title: 'Ticket',
      dataIndex: 'title',
      render: (title: string, record) => (
        <div>
          <div className="font-semibold text-slate-900">{title}</div>
          {record.group && (
            <Link to={groupDetailTabPath(record.group._id, 'tasks')} className="text-xs">
              {record.group.name}
            </Link>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 140,
      render: (_, record) =>
        record.status ? <Tag color={record.status.color}>{record.status.name}</Tag> : '—',
    },
    {
      title: 'Người được giao',
      key: 'assignee',
      width: 180,
      render: (_, record) =>
        record.assignee?.name ?? <span className="text-slate-400">Chưa giao</span>,
    },
    {
      title: 'Deadline',
      dataIndex: 'deadline',
      width: 160,
      render: (value: string | null, record) =>
        value ? (
          <span className={record.isOverdue ? 'font-semibold text-red-600' : undefined}>
            {formatDateTime(value)}
            {record.isOverdue && ' (quá hạn)'}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      width: 110,
      render: (_, record) => (
        <div className="flex gap-1">
          {record.group && (
            <Tooltip title="Mở để xem / sửa (quyền owner)">
              <Link to={groupDetailTabPath(record.group._id, 'tasks')}>
                <Button type="text" icon={<EyeOutlined />} aria-label="Mở ticket" />
              </Link>
            </Tooltip>
          )}
          {record.group && (
            <Tooltip title="Xoá ticket">
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label="Xoá ticket"
                onClick={() =>
                  confirmDanger(
                    'Xoá ticket?',
                    `"${record.title}" cùng bình luận và tệp đính kèm sẽ bị xoá vĩnh viễn.`,
                    () =>
                      action.mutateAsync({
                        run: () => adminApi.deleteTask(record.group!._id, record._id),
                        success: 'Đã xoá ticket',
                      }),
                  )
                }
              />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <SearchBar
        placeholder="Tìm theo tiêu đề ticket"
        onSearch={setSearch}
        extra={
          groupFilter && (
            <Select
              value={groupFilter._id}
              options={[{ value: groupFilter._id, label: `Nhóm: ${groupFilter.name}` }]}
              allowClear
              onClear={onClearGroup}
              className="min-w-56"
            />
          )
        }
      />
      <Table
        rowKey="_id"
        columns={columns}
        dataSource={tasks.data?.items}
        loading={tasks.isFetching}
        pagination={{
          current: params.page,
          pageSize: PAGE_SIZE,
          total: tasks.data?.total,
          onChange: setPage,
          showSizeChanger: false,
        }}
        scroll={{ x: 800 }}
      />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────

export default function AdminPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [groupFilter, setGroupFilter] = useState<AdminGroup | null>(null);

  if (user?.role !== 'admin') {
    return (
      <AppPageContainer size="narrow">
        <Result
          status="403"
          title="Không có quyền truy cập"
          subTitle="Trang này chỉ dành cho quản trị viên hệ thống."
          extra={
            <Link to={ROUTES.DASHBOARD}>
              <Button type="primary">Về Dashboard</Button>
            </Link>
          }
        />
      </AppPageContainer>
    );
  }

  return (
    <AppPageContainer size="wide">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Quản trị hệ thống</h1>
        <p className="mt-1 text-sm text-gray-500">
          Quản lý người dùng, nhóm và ticket. Admin có quyền owner ở mọi nhóm.
        </p>
      </div>
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: 'Tổng quan', children: <OverviewTab /> },
          { key: 'users', label: 'Người dùng', children: <UsersTab /> },
          {
            key: 'groups',
            label: 'Nhóm',
            children: (
              <GroupsTab
                onShowTasks={(group) => {
                  setGroupFilter(group);
                  setActiveTab('tasks');
                }}
              />
            ),
          },
          {
            key: 'tasks',
            label: 'Ticket',
            children: (
              <TasksTab groupFilter={groupFilter} onClearGroup={() => setGroupFilter(null)} />
            ),
          },
        ]}
      />
    </AppPageContainer>
  );
}
