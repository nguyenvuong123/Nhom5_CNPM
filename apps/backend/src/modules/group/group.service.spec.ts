import { BadRequestException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { GroupService } from './group.service';
import { Group } from './schemas/group.schema';
import { GroupMember } from './schemas/group-member.schema';
import { GroupInvite } from './schemas/group-invite.schema';
import { Status } from './schemas/status.schema';
import { Label } from './schemas/label.schema';
import { Task } from '../task/schemas/task.schema';
import { TaskLabel } from '../task/schemas/task-label.schema';
import { TaskComment } from '../task/schemas/task-comment.schema';
import { TaskAttachment } from '../task/schemas/task-attachment.schema';
import { TaskFileStorageService } from '../task/services/task-file-storage.service';
import { User } from '../auth/schemas/user.schema';
import { MailService } from '../../common/mail/mail.service';
import { DEFAULT_STATUSES, GROUP_ERRORS } from './group.constants';
import { InviteStatus } from './enums/invite-status.enum';

// ---------------------------------------------------------------------------
// Mock helpers
// ---------------------------------------------------------------------------

/** Builds a .select().lean().exec() chain that resolves to `value`. */
function selectLeanExec(value: unknown) {
  const exec = jest.fn().mockResolvedValue(value);
  const lean = jest.fn().mockReturnValue({ exec });
  const select = jest.fn().mockReturnValue({ lean, exec });
  return { select };
}

/** Builds a .exists().exec() chain that resolves to `value`. */
function existsExec(value: unknown) {
  const exec = jest.fn().mockResolvedValue(value);
  return { exec };
}

/**
 * Chainable query mock: supports .select() / .lean() / .session() / .sort()
 * in any order and resolves to `value` on .exec().
 */
function chain(value: unknown) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['select', 'lean', 'session', 'sort']) {
    query[method] = jest.fn(() => query);
  }
  query.exec = jest.fn().mockResolvedValue(value);
  return query;
}
/** Builds a mock Mongoose session with withTransaction + endSession. */
function buildMockSession(txImpl?: (fn: () => Promise<void>) => Promise<void>) {
  return {
    withTransaction: jest
      .fn()
      .mockImplementation(txImpl ?? ((fn: () => Promise<void>) => fn())),
    endSession: jest.fn().mockResolvedValue(undefined),
  };
}

// ---------------------------------------------------------------------------
// Model builder factories
// ---------------------------------------------------------------------------

function buildGroupModel() {
  return {
    findOne: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    aggregate: jest.fn(),
    db: { startSession: jest.fn() },
  };
}

function buildGroupMemberModel() {
  return {
    find: jest.fn(),
    insertMany: jest.fn(),
    exists: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
    updateMany: jest.fn(),
    aggregate: jest.fn(),
  };
}

function buildGroupInviteModel() {
  return {
    updateMany: jest.fn(),
    insertMany: jest.fn(),
    deleteMany: jest.fn(),
    exists: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    updateOne: jest.fn(),
    deleteOne: jest.fn(),
  };
}

function buildStatusModel() {
  return {
    exists: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
    insertMany: jest.fn(),
    aggregate: jest.fn(),
  };
}

function buildLabelModel() {
  return {
    insertMany: jest.fn(),
    exists: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
    find: jest.fn(),
  };
}

function buildTaskModel() {
  return {
    countDocuments: jest.fn(),
    updateMany: jest.fn(),
    aggregate: jest.fn(),
  };
}

function buildTaskLabelModel() {
  return {
    deleteMany: jest.fn(),
  };
}

