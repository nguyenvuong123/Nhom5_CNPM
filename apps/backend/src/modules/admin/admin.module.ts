import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { User, UserSchema } from '../auth/schemas/user.schema';
import { GroupModule } from '../group/group.module';
import {
  GroupInvite,
  GroupInviteSchema,
} from '../group/schemas/group-invite.schema';
import {
  GroupMember,
  GroupMemberSchema,
} from '../group/schemas/group-member.schema';
import { Group, GroupSchema } from '../group/schemas/group.schema';
import { Status, StatusSchema } from '../group/schemas/status.schema';
import { Task, TaskSchema } from '../task/schemas/task.schema';
import { TaskModule } from '../task/task.module';
import { AdminController } from './admin.controller';
import { SystemAdminGuard } from './admin.guard';
import { AdminService } from './admin.service';

/**
 * AdminModule — trang quản trị hệ thống (/api/admin/*), chỉ cho user role=admin.
 *
 * GroupModule / TaskModule cung cấp GroupService.deleteGroup và TaskService.deleteTask
 * để xoá cascade giống hệt luồng thường.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Group.name, schema: GroupSchema },
      { name: GroupMember.name, schema: GroupMemberSchema },
      { name: GroupInvite.name, schema: GroupInviteSchema },
      { name: Task.name, schema: TaskSchema },
      { name: Status.name, schema: StatusSchema },
    ]),
    AuthModule,
    GroupModule,
    TaskModule,
  ],
  controllers: [AdminController],
  providers: [AdminService, SystemAdminGuard],
})
export class AdminModule {}
