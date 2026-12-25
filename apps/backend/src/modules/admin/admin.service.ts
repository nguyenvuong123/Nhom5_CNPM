import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { isValidObjectId, Model, Types } from 'mongoose';
import { toObjectId } from '../../common/utils/object-id.util';
import { SystemRole, User, UserDocument } from '../auth/schemas/user.schema';
import { GroupService } from '../group/group.service';
import {
  GroupInvite,
  GroupInviteDocument,
} from '../group/schemas/group-invite.schema';
import {
  GroupMember,
  GroupMemberDocument,
} from '../group/schemas/group-member.schema';
import { Group, GroupDocument } from '../group/schemas/group.schema';
import { Status, StatusDocument } from '../group/schemas/status.schema';
import { Task, TaskDocument } from '../task/schemas/task.schema';
import { TaskService } from '../task/task.service';
import type {
  AdminListQueryDto,
  AdminTaskQueryDto,
  AdminUpdateUserDto,
} from './admin.dto';

const BCRYPT_SALT_ROUNDS = 12;
const DEFAULT_LIMIT = 20;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pageOf(query: AdminListQueryDto) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  return { page, limit, skip: (page - 1) * limit };
}

/**
 * Nghiệp vụ trang quản trị hệ thống.
 *
 * Quy tắc an toàn:
 * - Admin không tự khoá, tự hạ quyền hay tự xoá chính mình (tránh mất quyền quản trị).
 * - Chỉ xoá được tài khoản CHƯA xác nhận email (chưa có dữ liệu). Tài khoản đã dùng thì khoá.
 * - Xoá nhóm / ticket dùng lại GroupService / TaskService để cascade đúng như luồng thường.
 */
