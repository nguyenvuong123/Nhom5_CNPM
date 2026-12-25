import type { QuickPublicUrls } from './quick-config.service';
import { QUICK_READ_SCOPE, QUICK_WRITE_SCOPE } from './quick.constants';

/*
 * OpenAPI spec dành riêng cho AWS Quick (Custom action connector).
 *
 * Ràng buộc của AWS Quick (docs.aws.amazon.com/quick/latest/userguide/openapi-integration.html):
 * - OpenAPI >= 3.0.0, JSON, <= 1 MB, 1-100 operations
 * - operationId khớp ^[a-zA-Z0-9_ ]{1,256}$, mọi operation/parameter phải có description
 * - Không dùng kiểu array, allOf/oneOf/anyOf/not, $ref vòng
 * - Chỉ application/json
 * - Quick không đọc `security` ở root → khai báo security trên từng operation
 *
 * Quyền: các operation GET dùng scope quick.read; duy nhất updateTask (PATCH) dùng
 * quick.write. Không có operation xoá — JwtStrategy cũng chặn DELETE với token Quick.
 *
 * Vì vậy các filter dạng danh sách được khai báo là string phân tách bởi dấu phẩy
 * (backend đã chấp nhận dạng này) và response chỉ mô tả object chung.
 */

export type ParameterLocation = 'path' | 'query';

export interface ParameterDef {
  name: string;
  in: ParameterLocation;
  description: string;
  required?: boolean;
  format?: 'date-time';
}

export interface RequestBodyFieldDef {
  name: string;
  description: string;
  displayName: string;
  format?: 'date-time';
  nullable?: boolean;
}

export interface OperationDef {
  method?: 'get' | 'patch';
  path: string;
  requestBody?: RequestBodyFieldDef[];
  operationId: string;
  summary: string;
  description: string;
  parameters?: ParameterDef[];
}

const GROUP_ID: ParameterDef = {
  name: 'groupId',
  in: 'path',
  required: true,
  description:
    'ID (MongoDB ObjectId) của nhóm. Lấy từ trường _id trong kết quả của listMyGroups.',
};

const TASK_ID: ParameterDef = {
  name: 'taskId',
  in: 'path',
  required: true,
  description:
    'ID (MongoDB ObjectId) của công việc. Lấy từ kết quả của listGroupTasks hoặc listMyTasks.',
};

const DATE_FROM: ParameterDef = {
  name: 'dateFrom',
  in: 'query',
  format: 'date-time',
  description:
    'Chỉ lấy công việc có deadline từ thời điểm này trở đi. Định dạng ISO-8601, ví dụ 2026-03-01T00:00:00.000Z.',
};

const DATE_TO: ParameterDef = {
  name: 'dateTo',
  in: 'query',
  format: 'date-time',
  description:
    'Chỉ lấy công việc có deadline đến thời điểm này. Định dạng ISO-8601, ví dụ 2026-03-31T23:59:59.999Z.',
};

const STATUS_IDS: ParameterDef = {
  name: 'statusIds',
  in: 'query',
  description:
    'Lọc theo trạng thái. Một hoặc nhiều statusId phân tách bởi dấu phẩy. Lấy statusId từ listGroupStatuses.',
};

const LABEL_IDS: ParameterDef = {
  name: 'labelIds',
  in: 'query',
  description:
    'Lọc theo nhãn. Một hoặc nhiều labelId phân tách bởi dấu phẩy. Lấy labelId từ listGroupLabels.',
};

