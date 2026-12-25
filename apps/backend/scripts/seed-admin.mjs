#!/usr/bin/env node
/**
 * Tạo hoặc cập nhật tài khoản admin hệ thống.
 *
 *   pnpm --filter backend seed:admin
 *
 * Đọc từ apps/backend/.env (hoặc biến môi trường):
 *   MONGODB_URI     bắt buộc
 *   ADMIN_EMAIL     bắt buộc
 *   ADMIN_PASSWORD  bắt buộc, tối thiểu 8 ký tự
 *   ADMIN_NAME      tuỳ chọn, mặc định "Quản trị viên"
 *
 * Nếu email đã tồn tại: nâng lên admin, mở khoá, xác nhận email và đặt lại mật khẩu.
 * Script không in mật khẩu ra màn hình.
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '../.env');
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const uri = process.env.MONGODB_URI;
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';
const name = process.env.ADMIN_NAME?.trim() || 'Quản trị viên';

if (!uri || !email || password.length < 8) {
  console.error(
    'Thiếu cấu hình: cần MONGODB_URI, ADMIN_EMAIL và ADMIN_PASSWORD (>= 8 ký tự) trong apps/backend/.env',
  );
  process.exit(1);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
try {
  const users = mongoose.connection.collection('users');
  const now = new Date();
  const passwordHash = await bcrypt.hash(password, 12);

  const result = await users.updateOne(
    { email },
    {
      $set: {
        passwordHash,
        role: 'admin',
        isLocked: false,
        lockedAt: null,
        isEmailVerified: true,
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
        passwordResetToken: null,
        passwordResetExpiresAt: null,
        updatedAt: now,
      },
      $setOnInsert: {
        name,
        email,
        avatar: null,
        lastEmailVerificationToken: null,
        lastEmailVerifiedAt: now,
        createdAt: now,
        __v: 0,
      },
    },
    { upsert: true },
  );

  console.log(
    result.upsertedCount
      ? `Đã tạo tài khoản admin: ${email}`
      : `Đã cập nhật tài khoản ${email} thành admin`,
  );
} finally {
  await mongoose.disconnect();
}