@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Group.name) private readonly groupModel: Model<GroupDocument>,
    @InjectModel(GroupMember.name)
    private readonly groupMemberModel: Model<GroupMemberDocument>,
    @InjectModel(GroupInvite.name)
    private readonly groupInviteModel: Model<GroupInviteDocument>,
    @InjectModel(Task.name) private readonly taskModel: Model<TaskDocument>,
    @InjectModel(Status.name)
    private readonly statusModel: Model<StatusDocument>,
    private readonly groupService: GroupService,
    private readonly taskService: TaskService,
  ) {}

  // ---------------------------------------------------------------------------
  // Tổng quan
  // ---------------------------------------------------------------------------

  async getStats() {
    const completedStatusIds = await this.statusModel
      .find({ isCompleted: true })
      .distinct('_id')
      .exec();

    const [
      totalUsers,
      verifiedUsers,
      lockedUsers,
      adminUsers,
      totalGroups,
      totalTasks,
      completedTasks,
      overdueTasks,
    ] = await Promise.all([
      this.userModel.countDocuments().exec(),
      this.userModel.countDocuments({ isEmailVerified: true }).exec(),
      this.userModel.countDocuments({ isLocked: true }).exec(),
      this.userModel.countDocuments({ role: SystemRole.ADMIN }).exec(),
      this.groupModel.countDocuments().exec(),
      this.taskModel.countDocuments().exec(),
      this.taskModel
        .countDocuments({ statusId: { $in: completedStatusIds } })
        .exec(),
      this.taskModel
        .countDocuments({
          deadline: { $ne: null, $lt: new Date() },
          statusId: { $nin: completedStatusIds },
        })
        .exec(),
    ]);

    return {
      totalUsers,
      verifiedUsers,
      unverifiedUsers: totalUsers - verifiedUsers,
      lockedUsers,
      adminUsers,
      totalGroups,
      totalTasks,
      completedTasks,
      overdueTasks,
    };
  }

  // ---------------------------------------------------------------------------
  // Người dùng
  // ---------------------------------------------------------------------------

  async listUsers(query: AdminListQueryDto) {
    const { page, limit, skip } = pageOf(query);
    const filter: Record<string, unknown> = {};
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const [users, total] = await Promise.all([
      this.userModel
        .find(filter)
        .select(
          'name email avatar role isEmailVerified isLocked lockedAt googleId createdAt',
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.userModel.countDocuments(filter).exec(),
    ]);

    const userIds = users.map((user) => user._id);
    const groupCounts = await this.groupMemberModel
      .aggregate<{
        _id: Types.ObjectId;
        count: number;
      }>([
        { $match: { userId: { $in: userIds } } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ])
      .exec();
    const groupCountByUser = new Map(
      groupCounts.map((row) => [row._id.toString(), row.count]),
    );

    return {
      items: users.map((user) => ({
        _id: user._id.toString(),
        name: user.name,
        email: user.email,
        avatar: user.avatar ?? null,
        role: user.role ?? SystemRole.USER,
        isEmailVerified: user.isEmailVerified,
        isLocked: Boolean(user.isLocked),
        lockedAt: user.lockedAt ?? null,
        isGoogleAccount: Boolean(user.googleId),
        groupCount: groupCountByUser.get(user._id.toString()) ?? 0,
        createdAt: (user as unknown as { createdAt?: Date }).createdAt ?? null,
      })),
      total,
      page,
      limit,
    };
  }

  async updateUser(userId: string, dto: AdminUpdateUserDto, actorId: string) {
    const user = await this.findUserOrThrow(userId);
    const isSelf = user._id.toString() === actorId;

    if (isSelf && dto.role === SystemRole.USER) {
      throw new BadRequestException(
        'Không thể tự thu quyền admin của chính mình',
      );
    }
    if (isSelf && dto.isLocked === true) {
      throw new BadRequestException(
        'Không thể tự khoá tài khoản của chính mình',
      );
    }

    if (dto.role !== undefined) {
      user.role = dto.role;
    }
    if (dto.isLocked !== undefined) {
      user.isLocked = dto.isLocked;
      user.lockedAt = dto.isLocked ? new Date() : null;
    }
    await user.save();

    this.logger.log(
      `Admin ${actorId} cập nhật user ${userId}: ${JSON.stringify(dto)}`,
    );
    return {
      _id: user._id.toString(),
      role: user.role,
      isLocked: user.isLocked,
    };
  }

  async verifyUserEmail(userId: string, actorId: string) {
    const user = await this.findUserOrThrow(userId);
    if (!user.isEmailVerified) {
      user.isEmailVerified = true;
      user.lastEmailVerificationToken = user.emailVerificationToken;
      user.lastEmailVerifiedAt = new Date();
      user.emailVerificationToken = null;
      user.emailVerificationExpiresAt = null;
      await user.save();
      this.logger.log(`Admin ${actorId} xác nhận email cho user ${userId}`);
    }
    return { _id: user._id.toString(), isEmailVerified: true };
  }

  async resetUserPassword(
    userId: string,
    newPassword: string,
    actorId: string,
  ) {
    const user = await this.findUserOrThrow(userId);
    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    this.logger.log(`Admin ${actorId} đặt lại mật khẩu cho user ${userId}`);
  }

  async deleteUnverifiedUser(userId: string, actorId: string) {
    const user = await this.findUserOrThrow(userId);
    if (user._id.toString() === actorId) {
      throw new BadRequestException(
        'Không thể tự xoá tài khoản của chính mình',
      );
    }
    if (user.isEmailVerified) {
      throw new BadRequestException(
        'Chỉ xoá được tài khoản chưa xác nhận email. Tài khoản đã sử dụng hãy khoá thay vì xoá.',
      );
    }

    const [ownedGroups, memberships] = await Promise.all([
      this.groupModel.countDocuments({ ownerId: user._id }).exec(),
      this.groupMemberModel.countDocuments({ userId: user._id }).exec(),
    ]);
    if (ownedGroups > 0 || memberships > 0) {
      throw new BadRequestException(
        'Tài khoản này đã tham gia nhóm, không thể xoá. Hãy khoá tài khoản.',
      );
    }

    await this.groupInviteModel.deleteMany({ email: user.email }).exec();
    await this.userModel.deleteOne({ _id: user._id }).exec();
    this.logger.warn(
      `Admin ${actorId} xoá user chưa xác nhận ${userId} (${user.email})`,
    );
  }

  // ---------------------------------------------------------------------------
  // Nhóm
  // ---------------------------------------------------------------------------

  async listGroups(query: AdminListQueryDto) {
    const { page, limit, skip } = pageOf(query);
    const filter: Record<string, unknown> = {};
    if (query.search) {
      filter.name = new RegExp(escapeRegex(query.search), 'i');
    }

    const [groups, total] = await Promise.all([
      this.groupModel
        .find(filter)
        .select('name description ownerId startDate endDate createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.groupModel.countDocuments(filter).exec(),
    ]);

    const groupIds = groups.map((group) => group._id);
    const ownerIds = groups.map((group) => group.ownerId);
    const [owners, memberCounts, taskCounts] = await Promise.all([
      this.userModel
        .find({ _id: { $in: ownerIds } })
        .select('name email')
        .lean()
        .exec(),
      this.countBy(this.groupMemberModel, 'groupId', groupIds),
      this.countBy(this.taskModel, 'groupId', groupIds),
    ]);
    const ownerById = new Map(
      owners.map((owner) => [owner._id.toString(), owner]),
    );

    return {
      items: groups.map((group) => {
        const owner = ownerById.get(group.ownerId.toString());
        return {
          _id: group._id.toString(),
          name: group.name,
          description: group.description ?? null,
          owner: owner
            ? {
                _id: owner._id.toString(),
                name: owner.name,
                email: owner.email,
              }
            : null,
          memberCount: memberCounts.get(group._id.toString()) ?? 0,
          taskCount: taskCounts.get(group._id.toString()) ?? 0,
          startDate: group.startDate ?? null,
          endDate: group.endDate ?? null,
          createdAt:
            (group as unknown as { createdAt?: Date }).createdAt ?? null,
        };
      }),
      total,
      page,
      limit,
    };
  }

  async deleteGroup(groupId: string, actorId: string) {
    if (!isValidObjectId(groupId)) {
      throw new NotFoundException('Nhóm không tồn tại');
    }
    const exists = await this.groupModel.exists({ _id: groupId }).exec();
    if (!exists) {
      throw new NotFoundException('Nhóm không tồn tại');
    }
    await this.groupService.deleteGroup(groupId);
    this.logger.warn(`Admin ${actorId} xoá nhóm ${groupId}`);
  }

  // ---------------------------------------------------------------------------
  // Ticket
  // ---------------------------------------------------------------------------

  async listTasks(query: AdminTaskQueryDto) {
    const { page, limit, skip } = pageOf(query);
    const filter: Record<string, unknown> = {};
    if (query.search) {
      filter.title = new RegExp(escapeRegex(query.search), 'i');
    }
    if (query.groupId) {
      filter.groupId = toObjectId(query.groupId);
    }

    const [tasks, total] = await Promise.all([
      this.taskModel
        .find(filter)
        .select(
          'title groupId statusId assigneeId creatorId deadline createdAt',
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.taskModel.countDocuments(filter).exec(),
    ]);

    const groupIds = [...new Set(tasks.map((task) => task.groupId.toString()))];
    const statusIds = [
      ...new Set(
        tasks.map((task) => task.statusId?.toString()).filter(Boolean),
      ),
    ];
    const userIds = [
      ...new Set(
        tasks
          .flatMap((task) => [task.assigneeId, task.creatorId])
          .filter((id): id is Types.ObjectId => Boolean(id))
          .map((id) => id.toString()),
      ),
    ];

    const [groups, statuses, users] = await Promise.all([
      this.groupModel
        .find({ _id: { $in: groupIds } })
        .select('name')
        .lean()
        .exec(),
      this.statusModel
        .find({ _id: { $in: statusIds } })
        .select('name color isCompleted')
        .lean()
        .exec(),
      this.userModel
        .find({ _id: { $in: userIds } })
        .select('name email')
        .lean()
        .exec(),
    ]);
    const groupById = new Map(groups.map((g) => [g._id.toString(), g]));
    const statusById = new Map(statuses.map((s) => [s._id.toString(), s]));
    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const userSummary = (id: Types.ObjectId | null | undefined) => {
      const user = id ? userById.get(id.toString()) : undefined;
      return user
        ? { _id: user._id.toString(), name: user.name, email: user.email }
        : null;
    };

    const now = Date.now();
    return {
      items: tasks.map((task) => {
        const status = task.statusId
          ? statusById.get(task.statusId.toString())
          : undefined;
        const group = groupById.get(task.groupId.toString());
        return {
          _id: task._id.toString(),
          title: task.title,
          group: group ? { _id: group._id.toString(), name: group.name } : null,
          status: status
            ? {
                _id: status._id.toString(),
                name: status.name,
                color: status.color,
                isCompleted: status.isCompleted,
              }
            : null,
          assignee: userSummary(task.assigneeId),
          creator: userSummary(task.creatorId),
          deadline: task.deadline ?? null,
          isOverdue: Boolean(
            task.deadline &&
            task.deadline.getTime() < now &&
            !status?.isCompleted,
          ),
          createdAt:
            (task as unknown as { createdAt?: Date }).createdAt ?? null,
        };
      }),
      total,
      page,
      limit,
    };
  }

  async deleteTask(groupId: string, taskId: string, actorId: string) {
    // TaskService.deleteTask tự kiểm tra quyền (admin hệ thống = owner) và cascade.
    await this.taskService.deleteTask(groupId, taskId, actorId);
    this.logger.warn(`Admin ${actorId} xoá ticket ${taskId} (nhóm ${groupId})`);
  }

  // ---------------------------------------------------------------------------

  private async findUserOrThrow(userId: string): Promise<UserDocument> {
    if (!isValidObjectId(userId)) {
      throw new NotFoundException('Người dùng không tồn tại');
    }
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('Người dùng không tồn tại');
    }
    return user;
  }

  private async countBy(
    model: Model<GroupMemberDocument> | Model<TaskDocument>,
    field: string,
    ids: Types.ObjectId[],
  ): Promise<Map<string, number>> {
    const rows = await (model as Model<GroupMemberDocument>)
      .aggregate<{
        _id: Types.ObjectId;
        count: number;
      }>([
        { $match: { [field]: { $in: ids } } },
        { $group: { _id: `$${field}`, count: { $sum: 1 } } },
      ])
      .exec();
    return new Map(rows.map((row) => [row._id.toString(), row.count]));
  }
}