function buildUserModel() {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    findById: jest.fn(),
  };
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const GROUP_ID = new Types.ObjectId().toHexString();
const USER_ID = new Types.ObjectId().toHexString();
const TARGET_USER_ID = new Types.ObjectId().toHexString();
const STATUS_ID = new Types.ObjectId().toHexString();
const LABEL_ID = new Types.ObjectId().toHexString();

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('GroupService', () => {
  let service: GroupService;
  let groupModel: ReturnType<typeof buildGroupModel>;
  let groupMemberModel: ReturnType<typeof buildGroupMemberModel>;
  let groupInviteModel: ReturnType<typeof buildGroupInviteModel>;
  let statusModel: ReturnType<typeof buildStatusModel>;
  let labelModel: ReturnType<typeof buildLabelModel>;
  let taskModel: ReturnType<typeof buildTaskModel>;
  let taskLabelModel: ReturnType<typeof buildTaskLabelModel>;
  let userModel: ReturnType<typeof buildUserModel>;
  let mailService: jest.Mocked<Pick<MailService, 'sendGroupInviteEmail'>>;

  beforeEach(async () => {
    groupModel = buildGroupModel();
    groupMemberModel = buildGroupMemberModel();
    groupInviteModel = buildGroupInviteModel();
    statusModel = buildStatusModel();
    labelModel = buildLabelModel();
    taskModel = buildTaskModel();
    taskLabelModel = buildTaskLabelModel();
    userModel = buildUserModel();

    const mockMailService = {
      sendGroupInviteEmail: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GroupService,
        { provide: getModelToken(Group.name), useValue: groupModel },
        {
          provide: getModelToken(GroupMember.name),
          useValue: groupMemberModel,
        },
        {
          provide: getModelToken(GroupInvite.name),
          useValue: groupInviteModel,
        },
        { provide: getModelToken(Status.name), useValue: statusModel },
        { provide: getModelToken(Label.name), useValue: labelModel },
        { provide: getModelToken(Task.name), useValue: taskModel },
        { provide: getModelToken(TaskLabel.name), useValue: taskLabelModel },
        {
          provide: getModelToken(TaskComment.name),
          useValue: { deleteMany: jest.fn() },
        },
        {
          provide: getModelToken(TaskAttachment.name),
          useValue: { deleteMany: jest.fn(), find: jest.fn() },
        },
        {
          provide: TaskFileStorageService,
          useValue: { deleteGroupDirectory: jest.fn() },
        },
        { provide: getModelToken(User.name), useValue: userModel },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('http://localhost:5173') },
        },
        { provide: MailService, useValue: mockMailService },
      ],
    }).compile();

    service = module.get<GroupService>(GroupService);
    mailService = mockMailService as jest.Mocked<
      Pick<MailService, 'sendGroupInviteEmail'>
    >;
  });

  afterEach(() => jest.resetAllMocks());

  // -------------------------------------------------------------------------
  // createGroup
  // -------------------------------------------------------------------------
  describe('createGroup', () => {
    const USER_EMAIL = 'owner@example.com';

    function setupCreateGroupMocks(createdGroup: Record<string, unknown>) {
      groupModel.db.startSession.mockResolvedValue(buildMockSession());
      groupModel.findOne.mockReturnValue(chain(null));
      groupModel.create.mockResolvedValue([createdGroup]);
      groupMemberModel.insertMany.mockResolvedValue([]);
      statusModel.insertMany.mockResolvedValue([]);
      labelModel.insertMany.mockResolvedValue([]);
    }

    it('returns { _id, name, ownerId, createdAt } on success', async () => {
      const fakeGroupId = new Types.ObjectId();
      const now = new Date();
      setupCreateGroupMocks({
        _id: fakeGroupId,
        name: 'Test Group',
        ownerId: new Types.ObjectId(USER_ID),
        createdAt: now,
      });

      const result = await service.createGroup(
        { name: 'Test Group' },
        USER_ID,
        USER_EMAIL,
      );

      expect(result._id).toBe(fakeGroupId.toString());
      expect(result.name).toBe('Test Group');
      expect(result.ownerId).toBe(USER_ID);
      expect(groupMemberModel.insertMany).toHaveBeenCalledTimes(1);
    });

    it('seeds the default statuses when none are provided', async () => {
      setupCreateGroupMocks({
        _id: new Types.ObjectId(),
        name: 'G',
        ownerId: new Types.ObjectId(USER_ID),
        createdAt: new Date(),
      });

      await service.createGroup({ name: 'G' }, USER_ID, USER_EMAIL);

      expect(statusModel.insertMany).toHaveBeenCalledTimes(1);
      const [statuses] = statusModel.insertMany.mock.calls[0] as [
        Array<{ slug: string }>,
      ];
      expect(statuses.map((s) => s.slug).sort()).toEqual(
        DEFAULT_STATUSES.map((s) => s.slug).sort(),
      );
    });
  });

  // -------------------------------------------------------------------------
  // inviteMember
  // -------------------------------------------------------------------------
  describe('inviteMember', () => {
    const dto = { email: 'newuser@example.com' };
    const INVITER_EMAIL = 'inviter@example.com';
    const invitedUserId = new Types.ObjectId();

    function setupInviteMocks() {
      groupModel.findById.mockReturnValue(chain({ name: 'MyGroup' }));
      userModel.findById.mockReturnValue(chain({ name: 'Inviter' }));
      userModel.find.mockReturnValue(chain([]));
      groupMemberModel.find.mockReturnValue(chain([]));
      groupInviteModel.updateMany.mockResolvedValue({});
      groupInviteModel.insertMany.mockResolvedValue([]);
    }

    it('throws ALREADY_MEMBER when email is already a member', async () => {
      setupInviteMocks();
      userModel.find.mockReturnValue(
        chain([{ _id: invitedUserId, email: dto.email }]),
      );
      groupMemberModel.find.mockReturnValue(chain([{ userId: invitedUserId }]));

      await expect(
        service.inviteMember(GROUP_ID, dto, USER_ID, INVITER_EMAIL),
      ).rejects.toThrow(GROUP_ERRORS.ALREADY_MEMBER);
      expect(groupInviteModel.insertMany).not.toHaveBeenCalled();
    });

    it('throws ALREADY_MEMBER when inviting yourself', async () => {
      setupInviteMocks();

      await expect(
        service.inviteMember(
          GROUP_ID,
          { email: INVITER_EMAIL },
          USER_ID,
          INVITER_EMAIL,
        ),
      ).rejects.toThrow(GROUP_ERRORS.ALREADY_MEMBER);
    });

    it('expires previous pending invites and sends a new invite email', async () => {
      setupInviteMocks();

      await service.inviteMember(GROUP_ID, dto, USER_ID, INVITER_EMAIL);

      expect(groupInviteModel.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ status: InviteStatus.PENDING }),
        { $set: { status: InviteStatus.EXPIRED } },
        undefined,
      );
      expect(mailService.sendGroupInviteEmail).toHaveBeenCalledTimes(1);
      const payload = mailService.sendGroupInviteEmail.mock.calls[0][0];
      expect(payload.toEmail).toBe('newuser@example.com');
      expect(payload.groupName).toBe('MyGroup');
    });

    it('performs compensating delete when email send fails', async () => {
      setupInviteMocks();
      mailService.sendGroupInviteEmail.mockRejectedValue(
        new Error('SMTP error'),
      );
      groupInviteModel.deleteOne.mockReturnValue(chain({}));

      await expect(
        service.inviteMember(GROUP_ID, dto, USER_ID, INVITER_EMAIL),
      ).rejects.toThrow('Không thể gửi email lời mời');
      expect(groupInviteModel.deleteOne).toHaveBeenCalledTimes(1);
    });
  });

  // -------------------------------------------------------------------------
  // acceptInvite
  // -------------------------------------------------------------------------
  describe('acceptInvite', () => {
    const userEmail = 'user@example.com';
    const validInvite = {
      _id: new Types.ObjectId(),
      inviteToken: 'valid-token',
      email: userEmail,
      role: 'member',
      status: InviteStatus.PENDING,
      expiresAt: new Date(Date.now() + 86400000),
      groupId: new Types.ObjectId(GROUP_ID),
    };

    function setupAcceptMocks(invite: unknown, isMember: unknown = null) {
      groupInviteModel.findOne.mockReturnValue(chain(invite));
      groupMemberModel.exists.mockReturnValue(chain(isMember));
      groupModel.findById.mockReturnValue(chain({ name: 'TestGroup' }));
    }

    it('throws INVITE_INVALID_TOKEN when token not found', async () => {
      setupAcceptMocks(null);

      await expect(
        service.acceptInvite({ token: 'bad-token' }, USER_ID, userEmail),
      ).rejects.toThrow(GROUP_ERRORS.INVITE_INVALID_TOKEN);
    });

    it('throws INVITE_EMAIL_MISMATCH when email does not match', async () => {
      setupAcceptMocks(validInvite);

      await expect(
        service.acceptInvite(
          { token: 'valid-token' },
          USER_ID,
          'other@test.com',
        ),
      ).rejects.toThrow(GROUP_ERRORS.INVITE_EMAIL_MISMATCH);
    });

    it('throws INVITE_EXPIRED when status is not PENDING and user is not a member', async () => {
      setupAcceptMocks({ ...validInvite, status: InviteStatus.EXPIRED });

      await expect(
        service.acceptInvite({ token: 'valid-token' }, USER_ID, userEmail),
      ).rejects.toThrow(GROUP_ERRORS.INVITE_EXPIRED);
    });

    it('throws INVITE_EXPIRED when expiresAt is in the past', async () => {
      setupAcceptMocks({
        ...validInvite,
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(
        service.acceptInvite({ token: 'valid-token' }, USER_ID, userEmail),
      ).rejects.toThrow(GROUP_ERRORS.INVITE_EXPIRED);
    });

    it('is idempotent when user is already in the group', async () => {
      setupAcceptMocks(validInvite, { _id: new Types.ObjectId() });
      groupInviteModel.updateMany.mockReturnValue(chain({}));

      const result = await service.acceptInvite(
        { token: 'valid-token' },
        USER_ID,
        userEmail,
      );

      expect(result).toEqual({ groupId: GROUP_ID, groupName: 'TestGroup' });
      expect(groupMemberModel.insertMany).not.toHaveBeenCalled();
    });

    it('creates membership and returns { groupId, groupName } on success', async () => {
      setupAcceptMocks(validInvite);
      groupModel.db.startSession.mockResolvedValue(buildMockSession());
      groupMemberModel.insertMany.mockResolvedValue([]);
      groupInviteModel.updateMany.mockResolvedValue({});

      const result = await service.acceptInvite(
        { token: 'valid-token' },
        USER_ID,
        userEmail,
      );

      expect(result.groupId).toBe(GROUP_ID);
      expect(result.groupName).toBe('TestGroup');
      expect(groupMemberModel.insertMany).toHaveBeenCalledTimes(1);
    });
  });

  // -------------------------------------------------------------------------
  // removeMember
  // -------------------------------------------------------------------------
  describe('removeMember', () => {
    function setupRemoveMocks(memberDoc: unknown) {
      groupModel.findById.mockReturnValue(
        chain({ ownerId: new Types.ObjectId(USER_ID) }),
      );
      groupMemberModel.findOne.mockReturnValue(chain(memberDoc));
      groupModel.db.startSession.mockResolvedValue(buildMockSession());
      groupMemberModel.deleteOne.mockResolvedValue({});
      groupInviteModel.deleteMany.mockResolvedValue({});
      taskModel.updateMany.mockResolvedValue({});
      userModel.find.mockReturnValue(
        chain([{ _id: new Types.ObjectId(TARGET_USER_ID), email: 'T@x.com ' }]),
      );
    }

    it('throws BadRequestException for invalid userId format', async () => {
      await expect(
        service.removeMember(GROUP_ID, 'not-an-objectid', USER_ID),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws CANNOT_REMOVE_OWNER when target is the group owner', async () => {
      setupRemoveMocks({ _id: new Types.ObjectId() });

      await expect(
        service.removeMember(GROUP_ID, USER_ID, USER_ID),
      ).rejects.toThrow(GROUP_ERRORS.CANNOT_REMOVE_OWNER);
    });

    it('throws TARGET_NOT_MEMBER when not in group', async () => {
      setupRemoveMocks(null);

      await expect(
        service.removeMember(GROUP_ID, TARGET_USER_ID, USER_ID),
      ).rejects.toThrow(GROUP_ERRORS.TARGET_NOT_MEMBER);
    });

    it('deletes membership, revokes accepted invites and unassigns tasks', async () => {
      setupRemoveMocks({ _id: new Types.ObjectId() });

      await service.removeMember(GROUP_ID, TARGET_USER_ID, USER_ID);

      expect(groupMemberModel.deleteOne).toHaveBeenCalledTimes(1);
      expect(taskModel.updateMany).toHaveBeenCalledTimes(1);
      // Không xóa invite accepted thì GroupMemberGuard sẽ tự phục hồi membership
      expect(groupInviteModel.deleteMany).toHaveBeenCalledWith(
        {
          groupId: new Types.ObjectId(GROUP_ID),
          email: { $in: ['t@x.com'] },
          status: InviteStatus.ACCEPTED,
        },
        expect.anything(),
      );
    });
  });
  // -------------------------------------------------------------------------
  // deleteStatus
  // -------------------------------------------------------------------------

  describe('deleteStatus', () => {
    it('throws BadRequestException for invalid statusId format', async () => {
      await expect(service.deleteStatus(GROUP_ID, 'bad-id')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws STATUS_NOT_FOUND when status not in group', async () => {
      statusModel.findOne.mockReturnValue(selectLeanExec(null));

      await expect(service.deleteStatus(GROUP_ID, STATUS_ID)).rejects.toThrow(
        GROUP_ERRORS.STATUS_NOT_FOUND,
      );
    });

    it('throws STATUS_CANNOT_DELETE_DEFAULT when isDefault=true', async () => {
      statusModel.findOne.mockReturnValue(
        selectLeanExec({ _id: new Types.ObjectId(STATUS_ID), isDefault: true }),
      );

      await expect(service.deleteStatus(GROUP_ID, STATUS_ID)).rejects.toThrow(
        GROUP_ERRORS.STATUS_CANNOT_DELETE_DEFAULT,
      );
    });

    it('throws STATUS_HAS_TASKS when tasks > 0 (inside transaction)', async () => {
      statusModel.findOne.mockReturnValue(
        selectLeanExec({
          _id: new Types.ObjectId(STATUS_ID),
          isDefault: false,
        }),
      );
      const mockSession = buildMockSession((fn) => fn());
      groupModel.db.startSession.mockResolvedValue(mockSession);
      taskModel.countDocuments.mockResolvedValue(3);

      await expect(service.deleteStatus(GROUP_ID, STATUS_ID)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('calls statusModel.deleteOne on success', async () => {
      statusModel.findOne.mockReturnValue(
        selectLeanExec({
          _id: new Types.ObjectId(STATUS_ID),
          isDefault: false,
        }),
      );
      const mockSession = buildMockSession((fn) => fn());
      groupModel.db.startSession.mockResolvedValue(mockSession);
      taskModel.countDocuments.mockResolvedValue(0);
      statusModel.deleteOne.mockResolvedValue({ deletedCount: 1 });

      await service.deleteStatus(GROUP_ID, STATUS_ID);

      expect(statusModel.deleteOne).toHaveBeenCalledTimes(1);
    });
  });

  // -------------------------------------------------------------------------
  // createStatus
  // -------------------------------------------------------------------------

  describe('createStatus', () => {
    it('throws BadRequestException when slug already exists in group', async () => {
      statusModel.exists.mockReturnValue(existsExec(true));

      await expect(
        service.createStatus(GROUP_ID, { name: 'Todo' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // -------------------------------------------------------------------------
  // deleteLabel
  // -------------------------------------------------------------------------

  describe('deleteLabel', () => {
    it('throws BadRequestException for invalid labelId format', async () => {
      await expect(service.deleteLabel(GROUP_ID, 'not-an-id')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws LABEL_NOT_FOUND when label not in group', async () => {
      labelModel.findOne.mockReturnValue(selectLeanExec(null));

      await expect(service.deleteLabel(GROUP_ID, LABEL_ID)).rejects.toThrow(
        GROUP_ERRORS.LABEL_NOT_FOUND,
      );
    });

    it('calls taskLabelModel.deleteMany + labelModel.deleteOne on success', async () => {
      labelModel.findOne.mockReturnValue(
        selectLeanExec({ _id: new Types.ObjectId(LABEL_ID) }),
      );
      const mockSession = buildMockSession((fn) => fn());
      groupModel.db.startSession.mockResolvedValue(mockSession);
      taskLabelModel.deleteMany.mockResolvedValue({});
      labelModel.deleteOne.mockResolvedValue({ deletedCount: 1 });

      await service.deleteLabel(GROUP_ID, LABEL_ID);

      expect(taskLabelModel.deleteMany).toHaveBeenCalledTimes(1);
      expect(labelModel.deleteOne).toHaveBeenCalledTimes(1);
    });
  });

  // -------------------------------------------------------------------------
  // createLabel
  // -------------------------------------------------------------------------

  describe('createLabel', () => {
    it('throws BadRequestException when label name conflicts (case-insensitive)', async () => {
      labelModel.exists.mockReturnValue(existsExec(true));

      await expect(
        service.createLabel(GROUP_ID, { name: 'bug' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // -------------------------------------------------------------------------
  // getDashboard
  // -------------------------------------------------------------------------

  describe('getDashboard', () => {
    it('calls 3 aggregate pipelines in parallel', async () => {
      groupMemberModel.aggregate.mockResolvedValue([]);
      taskModel.aggregate.mockResolvedValue([]);
      statusModel.aggregate.mockResolvedValue([]);

      await service.getDashboard(GROUP_ID);

      // Pipeline 1: statusModel (status breakdown with zero-count preservation)
      expect(statusModel.aggregate).toHaveBeenCalledTimes(1);
      // Pipeline 2: taskModel (overdue count)
      expect(taskModel.aggregate).toHaveBeenCalledTimes(1);
      // Pipeline 3: groupMemberModel (tasks by assignee)
      expect(groupMemberModel.aggregate).toHaveBeenCalledTimes(1);
    });

    it('returns completionRate 0 when no tasks exist', async () => {
      statusModel.aggregate.mockResolvedValue([]);
      taskModel.aggregate.mockResolvedValue([]);
      groupMemberModel.aggregate.mockResolvedValue([]);

      const result = await service.getDashboard(GROUP_ID);

      expect(result.completionRate).toBe(0);
      expect(result.totalTasks).toBe(0);
    });
  });
});
