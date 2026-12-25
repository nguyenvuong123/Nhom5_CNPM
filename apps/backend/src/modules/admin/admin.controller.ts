import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { JwtPayload } from '../../common/types/jwt-payload.type';
import {
  AdminListQueryDto,
  AdminResetPasswordDto,
  AdminTaskQueryDto,
  AdminUpdateUserDto,
} from './admin.dto';
import { SystemAdminGuard } from './admin.guard';
import { AdminService } from './admin.service';

@ApiTags('Admin')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Không phải quản trị viên hệ thống' })
@UseGuards(JwtAuthGuard, SystemAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Thống kê tổng quan hệ thống' })
  async getStats() {
    return {
      statusCode: HttpStatus.OK,
      data: await this.adminService.getStats(),
    };
  }

  // ── Người dùng ──

  @Get('users')
  @ApiOperation({ summary: 'Danh sách người dùng' })
  async listUsers(@Query() query: AdminListQueryDto) {
    return {
      statusCode: HttpStatus.OK,
      data: await this.adminService.listUsers(query),
    };
  }

  @Patch('users/:userId')
  @ApiOperation({ summary: 'Cấp/thu quyền admin, khoá/mở khoá tài khoản' })
  async updateUser(
    @Param('userId') userId: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return {
      statusCode: HttpStatus.OK,
      message: 'Cập nhật người dùng thành công',
      data: await this.adminService.updateUser(userId, dto, user.sub),
    };
  }

  @Post('users/:userId/verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác nhận email thủ công' })
  async verifyEmail(
    @Param('userId') userId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return {
      statusCode: HttpStatus.OK,
      message: 'Đã xác nhận email',
      data: await this.adminService.verifyUserEmail(userId, user.sub),
    };
  }

  @Post('users/:userId/reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đặt lại mật khẩu cho người dùng' })
  async resetPassword(
    @Param('userId') userId: string,
    @Body() dto: AdminResetPasswordDto,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.adminService.resetUserPassword(
      userId,
      dto.newPassword,
      user.sub,
    );
    return { statusCode: HttpStatus.OK, message: 'Đã đặt lại mật khẩu' };
  }

  @Delete('users/:userId')
  @ApiOperation({ summary: 'Xoá tài khoản chưa xác nhận email' })
  async deleteUser(
    @Param('userId') userId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.adminService.deleteUnverifiedUser(userId, user.sub);
    return { statusCode: HttpStatus.OK, message: 'Đã xoá tài khoản' };
  }

  // ── Nhóm ──

  @Get('groups')
  @ApiOperation({ summary: 'Danh sách mọi nhóm' })
  async listGroups(@Query() query: AdminListQueryDto) {
    return {
      statusCode: HttpStatus.OK,
      data: await this.adminService.listGroups(query),
    };
  }

  @Delete('groups/:groupId')
  @ApiOperation({
    summary: 'Xoá nhóm (kèm toàn bộ ticket, thành viên, lời mời)',
  })
  async deleteGroup(
    @Param('groupId') groupId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.adminService.deleteGroup(groupId, user.sub);
    return { statusCode: HttpStatus.OK, message: 'Đã xoá nhóm' };
  }

  // ── Ticket ──

  @Get('tasks')
  @ApiOperation({ summary: 'Danh sách ticket ở mọi nhóm' })
  async listTasks(@Query() query: AdminTaskQueryDto) {
    return {
      statusCode: HttpStatus.OK,
      data: await this.adminService.listTasks(query),
    };
  }

  @Delete('groups/:groupId/tasks/:taskId')
  @ApiOperation({ summary: 'Xoá ticket' })
  async deleteTask(
    @Param('groupId') groupId: string,
    @Param('taskId') taskId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.adminService.deleteTask(groupId, taskId, user.sub);
    return { statusCode: HttpStatus.OK, message: 'Đã xoá ticket' };
  }
}
