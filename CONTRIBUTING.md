# Quy trình đóng góp

## Mô hình nhánh

- `main`: code đã phát hành, chỉ nhận merge từ `develop` (hoặc `hotfix/*`) qua Pull Request.
- `develop`: nhánh tích hợp, mọi tính năng merge vào đây qua Pull Request.
- `feature/TMP-<số>-<mo-ta>`: tính năng mới, tách từ `develop`.
- `fix/TMP-<số>-<mo-ta>`: sửa lỗi, tách từ `develop`.
- `chore/TMP-<số>-<mo-ta>`: cấu hình, CI, tài liệu.
- `hotfix/TMP-<số>-<mo-ta>`: sửa lỗi khẩn trên `main`.

Không commit trực tiếp vào `main` hoặc `develop`. Nhánh được xóa sau khi merge.

## Commit message

Theo [Conventional Commits](https://www.conventionalcommits.org/), có mã Jira:

```
<type>(<scope>): TMP-<số> <mô tả ngắn>
```

Ví dụ: `fix(group): TMP-32 thu hồi invite khi xóa thành viên`

`type`: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `ci`.

Mỗi người commit bằng chính tài khoản Git/GitHub của mình:

```bash
git config user.name "Tên của bạn"
git config user.email "email-github-cua-ban@example.com"
```

## Pull Request

1. Tạo nhánh từ `develop` mới nhất.
2. Commit nhỏ, mỗi commit một thay đổi có nghĩa.
3. Mở PR vào `develop`, điền đủ template.
4. CI phải pass và cần ít nhất 1 approve từ thành viên khác.
5. Người tạo PR xử lý góp ý, sau đó merge và xóa nhánh.

## Phát hành

Khi `develop` ổn định: mở PR `develop` → `main`, sau khi merge thì tạo tag `vX.Y.Z` và GitHub Release.

## Documentation-only work

Nhánh `docs/N5CNPM-<số>-<mo-ta>` tách từ `develop`. Riêng N5CNPM-24 sử dụng commit `docs(N5CNPM-24): synchronize technical documentation` theo yêu cầu của issue; ngoại lệ này cần được xác nhận khi review PR. Không thay đổi quy ước chung của nhóm khi chưa được phê duyệt. PR vào `develop`, CI phải pass và có ít nhất một approve từ thành viên khác. Không sửa code ứng dụng ngoài phạm vi hoặc commit secret.