const OPERATIONS: OperationDef[] = [
  {
    path: '/auth/me',
    operationId: 'getCurrentUser',
    summary: 'Thông tin người dùng hiện tại',
    description:
      'Trả về hồ sơ (tên, email, avatar) của người dùng đã kết nối AWS Quick. Dùng khi cần biết "tôi là ai" hoặc userId của chính mình để lọc công việc theo assigneeId.',
  },
  {
    path: '/dashboard/me',
    operationId: 'getMyDashboard',
    summary: 'Dashboard cá nhân',
    description:
      'Tổng quan các công việc được giao cho người dùng hiện tại trên tất cả các nhóm: số lượng theo trạng thái, quá hạn, sắp đến hạn. Dùng để trả lời câu hỏi tổng quát như "tôi còn bao nhiêu việc chưa xong".',
  },
  {
    path: '/tasks/my',
    operationId: 'listMyTasks',
    summary: 'Công việc được giao cho tôi',
    description:
      'Danh sách công việc được giao cho người dùng hiện tại, nhóm theo từng nhóm. Hỗ trợ tìm theo tiêu đề và lọc theo nhóm, trạng thái, nhãn, khoảng deadline.',
    parameters: [
      {
        name: 'q',
        in: 'query',
        description:
          'Từ khóa tìm trong tiêu đề công việc (không phân biệt hoa thường, tối đa 200 ký tự).',
      },
      {
        name: 'groupIds',
        in: 'query',
        description:
          'Chỉ lấy công việc thuộc các nhóm này. Một hoặc nhiều groupId phân tách bởi dấu phẩy. Lấy groupId từ listMyGroups.',
      },
      STATUS_IDS,
      LABEL_IDS,
      DATE_FROM,
      DATE_TO,
    ],
  },
  {
    path: '/groups',
    operationId: 'listMyGroups',
    summary: 'Danh sách nhóm của tôi',
    description:
      'Danh sách các nhóm mà người dùng hiện tại là thành viên, kèm vai trò và số thành viên. Gọi operation này trước để lấy groupId cho các operation theo nhóm.',
  },
  {
    path: '/groups/{groupId}',
    operationId: 'getGroupDetail',
    summary: 'Chi tiết nhóm',
    description:
      'Thông tin chi tiết của một nhóm, gồm mô tả và danh sách thành viên (userId, tên, email, vai trò). Dùng để tra cứu userId của thành viên khi lọc công việc theo assigneeId.',
    parameters: [GROUP_ID],
  },
  {
    path: '/groups/{groupId}/dashboard',
    operationId: 'getGroupDashboard',
    summary: 'Dashboard của nhóm',
    description:
      'Thống kê tiến độ của nhóm: tổng số công việc, số đã hoàn thành, tỷ lệ hoàn thành, số quá hạn, phân bổ theo trạng thái, thống kê theo từng thành viên và các công việc cần chú ý.',
    parameters: [GROUP_ID],
  },
  {
    path: '/groups/{groupId}/statuses',
    operationId: 'listGroupStatuses',
    summary: 'Trạng thái công việc của nhóm',
    description:
      'Danh sách trạng thái (cột Kanban) của nhóm, ví dụ Todo, Doing, Done, kèm statusId và cờ isCompleted. Dùng để lấy statusId khi lọc công việc.',
    parameters: [GROUP_ID],
  },
  {
    path: '/groups/{groupId}/labels',
    operationId: 'listGroupLabels',
    summary: 'Nhãn của nhóm',
    description:
      'Danh sách nhãn (label) của nhóm kèm labelId và màu. Dùng để lấy labelId khi lọc công việc.',
    parameters: [GROUP_ID],
  },
  {
    path: '/groups/{groupId}/tasks/list',
    operationId: 'listGroupTasks',
    summary: 'Danh sách công việc của nhóm',
    description:
      'Danh sách phẳng tất cả công việc trong nhóm kèm trạng thái, người được giao, nhãn và deadline. Hỗ trợ tìm theo tiêu đề và lọc theo người được giao, trạng thái, nhãn, khoảng deadline.',
    parameters: [
      GROUP_ID,
      {
        name: 'search',
        in: 'query',
        description:
          'Từ khóa tìm trong tiêu đề công việc (không phân biệt hoa thường, tối đa 200 ký tự).',
      },
      {
        name: 'assigneeId',
        in: 'query',
        description:
          'Chỉ lấy công việc giao cho người dùng này. Lấy userId từ getGroupDetail hoặc getCurrentUser.',
      },
      STATUS_IDS,
      LABEL_IDS,
      DATE_FROM,
      DATE_TO,
    ],
  },
  {
    path: '/groups/{groupId}/tasks/{taskId}',
    operationId: 'getTaskDetail',
    summary: 'Chi tiết công việc',
    description:
      'Chi tiết một công việc: tiêu đề, mô tả, trạng thái, độ ưu tiên, người tạo, người được giao, nhãn, deadline và danh sách tệp đính kèm.',
    parameters: [GROUP_ID, TASK_ID],
  },
  {
    path: '/groups/{groupId}/tasks/{taskId}/comments',
    operationId: 'listTaskComments',
    summary: 'Bình luận của công việc',
    description:
      'Danh sách bình luận của một công việc theo thứ tự thời gian, kèm tên người bình luận.',
    parameters: [GROUP_ID, TASK_ID],
  },
  {
    method: 'patch',
    path: '/groups/{groupId}/tasks/{taskId}',
    operationId: 'updateTask',
    summary: 'Chỉnh sửa công việc',
    description:
      'Cập nhật một phần công việc: chỉ gửi các trường cần đổi, trường không gửi giữ nguyên. Dùng getTaskDetail trước để xem giá trị hiện tại, listGroupStatuses để lấy statusId và getGroupDetail để lấy userId của người được giao. Operation này không xoá công việc; AWS Quick không có quyền xoá.',
    parameters: [GROUP_ID, TASK_ID],
    requestBody: [
      {
        name: 'title',
        displayName: 'Tiêu đề',
        description: 'Tiêu đề mới của công việc, 1-200 ký tự.',
      },
      {
        name: 'description',
        displayName: 'Mô tả',
        description:
          'Mô tả mới của công việc (cho phép HTML đơn giản, tối đa 20000 ký tự). Gửi giá trị này sẽ thay thế toàn bộ mô tả cũ.',
      },
      {
        name: 'statusId',
        displayName: 'Trạng thái',
        description:
          'ID trạng thái mới, lấy từ listGroupStatuses. Ví dụ chuyển sang trạng thái có isCompleted=true để đánh dấu hoàn thành.',
      },
      {
        name: 'assigneeId',
        displayName: 'Người được giao',
        nullable: true,
        description:
          'userId của thành viên nhóm được giao việc, lấy từ getGroupDetail. Gửi null để bỏ giao việc.',
      },
      {
        name: 'deadline',
        displayName: 'Deadline',
        format: 'date-time',
        nullable: true,
        description:
          'Deadline mới theo ISO-8601, ví dụ 2026-03-31T17:00:00.000Z. Không được ở quá khứ. Gửi null để xoá deadline.',
      },
    ],
  },
];

function buildParameter(parameter: ParameterDef) {
  return {
    name: parameter.name,
    in: parameter.in,
    required: parameter.in === 'path' ? true : Boolean(parameter.required),
    description: parameter.description,
    schema: parameter.format
      ? { type: 'string', format: parameter.format }
      : { type: 'string' },
  };
}

function buildRequestBody(fields: RequestBodyFieldDef[]) {
  const properties: Record<string, Record<string, unknown>> = {};
  for (const field of fields) {
    properties[field.name] = {
      type: 'string',
      description: field.description,
      'x-amzn-form-display-name': field.displayName,
      ...(field.format ? { format: field.format } : {}),
      ...(field.nullable ? { nullable: true } : {}),
    };
  }

  return {
    required: true,
    description: 'Các trường cần cập nhật. Chỉ gửi những trường muốn thay đổi.',
    content: {
      'application/json': {
        schema: { type: 'object', properties },
      },
    },
  };
}

function buildOperation(operation: OperationDef) {
  const isWrite = (operation.method ?? 'get') !== 'get';
  return {
    operationId: operation.operationId,
    summary: operation.summary,
    description: operation.description,
    'x-amzn-operation-type': isWrite ? 'write' : 'read',
    security: [
      { quickOAuth: [isWrite ? QUICK_WRITE_SCOPE : QUICK_READ_SCOPE] },
    ],
    parameters: (operation.parameters ?? []).map(buildParameter),
    ...(operation.requestBody
      ? { requestBody: buildRequestBody(operation.requestBody) }
      : {}),
    responses: {
      '200': {
        description:
          'Thành công. Body có dạng { statusCode, data } với data là kết quả.',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              description: 'Wrapper chuẩn của API',
              properties: {
                statusCode: { type: 'integer', description: 'Mã HTTP' },
                data: { type: 'object', description: 'Dữ liệu trả về' },
              },
            },
          },
        },
      },
      ...(isWrite
        ? {
            '400': {
              description:
                'Dữ liệu không hợp lệ (deadline ở quá khứ, statusId/assigneeId không thuộc nhóm...)',
            },
          }
        : {}),
      '401': { description: 'Token không hợp lệ hoặc đã hết hạn' },
      '403': {
        description:
          'Người dùng không phải thành viên của nhóm hoặc token không có quyền với thao tác này',
      },
      '404': { description: 'Không tìm thấy nhóm hoặc công việc' },
    },
  };
}

export function buildQuickOpenApiSpec(urls: QuickPublicUrls) {
  const paths: Record<
    string,
    Partial<Record<'get' | 'patch', ReturnType<typeof buildOperation>>>
  > = {};
  for (const operation of OPERATIONS) {
    paths[operation.path] = {
      ...paths[operation.path],
      [operation.method ?? 'get']: buildOperation(operation),
    };
  }

  return {
    openapi: '3.0.3',
    info: {
      title: 'Tasks Management Platform',
      version: '1.0.0',
      description:
        'API của Tasks Management Platform cho AWS Quick: tra cứu nhóm, công việc, bình luận, dashboard tiến độ và chỉnh sửa công việc của người dùng đã đăng nhập. Không có thao tác xoá.',
    },
    servers: [{ url: urls.baseUrl, description: 'Backend công khai' }],
    paths,
    components: {
      securitySchemes: {
        quickOAuth: {
          type: 'oauth2',
          description:
            'OAuth 2.0 Authorization Code. Người dùng đăng nhập bằng tài khoản Tasks Platform.',
          flows: {
            authorizationCode: {
              authorizationUrl: urls.authorizationUrl,
              tokenUrl: urls.tokenUrl,
              refreshUrl: urls.tokenUrl,
              scopes: {
                [QUICK_READ_SCOPE]:
                  'Đọc nhóm, công việc, bình luận và dashboard',
                [QUICK_WRITE_SCOPE]: 'Chỉnh sửa công việc (không có quyền xoá)',
              },
            },
          },
        },
      },
    },
  };
}

export const QUICK_OPENAPI_OPERATION_COUNT = OPERATIONS.length;
