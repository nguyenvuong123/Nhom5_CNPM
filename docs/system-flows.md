# 🔄 System Flows — Tasks Management Platform

> **Version:** 1.0 (MVP)  
> Tài liệu mô tả chi tiết luồng xử lý logic của toàn bộ hệ thống, bao gồm tương tác giữa Frontend, Backend API, Database và các dịch vụ bên ngoài (Email, Firebase).

---

## 📑 Mục lục

1. [Flow 1 — Đăng ký tài khoản & Xác nhận email](#flow-1--đăng-ký-tài-khoản--xác-nhận-email)
2. [Flow 2 — Đăng nhập Email/Password](#flow-2--đăng-nhập-emailpassword)
3. [Flow 3 — Đăng nhập Google (Firebase)](#flow-3--đăng-nhập-google-firebase)
4. [Flow 4 — Tạo/Cập nhật Group (Aggregate save + transaction)](#flow-4--tạocập-nhật-group-aggregate-save--transaction)
5. [Flow 5 — Mời thành viên & Chấp nhận lời mời](#flow-5--mời-thành-viên--chấp-nhận-lời-mời)
6. [Flow 6 — Xóa thành viên khỏi Group](#flow-6--xóa-thành-viên-khỏi-group)
7. [Flow 6A — Xóa Group](#flow-6a--xóa-group)
8. [Flow 7 — Tạo Task mới](#flow-7--tạo-task-mới)
9. [Flow 8 — Cập nhật Task (Drag & Drop Kanban)](#flow-8--cập-nhật-task-drag--drop-kanban)
10. [Flow 8A — Quản lý Comments của Task](#flow-8a--quản-lý-comments-của-task)
11. [Flow 8B — Quản lý Attachments của Task](#flow-8b--quản-lý-attachments-của-task)
12. [Flow 9 — Xóa Task](#flow-9--xóa-task)
13. [Flow 10 — Quản lý Statuses (CRUD)](#flow-10--quản-lý-statuses-crud)
14. [Flow 11 — Quản lý Labels (CRUD)](#flow-11--quản-lý-labels-crud)
15. [Flow 11c — Standalone Task Board](#flow-11c--standalone-task-board)
16. [Flow 11d — My Tasks](#flow-11d--my-tasks)
17. [Flow 11e — Dashboard cá nhân](#flow-11e--dashboard-cá-nhân)
18. [Flow 12 — Dashboard & Thống kê](#flow-12--dashboard--thống-kê)
19. [Flow 13 — Cron Job: Nhắc nhở trước deadline](#flow-13--cron-job-nhắc-nhở-trước-deadline)
20. [Flow 14 — Cron Job: Thông báo trễ hạn](#flow-14--cron-job-thông-báo-trễ-hạn)
21. [Flow 15 — JWT Authentication Guard](#flow-15--jwt-authentication-guard)
22. [Flow 16 — Cập nhật profile](#flow-16--cập-nhật-profile)
23. [Flow 17 — Đổi mật khẩu](#flow-17--đổi-mật-khẩu)
24. [Flow 18 — Quên và đặt lại mật khẩu](#flow-18--quên-và-đặt-lại-mật-khẩu)

---

## Flow 1 — Đăng ký tài khoản & Xác nhận email

### Mô tả
Người dùng đăng ký tài khoản mới, hệ thống gửi email xác nhận. Tài khoản chỉ được phép đăng nhập sau khi xác nhận email thành công.

### Sequence Diagram

```
User          Frontend              Backend API              Database            Email Service
 │               │                       │                      │                     │
 │──(1) Nhập thông tin──►│               │                      │                     │
 │               │──(2) POST /auth/register──►│                 │                     │
 │               │                       │──(3) Validate────────►│                    │
 │               │                       │   • Email format?     │                    │
 │               │                       │   • Email đã tồn tại? │                    │
 │               │                       │   • Password 6–12 + hoa/thường/số/đặc biệt, không whitespace?    │                    │
 │               │                       │◄──(3a) Kết quả validate│                   │
 │               │                       │                       │                    │
 │               │                       │  [Nếu hợp lệ]        │                    │
 │               │                       │──(4) Hash password────►│                   │
 │               │                       │──(5) Generate emailVerificationToken (UUID)           │
 │               │                       │──(6) Insert user──────►│                   │
 │               │                       │   isEmailVerified=false  │                   │
 │               │                       │   emailVerificationExpiresAt=now+24h               │
 │               │                       │◄──(6a) Created────────│                    │
 │               │                       │                       │                    │
 │               │                       │──(7) Gửi email verify────────────────────►│
 │               │                       │   Link: /verify-email?token=xxx           │
 │               │◄──(8) 201 "Kiểm tra email"──│                │                    │
 │◄──(9) Hiện thông báo──│               │                      │                    │
 │                                                                                    │
 │═══════════ Người dùng mở email ═══════════                                        │
 │                                                                                    │
 │──(10) Click link verify──►│            │                      │                    │
 │               │──(11) Redirect /verify-email?token=xxx        │                    │
 │               │──(12) GET /auth/verify-email?token=xxx──►│    │                    │
 │               │                       │──(13) Find user by emailVerificationToken──►│         │
 │               │                       │◄──(13a) User found────│                    │
 │               │                       │──(14) Check token expiry                   │
 │               │                       │   emailVerificationExpiresAt > now ?               │
 │               │                       │                                            │
 │               │                       │  [Token hợp lệ]                            │
 │               │                       │──(15) Update user─────►│                   │
 │               │                       │   isEmailVerified = true │                   │
 │               │                       │   emailVerificationToken = null   │                   │
 │               │                       │   emailVerificationExpiresAt = null                │
 │               │◄──(16) 200 "Xác nhận thành công"──│           │                    │
 │◄──(17) Redirect /login──│             │                       │                    │
```

### Luồng lỗi (Error Flows)

| Bước | Điều kiện lỗi | Xử lý |
|------|---------------|--------|
| 3 | Email đã tồn tại | Trả 400 "Email đã tồn tại" |
| 3 | Email sai format | Trả 400 "Email không đúng định dạng" |
| 3 | Password không thỏa PASSWORD_RULE | Trả 400 "Password không hợp lệ" |
| 13 | Token không tồn tại | Trả 400 "Token không hợp lệ" |
| 14 | Token hết hạn (>24h) | Trả 400 "Token đã hết hạn, vui lòng đăng ký lại" |

---

**Bổ sung xác thực:** AuthService lưu lastEmailVerificationToken và lastEmailVerifiedAt khi verify thành công; request lặp cùng token trong 10 phút trả success idempotent. Nếu gửi email đăng ký lỗi, service cố gắng rollback user và trả 503.

---

## Flow 2 — Đăng nhập Email/Password

### Mô tả
Người dùng đã xác nhận email đăng nhập bằng email và password. Hệ thống trả JWT token để sử dụng cho các request tiếp theo.

### Sequence Diagram

```
User          Frontend              Backend API              Database
 │               │                       │                      │
 │──(1) Nhập email/password──►│          │                      │
 │               │──(2) POST /auth/login──►│                    │
 │               │                       │──(3) Find user by email──►│
 │               │                       │◄──(3a) User record───│
 │               │                       │                      │
 │               │                       │──(4) Kiểm tra isEmailVerified
 │               │                       │   [false] → 403 "Vui lòng xác nhận email"
 │               │                       │                      │
 │               │                       │──(5) bcrypt.compare(password, hash)
 │               │                       │   [Sai] → 401 "Email và password sai"
 │               │                       │                      │
 │               │                       │──(6) Generate JWT
 │               │                       │   Payload: { sub: userId, email }
 │               │                       │   Expiry: JWT_EXPIRES_IN (mẫu 3600s; fallback 7d)
 │               │                       │                      │
 │               │◄──(7) 200 { accessToken, user }──│           │
 │               │──(8) Lưu token vào localStorage  │           │
 │◄──(9) Redirect /dashboard──│          │                      │
```

### Luồng lỗi

| Bước | Điều kiện lỗi | Xử lý |
|------|---------------|--------|
| 3a | Email không tồn tại | Trả 401 (message chung, tránh leak thông tin) |
| 4 | isEmailVerified = false | Trả 403 "Vui lòng xác nhận email trước khi đăng nhập" |
| 5 | Password sai | Trả 401 "Email và password sai, vui lòng thử lại" |

---

## Flow 3 — Đăng nhập Google (Firebase)

**Trạng thái: chưa triển khai.** Đây là chức năng dự kiến; route `POST /auth/google` bị comment, service còn TODO. Không có luồng runtime để nghiệm thu. Không xem biến FIREBASE_* là minh chứng chức năng hoạt động.

---

## Flow 4 — Tạo/Cập nhật Group (Aggregate save + transaction)

### Mô tả
Frontend modal create/edit group gửi **một request aggregate**. Backend xử lý metadata nhóm, timeline, statuses, labels, remove members và invite records. DB transaction được dùng khi MongoDB hỗ trợ; standalone/non-replica-set fallback chạy không kèm transaction nên không có bảo đảm atomic rollback.

Email lời mời được gửi **sau khi DB operations hoàn tất** (sau commit nếu transaction được hỗ trợ). Nếu SMTP lỗi, service xóa invite record tương ứng và trả các email lỗi trong `inviteSummary.failedEmails`.

### Sequence Diagram

```text
User          Frontend                 Backend API                 Database                 Email
 │               │                          │                         │                      │
 │──(1) Nhập form group editor────────────►│                         │                      │
 │               │──(2) Validate client-side                            │                      │
 │               │   • name/description                                 │                      │
 │               │   • startDate/endDate                                │                      │
 │               │   • duplicate status/label                           │                      │
 │               │   • email invite format                              │                      │
 │               │──(3) POST /groups hoặc PATCH /groups/:groupId───────►│                      │
 │               │   { name, description, startDate?, endDate?,        │                      │
 │               │     statuses[], labels[], inviteEmails[],           │                      │
 │               │     removeMemberUserIds[] }                         │                      │
 │               │                          │──(4) JwtAuthGuard                          │
 │               │                          │   POST /groups: JWT auth only              │
 │               │                          │   PATCH /groups/:groupId: GroupAdminGuard  │
 │               │                          │   (Owner/Admin)                            │
 │               │                          │──(5) Validate business rules              │
 │               │                          │   • tên nhóm unique (case-insensitive)    │
 │               │                          │   • timeline hợp lệ                       │
 │               │                          │   • statuses/labels không trùng           │
 │               │                          │   • không được remove owner               │
 │               │                          │   • invite emails hợp lệ                  │
 │               │                          │                                           │
 │               │                          │════ DB transaction nếu được hỗ trợ ══════│
 │               │                          │──(6) Upsert group metadata───────────────►│
 │               │                          │──(7) Upsert/delete statuses──────────────►│
 │               │                          │──(8) Upsert/delete labels────────────────►│
 │               │                          │──(9) Remove members + unassign tasks────►│
 │               │                          │──(10) Create pending invite records──────►│
 │               │                          │════ Commit / hoàn tất DB operations ═════│
 │               │                          │                                           │
 │               │                          │──(11) Send invite emails after DB work────────────────►│
 │               │                          │   • SMTP fail => delete invite record lỗi             │
 │               │◄──(12) 200/201 { group, inviteSummary }────────────│                      │
 │◄──(13) Redirect /groups/:groupId hoặc refresh detail───────────────│                      │
```

### Luồng lỗi chính

| Bước | Điều kiện lỗi | Xử lý |
|------|---------------|--------|
| 5 | Tên nhóm trùng | Trả 400; atomic rollback chỉ được bảo đảm khi transaction được hỗ trợ |
| 5 | `startDate` ở quá khứ / `endDate` không hợp lệ | Trả 400; atomic rollback chỉ được bảo đảm khi transaction được hỗ trợ |
| 5 | Email invite sai chuẩn | Trả 400; atomic rollback chỉ được bảo đảm khi transaction được hỗ trợ |
| 7 | Xóa status còn tasks sử dụng | Trả 400; DB changes rollback nếu transaction được hỗ trợ |
| 9 | `removeMemberUserIds` chứa owner | Trả 400; atomic rollback chỉ được bảo đảm khi transaction được hỗ trợ |
| 11 | Gửi email thất bại | DB không rollback; service xóa invite record lỗi và trả `inviteSummary.failedEmails` |

### Lưu ý kỹ thuật
- Frontend modal create/edit group **không orchestration** các request `statuses`, `labels`, `invites`, `members` riêng lẻ.
- MongoDB local/dev nên chạy **single-node replica set** để transaction hoạt động đúng. Khi server không hỗ trợ transaction, service fallback chạy tuần tự không kèm transaction; atomic rollback không được bảo đảm.

---

## Flow 5 — Mời thành viên & Chấp nhận lời mời

### Mô tả
Owner hoặc admin gửi lời mời qua email, có thể chọn role `admin/member`. Người được mời nhận email, click link, đăng nhập hoặc đăng ký đúng email được mời, rồi chấp nhận lời mời. Luồng accept là idempotent: nếu user đã là thành viên thì API vẫn trả thành công để frontend redirect về chi tiết nhóm.

### Sequence Diagram

```
Owner        Frontend          Backend API          Database        Email        Invitee
 │              │                   │                  │              │             │
 │══════ PHASE 1: GỬI LỜI MỜI ══════                                             │
 │              │                   │                  │              │             │
 │──(1) Nhập email mời──►│          │                  │              │             │
 │              │──(2) POST /groups/:id/invites──►│     │              │             │
 │              │                   │──(3) AuthGuard + Check owner/admin│            │
 │              │                   │──(4) Check email đã là member?──►│            │
 │              │                   │◄──(4a) Không────────│            │            │
 │              │                   │──(5) Nếu đang pending: expire cũ + tạo invite mới │
 │              │                   │                     │            │            │
 │              │                   │──(6) Insert group_invites───────►│            │
 │              │                   │   { groupId, email, role,        │            │
 │              │                   │     inviteToken: UUID,           │            │
 │              │                   │     status: "pending",           │            │
 │              │                   │     expiresAt: now+48h }         │            │
 │              │                   │                     │            │            │
 │              │                   │──(7) Send invite email──────────────►│        │
 │              │                   │   Link: /invite/accept?token=xxx │  │         │
 │              │                   │   Subject: "Bạn được mời vào nhóm {name}"    │
 │              │◄──(8) 201 "Lời mời đã gửi"──│         │            │   │         │
 │◄──(9) Thông báo──│              │            │         │          │   │         │
 │              │                   │            │         │          │   │         │
 │══════ PHASE 2: CHẤP NHẬN LỜI MỜI ══════                         │   │         │
 │              │                   │            │         │          │   │         │
 │              │                   │            │         │     ◄──(10) Mở email──│
 │              │                   │            │         │          │             │
 │              │              ◄──(11) Click link /invite/accept?token=xxx─────────│
 │              │                   │            │         │          │             │
 │              │   [Chưa đăng nhập / chưa có tài khoản] │         │    │         │
 │              │──(12) Redirect /login hoặc /register với redirect invite         │
 │              │              ◄──(13) Đăng nhập hoặc đăng ký + verify xong────────│
 │              │                   │            │         │          │             │
 │              │──(14) POST /groups/invites/accept { token }──►│    │             │
 │              │                   │──(15) Find invite by token──────►│            │
 │              │                   │◄──(15a) Invite record────────────│            │
 │              │                   │                     │            │            │
 │              │                   │──(16) Validate:                  │            │
 │              │                   │   • email user khớp invite?      │            │
 │              │                   │   • status == "pending"?         │            │
 │              │                   │   • expiresAt > now?             │            │
 │              │                   │   • nếu đã là member => success  │            │
 │              │                   │                     │            │            │
 │              │                   │══════ Transaction ══════         │            │
 │              │                   │──(17) Insert group_members──────►│            │
 │              │                   │   { groupId, userId, role:invite.role }       │
 │              │                   │──(18) Update tất cả pending invites──────────►│
 │              │                   │   cùng groupId + email = "accepted"           │
 │              │                   │══════ Commit ══════               │            │
 │              │                   │                     │             │            │
 │              │◄──(19) 200 { groupId, groupName }──│   │             │            │
 │              │──(20) Redirect /groups/:groupId───────────────────────────────────►│
```

### Luồng lỗi

| Bước | Điều kiện lỗi | Xử lý |
|------|---------------|--------|
| 3 | Không phải owner/admin | 403 "Bạn không có quyền mời thành viên vào nhóm này" |
| 4a | Đã là member | 400 "Người dùng đã là thành viên của nhóm" |
| 15a | Token không tồn tại | 400 "Token không hợp lệ" |
| 16 | Đăng nhập sai email được mời | 400 "Lời mời này thuộc về một tài khoản email khác..." |
| 16 | Token hết hạn | 400 "Lời mời đã hết hạn" |

### Ghi chú triển khai
- Frontend phải giữ `redirect` của invite qua login, register và verify-email để khi xác thực xong user quay lại `/invite/accept?token=...`.
- Nếu người dùng click lại cùng invite sau khi đã vào nhóm, frontend vẫn redirect thẳng đến `/groups/:groupId/overview` vì API accept trả success idempotent.
- Group detail frontend dùng nested routes: `/groups/:groupId/overview`, `/tasks`, `/members`.
- Nếu email được mời chưa có tài khoản, người dùng hoàn tất đăng ký và xác nhận email bằng đúng địa chỉ đó rồi mới accept thành công.

---

## Flow 6 — Xóa thành viên khỏi Group

### Mô tả
Owner hoặc admin xóa một thành viên khỏi group. Tasks được giao cho thành viên đó sẽ được unassign.

### Sequence Diagram

```
Owner        Frontend          Backend API          Database
 │              │                   │                  │
 │──(1) Click xóa member──►│        │                  │
 │              │──(2) Hiện confirm dialog              │
 │──(3) Xác nhận──►│               │                   │
 │              │──(4) DELETE /groups/:id/members/:userId──►│
 │              │                   │──(5) AuthGuard + Check owner/admin
 │              │                   │──(6) Check: userId != ownerId?
 │              │                   │   [Bằng nhau] → 400 "Owner không thể tự xóa"
 │              │                   │                  │
 │              │                   │══════ Transaction ══════
 │              │                   │──(7) Delete group_members record──►│
 │              │                   │──(8) Unassign tasks──►│
 │              │                   │   UPDATE tasks SET assigneeId=null
 │              │                   │   WHERE groupId=x AND assigneeId=userId
 │              │                   │══════ Commit ══════
 │              │                   │                  │
 │              │◄──(9) 200 "Đã xóa thành viên"──│    │
 │◄──(10) Cập nhật UI──│           │                   │
```

### Lưu ý
- Khi xóa member, tất cả tasks được assign cho member đó sẽ **unassign** (`assigneeId = null`), không xóa task.
- Owner không thể tự xóa chính mình.
- Admin không thể xóa owner.

---

## Flow 6A — Xóa Group

### Mô tả
Chỉ `group.ownerId` mới được xóa group (`GroupOwnerGuard`). Backend thực hiện cascade delete dữ liệu DB, sau đó yêu cầu Storage Service xóa thư mục chứa file của group.

### Sequence Diagram

```text
Owner        Frontend          Backend API                 Database / Storage
 │              │                   │                              │
 │──(1) Click "Delete Group"──►│    │                              │
 │              │──(2) Hiện confirm dialog                         │
 │──(3) Xác nhận──►│               │                              │
 │              │──(4) DELETE /groups/:groupId────────────────────►│
 │              │                   │──(5) JwtAuthGuard + GroupOwnerGuard
 │              │                   │──(6) Load group; 404 nếu không tồn tại
 │              │                   │──(7) Xác nhận group.ownerId = user.sub
 │              │                   │   [Không phải owner] → 403
 │              │                   │
 │              │                   │════ DB transaction nếu được hỗ trợ ════
 │              │                   │──(8) Delete task_labels của labels group►│
 │              │                   │──(9) Delete tasks───────────────────────►│
 │              │                   │──(10) Delete task_comments─────────────►│
 │              │                   │──(11) Delete task_attachments──────────►│
 │              │                   │──(12) Delete statuses + labels─────────►│
 │              │                   │──(13) Delete group_members + invites───►│
 │              │                   │──(14) Delete groups────────────────────►│
 │              │                   │════ Commit / hoàn tất DB operations ═══│
 │              │                   │
 │              │                   │──(15) Storage Service deleteGroupDirectory
 │              │                   │     (ngoài DB transaction)──────────────►│
 │              │◄──(16) 200 "Đã xóa nhóm"──│                            │
 │◄──(17) Clear group caches + redirect /groups──│                        │
```

### Lưu ý
- Chỉ owner được xóa group; admin không có quyền thay thế owner ở endpoint này.
- MongoDB replica set/mongos cho phép cascade DB chạy trong transaction. Nếu transaction không được hỗ trợ, service fallback non-transaction mode và không bảo đảm atomic rollback.
- Xóa thư mục vật lý là bước sau DB operations, không nằm trong transaction MongoDB. Nếu storage cleanup thất bại, DB records có thể đã bị xóa trong khi API trả lỗi.
- Frontend cần clear cache list/detail/dashboard liên quan đến group sau khi nhận success.

---

## Flow 7 — Tạo Task mới

### Mô tả
Member tạo task mới trong group. Nếu không chọn status, hệ thống tự gán status mặc định (Todo). Attachments không đi chung JSON create task; frontend tạo task trước rồi upload file sau khi đã có `taskId`.

### Sequence Diagram

```
User          Frontend              Backend API              Database
 │               │                       │                      │
 │──(1) Điền thông tin task──►│           │                      │
 │   title, description(HTML),│           │                      │
 │   assigneeId, deadline,    │           │                      │
 │   labelIds, statusId       │           │                      │
 │               │──(2) POST /groups/:id/tasks──►│               │
 │               │                       │──(3) AuthGuard + Check member
 │               │                       │                      │
 │               │                       │──(4) Validate:                   
 │               │                       │   ┌─────────────────────────────┐
 │               │                       │   │ title: trim, required, <=200│
 │               │                       │   │ description: sanitize HTML  │
 │               │                       │   │ plain-text <= 5000 chars    │
 │               │                       │   │ statusId: thuộc groupId?    │
 │               │                       │   │ assigneeId: là member?      │
 │               │                       │   │ deadline: future datetime?  │
 │               │                       │   │ labelIds: thuộc groupId?    │
 │               │                       │   │ labelIds: dedupe, <=20      │
 │               │                       │   └─────────────────────────────┘
 │               │                       │                      │
 │               │                       │  [statusId == null]                 
 │               │                       │──(5) Get default status──►│       
 │               │                       │   WHERE groupId=x, isDefault=true
 │               │                       │◄──(5a) statusId──────│           
 │               │                       │                      │
 │               │                       │══════ Transaction ══════
 │               │                       │──(6) Insert tasks────►│
 │               │                       │   { title, groupId, statusId,
 │               │                       │     creatorId, assigneeId, deadline }
 │               │                       │◄──(6a) taskId────────│
 │               │                       │                      │
 │               │                       │──(7) Bulk insert task_labels──►│
 │               │                       │   [{ taskId, labelId }]       │
 │               │                       │══════ Commit ══════           │
 │               │                       │                      │
 │               │                       │──(8) Populate: status, assignee, labels
 │               │◄──(9) 201 { task }──│                        │
 │◄──(10) Thêm card vào Kanban──│        │                      │
 │               │                                              │
 │ [Có attachments?]                                            │
 │               │──(11) POST /groups/:id/tasks/:taskId/attachments──►│
 │               │                       │──(12) Validate file count/type/size
 │               │                       │──(13) Save metadata + file       │
 │               │◄──(14) 201 { attachments }──│                           │
```

### Lưu ý
- Nếu upload attachment lỗi sau khi task đã được tạo, task **không rollback**. Frontend phải báo warning và cho retry trong task detail.
- `deadline` được nhập và lưu theo `datetime`, dùng cho cron reminder/overdue.

---

## Flow 8 — Cập nhật Task (Drag & Drop Kanban)

### Mô tả
User kéo thả task giữa các cột trên Kanban board, hoặc mở task để sửa thông tin chi tiết.

### Sequence Diagram — Drag & Drop

```
User          Frontend              Backend API              Database
 │               │                       │                      │
 │──(1) Kéo task card──►│                │                      │
 │   từ cột "Todo"       │               │                      │
 │   sang cột "Doing"    │               │                      │
 │               │                       │                      │
 │──(2) Thả task card──►│                │                      │
 │               │──(3) Optimistic UI update                    │
 │               │   (di chuyển card trước)                     │
 │               │                       │                      │
 │               │──(4) PATCH /groups/:id/tasks/:taskId──►│     │
 │               │   { statusId: "doing_status_id" }      │     │
 │               │                       │──(5) Validate: statusId thuộc groupId
 │               │                       │──(6) Update task + reset notification flags
 │               │                       │   statusId = new
 │               │                       │   updatedAt = now
 │               │                       │   [Nếu chuyển sang status có isCompleted=true]
 │               │                       │   → Không cần reset reminder/overdue
 │               │                       │   [Nếu chuyển từ isCompleted=true sang isCompleted=false]
 │               │                       │   → Reset reminderSentAt = null
 │               │                       │   → Reset overdueSentAt = null
 │               │                       │──(6a) Update──────────►│
 │               │◄──(7) 200 { task }──│                         │
 │               │                       │                       │
 │               │  [Nếu API lỗi]                                │
 │               │──(8) Rollback UI (đưa card về cột cũ)         │
 │◄──(9) Thông báo lỗi──│               │                       │
```

### Sequence Diagram — Edit Task Details

```
User          Frontend              Backend API              Database
 │               │                       │                      │
 │──(1) Click task card──►│              │                      │
 │               │──(2) GET /groups/:id/tasks/:taskId──►│       │
 │               │◄──(3) Task detail──│                         │
 │               │──(4) Hiện modal/drawer edit                  │
 │               │                       │                      │
 │──(5) Sửa fields──►│                  │                      │
 │──(6) Click Save──►│                   │                      │
 │               │──(7) PATCH /groups/:id/tasks/:taskId──►│     │
 │               │   { title?, description?, assigneeId?,  │    │
 │               │     deadline?, labelIds?, statusId? }   │    │
 │               │                       │──(8) Validate submitted fields
 │               │                       │   • title trim <= 200
 │               │                       │   • description sanitize HTML
 │               │                       │   • deadline future datetime nếu field được gửi
 │               │                       │   • labelIds dedupe, <=20
 │               │                       │──(9) Update────────────►│
 │               │                       │   [labelIds changed]    │
 │               │                       │──(10) Delete old task_labels──►│
 │               │                       │──(11) Insert new task_labels──►│
 │               │◄──(12) 200 { task }──│                          │
 │◄──(13) Cập nhật card──│               │                         │
```

### Logic đặc biệt: Reset notification flags
- **Re-open task:** Chuyển từ status `isCompleted=true` sang `isCompleted=false` thì reset `reminderSentAt = null` và `overdueSentAt = null`.
- **Đổi deadline hoặc assignee:** Nếu task chưa hoàn thành, thay đổi `deadline` hoặc `assigneeId` cũng reset cả hai notification flags để recipient/deadline mới có thể nhận thông báo.
- **Chuyển sang completed:** Không reset flags khi chuyển sang status `isCompleted=true`; cron bỏ qua task đã hoàn thành.
- Chuyển giữa hai status đều chưa hoàn thành không tự reset flags chỉ vì `statusId` thay đổi.

### Lưu ý UI
- Board drag-and-drop và List inline status change dùng cùng rule confirm khi chuyển từ completed → non-completed.
- Frontend optimistic update task trên board/list/detail cache trước, rollback nếu mutation lỗi.
- Board mode dùng `GET /groups/:groupId/tasks`.
- List mode dùng endpoint riêng `GET /groups/:groupId/tasks/list`, không flatten board response ở frontend.

---

## Flow 8A — Quản lý Comments của Task

### Mô tả
Comment là text-only, hiển thị trong task detail modal. Author được sửa/xóa comment của mình; owner/admin của group được xóa comment của bất kỳ member nào.

```
Member/Admin    Frontend             Backend API             Database
 │                 │                      │                     │
 │──(1) Nhập comment──►│                 │                     │
 │                 │──(2) POST /comments──►│                  │
 │                 │                      │──(3) Validate trim, non-empty, <=2000
 │                 │                      │──(4) Insert task_comment──►│
 │                 │◄──(5) 201 { comment }──│                   │
 │◄──(6) Thread refresh──│               │                     │
```

### Lưu ý
- Không hỗ trợ HTML, attachment, mentions hay realtime trong phase này.
- `PATCH /comments/:commentId` chỉ cho author.
- `DELETE /comments/:commentId` cho author hoặc owner/admin.

---

## Flow 8B — Quản lý Attachments của Task

### Mô tả
Attachment là resource riêng của task. Metadata lưu trong MongoDB; file vật lý được quản lý qua `TaskFileStorageService` (local disk hoặc storage driver được cấu hình). Mọi endpoint upload/download/delete đều yêu cầu JWT và membership của group.

### Flow 8B.1 — Upload nhiều file

```text
Member         Frontend             Backend API             Storage + Database
 │                 │                      │                         │
 │──(1) Chọn files──►│                   │                         │
 │                 │──(2) POST /groups/:groupId/tasks/:taskId/attachments
 │                 │    multipart/form-data, field `files`────────►│
 │                 │                      │──(3) JwtAuthGuard + GroupMemberGuard
 │                 │                      │──(4) Validate task thuộc group
 │                 │                      │──(5) Validate số lượng/từng file:
 │                 │                      │    tối đa 10 file/task
 │                 │                      │    tối đa 2.5 MiB/file
 │                 │                      │    extension + MIME whitelist
 │                 │                      │──(6) Save file(s)────────►Storage
 │                 │                      │──(7) Insert task_attachments metadata──►DB
 │                 │◄──(8) 201 { attachments }──│                    │
 │◄──(9) Refresh attachment list──│      │                         │
```

Nếu lưu file hoặc insert metadata thất bại, service cố gắng xóa các file vật lý đã lưu trong request đó rồi trả lỗi; việc dọn file là thao tác bù trừ, không phải transaction phân tán giữa storage và MongoDB.

### Flow 8B.2 — Download attachment

```text
Member         Frontend             Backend API             Storage
 │                 │                      │                     │
 │──(1) Click Download──►│               │                     │
 │                 │──(2) GET /groups/:groupId/tasks/:taskId/attachments/:attachmentId
 │                 │                      │──(3) JwtAuthGuard + GroupMemberGuard
 │                 │                      │──(4) Kiểm tra task + attachment cùng group/task
 │                 │                      │──(5) Storage driver lấy public URL?
 │                 │                      │
 │                 │                      │   [Có URL] ──(6) 302 redirect──►│
 │                 │                      │   [Không] ──(7) Read file buffer►│
 │                 │◄──(8) Redirect hoặc binary response───────────────────│
 │◄──(9) Browser tải file với Content-Disposition──│                     │
```

- Local/private storage: trả binary với `Content-Type`, `Content-Disposition: attachment` và `Content-Length`.
- Storage driver có public URL: API redirect tới URL đó. Người có URL public có thể truy cập ngoài API; không coi URL public là private.
- Người gọi phải là member của group; service kiểm tra attachment thuộc đúng `groupId` và `taskId`.

### Flow 8B.3 — Delete attachment

```text
Member / Uploader       Frontend          Backend API          Database / Storage
 │                         │                  │                         │
 │──(1) Click Delete──►│                      │                         │
 │                         │──(2) DELETE /groups/:groupId/tasks/:taskId/attachments/:attachmentId
 │                         │                  │──(3) JwtAuthGuard + GroupMemberGuard
 │                         │                  │──(4) Load attachment scoped by group/task
 │                         │                  │──(5) Check permission:
 │                         │                  │    uploader OR group owner/admin
 │                         │                  │    [Không đủ quyền] → 403
 │                         │                  │──(6) Delete task_attachments record──►DB
 │                         │                  │──(7) Storage Service deleteFile──────►Storage
 │                         │◄──(8) 200 success─│                         │
 │◄──(9) Remove attachment from UI──│         │                         │
```

**Lưu ý**
- Uploader được xóa file của mình; owner/admin được xóa file của member khác.
- Xóa metadata và xóa file là hai thao tác tuần tự, không có transaction phân tán. Nếu xóa file thất bại sau khi metadata đã bị xóa, file vật lý có thể còn sót.
- Giới hạn file, danh sách extension/MIME được quy định tại API Specification mục 4.10.
- Khi xóa Task hoặc Group, backend cũng xóa metadata attachment và yêu cầu Storage Service dọn thư mục tương ứng.

---

## Flow 9 — Xóa Task

### Mô tả
Chỉ Owner/Admin của group được xóa Task. Task Creator không được cấp quyền xóa chỉ vì là người tạo. Backend xóa các bản ghi liên quan trong Database trước khi yêu cầu Storage Service xóa thư mục file của Task.

### Sequence Diagram

```text
User          Frontend              Backend API              Database / Storage
 │               │                       │                           │
 │──(1) Click xóa task──►│               │                           │
 │               │──(2) Hiện confirm─────│                           │
 │──(3) Xác nhận──►│                     │                           │
 │               │──(4) DELETE /groups/:groupId/tasks/:taskId──►│    │
 │               │                       │──(5) JwtAuthGuard + GroupMemberGuard
 │               │                       │──(6) Validate IDs; load Task scoped by groupId
 │               │                       │──(7) Load group_members; require role owner/admin
 │               │                       │   [Không đủ quyền] → 403
 │               │                       │
 │               │                       │════ Database transaction (when supported) ════
 │               │                       │──(8) Delete task_labels──────────────────────►│
 │               │                       │──(9) Delete task_comments────────────────────►│
 │               │                       │──(10) Delete task_attachments────────────────►│
 │               │                       │──(11) Delete Task────────────────────────────►│
 │               │                       │════ Commit ═══════════════════════════════════│
 │               │                       │
 │               │                       │──(12) Storage Service deletes Task directory►│
 │               │                       │    (outside the Database transaction)
 │               │◄──(13) 200 success────│                           │
 │◄──(14) Remove Task card from UI───────│                           │
```

**Lưu ý triển khai:** Khi MongoDB hỗ trợ transaction, DB delete bao gồm `task_labels`, `task_comments`, `task_attachments` và Task trong cùng transaction. Nếu transaction không được hỗ trợ, service fallback chạy các delete tuần tự không kèm transaction, không bảo đảm atomic rollback. Xóa thư mục vật lý được gọi sau DB operations, ngoài transaction MongoDB; nếu storage cleanup thất bại, DB records có thể đã bị xóa nhưng API trả lỗi.

---

## Flow 10 — Quản lý Statuses (CRUD)

### Mô tả
Owner/Admin quản lý các cột status (workflow) của group. Backend dùng `GroupAdminGuard` cho các thao tác tạo, cập nhật và xóa. Không có endpoint reorder riêng; thay đổi thứ tự được gửi qua field `order` của API cập nhật status.

### Flow 10a — Tạo Status mới

```text
Owner/Admin        Frontend          Backend API          Database
 │              │                   │                  │
 │──(1) Nhập name, color──►│        │                  │
 │              │──(2) POST /groups/:groupId/statuses──►│
 │              │                   │──(3) JwtAuthGuard + GroupAdminGuard
 │              │                   │──(4) Generate slug from name
 │              │                   │──(5) Check unique(groupId + slug)──►│
 │              │                   │   [Trùng] → 400
 │              │                   │──(6) Determine order:
 │              │                   │   dto.order hoặc MAX(order)+1
 │              │                   │──(7) Insert status
 │              │                   │   isDefault=false; isCompleted default false
 │              │◄──(8) 201 { status }──│                  │
 │◄──(9) Thêm cột vào Kanban──│       │                  │
```

### Flow 10b — Cập nhật / sắp xếp Status

```text
Owner/Admin        Frontend          Backend API          Database
 │              │                   │                  │
 │──(1) Sửa name/color/order/isCompleted──►│            │
 │              │──(2) PATCH /groups/:groupId/statuses/:statusId──►│
 │              │                   │──(3) JwtAuthGuard + GroupAdminGuard
 │              │                   │──(4) Find status scoped by groupId
 │              │                   │   [Không tồn tại] → 404
 │              │                   │──(5) Nếu đổi name: generate slug mới
 │              │                   │──(6) Check slug unique trong group
 │              │                   │   [Trùng] → 400
 │              │                   │──(7) Update các field được gửi:
 │              │                   │   name, slug, color, order, isCompleted
 │              │◄──(8) 200 { status }──│                  │
 │◄──(9) Refresh/reorder Kanban columns──│                 │
```

### Flow 10c — Xóa Status

```text
Owner/Admin        Frontend          Backend API          Database
 │              │                   │                  │
 │──(1) Click xóa status──►│        │
 │              │──(2) DELETE /groups/:groupId/statuses/:statusId──►│
 │              │                   │──(3) JwtAuthGuard + GroupAdminGuard
 │              │                   │──(4) Load status scoped by groupId
 │              │                   │   [Không tồn tại] → 404
 │              │                   │──(5) isDefault == true?
 │              │                   │   [Có] → 400 không xóa default status
 │              │                   │──(6) Count tasks đang dùng status
 │              │                   │   [count > 0] → 400
 │              │                   │──(7) Delete status
 │              │◄──(8) 200 success──│                  │
 │◄──(9) Remove column khỏi Kanban──│                   │
```

**Lưu ý**
- Owner/Admin được tạo, cập nhật và xóa status; member thường chỉ được xem.
- Status default không thể xóa; status đang được task sử dụng cũng không thể xóa.
- `order` được cập nhật qua `PATCH /groups/:groupId/statuses/:statusId`; không mô tả một API reorder độc lập.
- Service kiểm tra slug duy nhất trong cùng group khi tạo hoặc đổi tên.

---

## Flow 11 — Quản lý Labels (CRUD)

### Mô tả
Member của group được xem và tạo label. Owner/Admin được cập nhật hoặc xóa label. Các route quản trị dùng `GroupAdminGuard`; tạo label dùng `GroupMemberGuard`.

### Flow 11a — Tạo Label

```text
Member         Frontend          Backend API          Database
 │              │                   │                  │
 │──(1) Nhập name, color──►│        │
 │              │──(2) POST /groups/:groupId/labels──►│
 │              │                   │──(3) JwtAuthGuard + GroupMemberGuard
 │              │                   │──(4) Trim name; check duplicate
 │              │                   │   case-insensitive trong group
 │              │                   │──(5) Insert label
 │              │◄──(6) 201 { label }──│                  │
 │◄──(7) Refresh danh sách labels──│  │                  │
```

### Flow 11b — Cập nhật Label

```text
Owner/Admin        Frontend          Backend API          Database
 │              │                   │                  │
 │──(1) Sửa name/color──►│          │
 │              │──(2) PATCH /groups/:groupId/labels/:labelId──►│
 │              │                   │──(3) JwtAuthGuard + GroupAdminGuard
 │              │                   │──(4) Find label scoped by groupId
 │              │                   │   [Không tồn tại] → 404
 │              │                   │──(5) Trim name; check duplicate
 │              │                   │   case-insensitive nếu đổi tên
 │              │                   │──(6) Update name/color được gửi
 │              │◄──(7) 200 { label }──│                 │
 │◄──(8) Refresh danh sách labels──│ │                  │
```

### Xóa Label

```text
Owner/Admin        Frontend          Backend API          Database
 │              │                   │                  │
 │──(1) Click xóa label──►│         │
 │              │──(2) DELETE /groups/:groupId/labels/:labelId──►│
 │              │                   │──(3) JwtAuthGuard + GroupAdminGuard
 │              │                   │──(4) Find label scoped by groupId
 │              │                   │   [Không tồn tại] → 404
 │              │                   │──(5) DB transaction nếu được hỗ trợ:
 │              │                   │   Delete task_labels WHERE labelId
 │              │                   │   Delete label
 │              │                   │   (fallback non-transaction nếu unsupported)
 │              │◄──(6) 200 success──│                  │
 │◄──(7) Remove label khỏi UI──│    │                  │
```

**Lưu ý**
- Member có thể tạo label; Owner/Admin có thể sửa và xóa label.
- Xóa label cascade xóa toàn bộ records trong `task_labels` trỏ đến label đó.
- Transaction được sử dụng khi MongoDB hỗ trợ; fallback standalone không bảo đảm atomic rollback.

---

## Flow 11c — Standalone Task Board

### Mô tả
Trang `/tasks` là board công việc riêng ngoài group detail. Frontend dùng lại cùng task workspace với tab `/groups/:groupId/tasks`, chỉ thêm group selector để thao tác nhanh trên một group đang được chọn.

### Sequence Diagram

```
User          Frontend                 Backend API
 │               │                          │
 │──(1) Mở /tasks──►│                       │
 │               │──(2) GET /groups────────►│
 │               │◄──(3) groups list────────│
 │               │
 │               │──(4) Resolve selected group:
 │               │   priority:
 │               │   groupId query param
 │               │   → localStorage last selected
 │               │   → newest group by createdAt
 │               │
 │               │──(5) GET /groups/:groupId────────►│
 │               │──(6) GET /groups/:groupId/tasks (board)
 │               │   hoặc GET /groups/:groupId/tasks/list (list) ─────►│
 │               │◄──(7) group detail + task workspace data────────────│
 │◄──(8) Render board/list workspace─────────────────│
 │
 │──(9) Đổi group từ selector──►│
 │               │──(10) Update query param groupId
 │               │   + persist localStorage
 │               │   + reset assignee/status/label/date filters
 │               │──(11) Re-fetch /groups/:groupId + /tasks────────►│
 │               │◄──(12) Render workspace của group mới────────────│
```

### Lưu ý
- `/tasks` không phải board cross-group; mỗi thời điểm chỉ thao tác trên đúng 1 group.
- Toàn bộ create task, detail modal, comment, attachment, drag-and-drop và list mode dùng cùng logic với tab task trong group detail.
- Board và List dùng hai endpoint read riêng:
  - board: `GET /groups/:groupId/tasks`
  - list: `GET /groups/:groupId/tasks/list`
- Quyền hiển thị action vẫn lấy từ `GET /groups/:groupId`.

---

## Flow 11d — My Tasks

### Mô tả
Trang `/my-tasks` liệt kê toàn bộ công việc mà current user đang là `assignee`, group theo group và hiển thị ở dạng list. Trang này không có board, không có create task trong v1.

### Sequence Diagram

```
User          Frontend              Backend API              Database
 │               │                       │                      │
 │──(1) Mở /my-tasks──►│                 │                      │
 │               │──(2) Parse query params q/group/status/...   │
 │               │──(3) GET /tasks/my──────────────────────────►│
 │               │                       │──(4) AuthGuard       │
 │               │                       │──(5) Load memberships của user
 │               │                       │──(6) Load tasks có assigneeId = currentUser
 │               │                       │──(7) Join status/labels/group summaries
 │               │                       │──(8) Group theo group + sort việc gấp
 │               │◄──(9) 200 grouped result────────────────────│
 │◄──(10) Render grouped list───────────│                      │
 │               │                                              │
 │──(11) Gõ search / áp filter──►│                              │
 │               │──(12) Re-fetch /tasks/my với filters────────►│
 │               │◄──(13) 200 grouped result───────────────────│
 │◄──(14) Refresh sections────────│                             │
 │               │                                              │
 │──(15) Click một task row──►│                                │
 │               │──(16) GET /groups/:groupId──────────────────►│
 │               │──(17) GET /groups/:groupId/statuses─────────►│
 │               │──(18) GET /groups/:groupId/labels───────────►│
 │               │──(19) GET /groups/:groupId/tasks/:taskId────►│
 │               │◄──(20) Open Task Detail Modal───────────────│
```

### Lưu ý
- `/my-tasks` chỉ hiển thị task được giao cho current user; task user tạo nhưng không assign cho chính mình sẽ không xuất hiện.
- Kết quả được group theo group để frontend không phải regroup ở client.
- `status` và `label` filters là group-scoped; option UI phải hiển thị dạng `Tên group • Tên status/label`.
- Nếu task đổi assignee sang người khác trong Task Detail Modal, task sẽ biến mất khỏi `/my-tasks` sau khi refetch.

---

## Flow 11e — Dashboard cá nhân

### Mô tả
Trang `/dashboard` hiển thị dashboard cá nhân theo current user. Dữ liệu tập trung vào các task đang được giao cho user, những việc cần chú ý và snapshot theo từng group mà user đang có task được assign.

### Sequence Diagram

```
User          Frontend              Backend API              Database
 │               │                       │                      │
 │──(1) Mở /dashboard──►│                │                      │
 │               │──(2) GET /dashboard/me──────────────────────►│
 │               │                       │──(3) AuthGuard       │
 │               │                       │──(4) Load memberships của user
 │               │                       │──(5) Load tasks có assigneeId = currentUser
 │               │                       │──(6) Join groups + statuses
 │               │                       │──(7) Tính summary / attention / recent / group snapshots
 │               │◄──(8) 200 my dashboard data─────────────────│
 │◄──(9) Render header + KPI + attention + recent + groups────│
 │               │                                              │
 │──(10) Click một task preview──►│                            │
 │               │──(11) GET /groups/:groupId─────────────────►│
 │               │──(12) GET /groups/:groupId/statuses────────►│
 │               │──(13) GET /groups/:groupId/labels──────────►│
 │               │──(14) GET /groups/:groupId/tasks/:taskId───►│
 │               │◄──(15) Open Task Detail Modal──────────────│
 ```

### Lưu ý
- Dashboard cá nhân chỉ tính task có `assigneeId = currentUser._id`.
- `attentionTasks` chỉ gồm task chưa hoàn thành bị `overdue` hoặc `due hôm nay`.
- `recentTasks` sort theo `updatedAt desc`, tối đa `5`.
- `completionRate` trong phần theo nhóm là tỷ lệ hoàn thành trên chính task được giao cho current user trong group đó, không phải tiến độ toàn dự án.
- Task mutations như create/update/delete hoặc đổi assignee phải invalidate dashboard cá nhân để homepage tự refresh.

---

## Flow 12 — Dashboard & Thống kê

### Mô tả
Hiển thị tổng quan vận hành của group detail tab `Overview`, bao gồm hero nhóm, KPI cards, phân bổ theo status, khối lượng theo thành viên, công việc mới nhất và công việc cần chú ý.

### Sequence Diagram

```
User          Frontend              Backend API                    Database
 │               │                       │                            │
 │──(1) Mở Dashboard──►│                 │                            │
 │               │──(2) GET /groups/:id/dashboard──►│                 │
 │               │                       │──(3) AuthGuard + Check member
 │               │                       │                            │
 │               │                       │══════ Dashboard Queries ══════
 │               │                       │                            │
 │               │                       │──(4) Count total tasks──────►│
 │               │                       │◄──totalTasks────────────────│
 │               │                       │                            │
 │               │                       │──(5) Group by statusId──────►│
 │               │                       │   db.tasks.aggregate([      │
 │               │                       │     { $match: { groupId } },│
 │               │                       │     { $group: { _id: "$statusId", count: {$sum:1} }}
 │               │                       │   ])                        │
 │               │                       │◄──statusBreakdown───────────│
 │               │                       │                             │
 │               │                       │──(6) Count overdue───────────►│
 │               │                       │   deadline < now             │
 │               │                       │   AND status.isCompleted = false
 │               │                       │◄──overdueCount──────────────│
 │               │                       │                             │
 │               │                       │──(7) Calc completionRate:    │
 │               │                       │   completed = tasks ở status có isCompleted=true
 │               │                       │   (completed / total) * 100 │
 │               │                       │──(8) Group by assigneeId────►│
 │               │                       │   + count done per assignee  │
 │               │                       │◄──tasksByAssignee────────────│
 │               │                       │                             │
 │               │                       │──(9) Find recent tasks──────►│
 │               │                       │   sort createdAt desc, limit 5
 │               │                       │◄──recentTasks────────────────│
 │               │                       │                             │
 │               │                       │──(10) Find attention tasks──►│
 │               │                       │   overdue trước, sau đó upcoming
 │               │                       │   đến hết hôm nay, limit 5
 │               │                       │◄──attentionTasks─────────────│
 │               │                       │                             │
 │               │                       │══════ End Dashboard Queries ══════
 │               │                       │                             │
 │               │◄──(11) 200 { dashboard data }──│                    │
 │◄──(12) Render overview cards──│             │                       │
 │   • Hero nhóm + CTA quản trị                                         │
 │   • KPI cards: total, completed, overdue, completion rate            │
 │   • Status breakdown + workload by assignee                          │
 │   • Recent tasks + attention tasks                                   │
```

---

## Flow 13 — Cron Job: Nhắc nhở trước deadline

### Mô tả
`TaskNotificationService.handleReminderCron()` dùng NestJS `@Cron('*/15 * * * *')`, chạy mỗi 15 phút. Job nội bộ được bật mặc định và chỉ bỏ qua khi `ENABLE_INTERNAL_CRON=false`. Repository không có cấu hình Vercel Cron hoặc GitHub Actions `schedule`; external scheduler chỉ là lựa chọn triển khai riêng có thể gọi internal runner bằng `CRON_SECRET`.

### Logic thực tế

```text
1. Lấy statusIds có isCompleted=false.
2. Tìm tasks thỏa:
   - deadline > now
   - deadline <= now + 60 phút
   - reminderSentAt = null hoặc < now - 60 phút
   - statusId thuộc nhóm status chưa hoàn thành
3. Recipient = assigneeId ?? creatorId; batch-load email.
4. Gửi email reminder.
5. Chỉ sau khi gửi thành công mới set reminderSentAt = now.
```

### Sequence Diagram

```text
NestJS Scheduler       TaskNotificationService       Database          Email Service
       │                         │                      │                    │
       │──(trigger */15min)──────►│                      │                    │
       │                         │──(1) Check ENABLE_INTERNAL_CRON
       │                         │   [= false] → skip
       │                         │──(2) Query incomplete statusIds──────────►│
       │                         │◄──(2a) statusIds──────────────────────────│
       │                         │──(3) Query tasks in 60-minute window─────►│
       │                         │◄──(3a) eligible tasks─────────────────────│
       │                         │──(4) Resolve assignee ?? creator; load email
       │                         │──(5) Send reminder email────────────────────────►│
       │                         │◄──(5a) success───────────────────────────────────│
       │                         │──(6) Set reminderSentAt=now only after success►│
       │◄──(7) Job completed─────│                      │                    │
```

### Chống gửi lặp và giới hạn

- `reminderSentAt = null` hoặc đã quá cooldown 60 phút: task đủ điều kiện gửi.
- Gửi email thất bại: không set flag; cron sau có thể thử lại.
- Khi task được mở lại từ completed sang non-completed, hoặc deadline/assignee thay đổi khi task chưa hoàn thành, service reset notification flags.
- Code không dùng distributed lock; khi chạy nhiều backend instances đồng thời vẫn có rủi ro gửi trùng trong một khoảng race nhỏ.

### External runner
`GET` hoặc `POST /internal/task-notifications/run` với `Authorization: Bearer <CRON_SECRET>` cũng có thể kích hoạt job reminder. Endpoint này gọi trực tiếp service method; lịch external scheduler không được cấu hình trong repository hiện tại.

---

## Flow 14 — Cron Job: Thông báo trễ hạn

### Mô tả
`TaskNotificationService.handleOverdueCron()` dùng NestJS `@Cron('*/15 * * * *')`, chạy mỗi 15 phút. Job nội bộ được bật mặc định và chỉ bỏ qua khi `ENABLE_INTERNAL_CRON=false`. External scheduler (nếu được cấu hình riêng) có thể gọi internal runner; repository hiện không có cấu hình lịch Vercel Cron hoặc GitHub Actions `schedule`.

### Logic thực tế

```text
1. Lấy statusIds có isCompleted=false.
2. Tìm tasks thỏa:
   - deadline != null và deadline < now
   - overdueSentAt = null
   - statusId thuộc nhóm status chưa hoàn thành
3. Recipient = assigneeId ?? creatorId; batch-load email.
4. Gửi email overdue.
5. Chỉ sau khi gửi thành công mới set overdueSentAt = now.
```

### Sequence Diagram

```text
NestJS Scheduler       TaskNotificationService       Database          Email Service
       │                         │                      │                    │
       │──(trigger */15min)──────►│                      │                    │
       │                         │──(1) Check ENABLE_INTERNAL_CRON
       │                         │   [= false] → skip
       │                         │──(2) Query incomplete statusIds──────────►│
       │                         │◄──(2a) statusIds──────────────────────────│
       │                         │──(3) Query overdue tasks────────────────►│
       │                         │◄──(3a) eligible tasks────────────────────│
       │                         │──(4) Resolve assignee ?? creator; load email
       │                         │──(5) Send overdue email────────────────────────►│
       │                         │◄──(5a) success──────────────────────────────────│
       │                         │──(6) Set overdueSentAt=now only after success►│
       │◄──(7) Job completed─────│                      │                    │
```

### Chống gửi lặp và giới hạn

- `overdueSentAt = null` là điều kiện để task được chọn; sau khi gửi thành công, service set flag.
- Gửi email thất bại: không set flag; cron sau có thể thử lại.
- Khi task được mở lại từ completed sang non-completed, hoặc deadline/assignee thay đổi khi task chưa hoàn thành, service reset notification flags.
- Không có distributed lock; không nên hiểu `overdueSentAt` là bảo đảm exactly-once khi chạy nhiều backend instances đồng thời.

### External runner
`GET` hoặc `POST /internal/task-notifications/run` với `Authorization: Bearer <CRON_SECRET>` gọi lần lượt reminder rồi overdue. Khi dùng external scheduler, nên tắt scheduler nội bộ bằng `ENABLE_INTERNAL_CRON=false` để tránh chạy trùng.

---

## Flow 15 — JWT Authentication Guard

### Mô tả
`JwtAuthGuard` sử dụng Passport strategy `jwt`. `JwtStrategy` lấy Bearer token, xác minh chữ ký và thời hạn bằng `JWT_SECRET`; `validate(payload)` trả lại JWT payload. Strategy hiện không truy vấn User trong Database và không tự kiểm tra membership của group.

### Sequence Diagram

```text
Client              JwtAuthGuard / Passport       JwtStrategy          Controller
 │                         │                          │                    │
 │──(1) Request + Bearer──►│                          │                    │
 │                         │──(2) Extract token───────►│                    │
 │                         │                          │──(3) Verify signature
 │                         │                          │    + expiration
 │                         │                          │──(4) validate(payload)
 │                         │                          │    return payload
 │                         │◄──(5) Authenticated──────│                    │
 │                         │    request.user = payload│                    │
 │                         │──(6) next()──────────────────────────────────►│
 │                         │                          │                    │
```

**Xử lý lỗi:** Thiếu/sai Bearer token, chữ ký không hợp lệ hoặc token hết hạn → 401. JWT Strategy không thực hiện truy vấn `users` để kiểm tra tài khoản đã bị xóa sau khi token được phát hành.

### Authorization được thực hiện riêng

- `GroupMemberGuard`: kiểm tra membership theo `groupId` và `user.sub`; có nhánh phục hồi membership cho owner hoặc invite đã accepted theo implementation.
- `GroupAdminGuard`: cho phép group owner hoặc membership có role `owner`/`admin`; được áp dụng cho các thao tác quản trị tương ứng.
- `GroupOwnerGuard`: chỉ cho phép `group.ownerId` trùng với `user.sub`; chỉ áp dụng ở route thực sự gắn guard này.
- Xóa Task: `TaskService.deleteTask()` tự kiểm tra membership và chỉ cho phép role `owner` hoặc `admin`. Task Creator không có quyền xóa chỉ vì là người tạo.

Không mô tả `TaskPermissionGuard` như một guard đang được triển khai nếu không có class/route tương ứng trong source code.

---

## Flow 16 — Cập nhật profile

### Mô tả
User đã đăng nhập có thể cập nhật tên hiển thị và/hoặc avatar của chính mình. Email và trạng thái xác thực email không được cập nhật bởi endpoint này.

### Sequence Diagram

```text
User          Frontend              AuthController / AuthService       Database
 │               │                              │                         │
 │──(1) Sửa name/avatar──►│                     │                         │
 │               │──(2) PATCH /auth/me─────────►│                         │
 │               │   Bearer JWT                 │                         │
 │               │                              │──(3) JwtAuthGuard       │
 │               │                              │──(4) Validate DTO:
 │               │                              │   name optional, 1–100 chars
 │               │                              │   avatar optional URL hoặc null
 │               │                              │──(5) Nếu không gửi field:
 │               │                              │   getProfile(user.sub)──►│
 │               │                              │──(6) Nếu có field:
 │               │                              │   trim name; set avatar URL/null
 │               │                              │   findByIdAndUpdate────────►│
 │               │                              │◄──(7) Updated profile──────│
 │               │◄──(8) 200 { profile }────────│                         │
 │◄──(9) Refresh thông tin tài khoản──│        │                         │
```

**Business Rules**
- `PATCH /auth/me` yêu cầu JWT.
- Chỉ field được gửi mới được cập nhật; `name` được trim; `avatar: null` dùng để xóa avatar.
- Nếu body không có `name` và `avatar`, service trả profile hiện tại, không ghi DB.
- Response gồm `_id`, `name`, `email`, `avatar`, `emailVerified`; `passwordHash` và token nội bộ không được trả về.
- Lỗi chính: 400 validation; 401 JWT không hợp lệ; 404 user không tồn tại.

---

## Flow 17 — Đổi mật khẩu

### Mô tả
User đã đăng nhập đổi mật khẩu bằng cách xác minh mật khẩu hiện tại. Flow này chỉ áp dụng cho tài khoản có `passwordHash` (email/password).

### Sequence Diagram

```text
User          Frontend              AuthController / AuthService       Database
 │               │                              │                         │
 │──(1) Nhập current/new password──►│           │                         │
 │               │──(2) POST /auth/change-password──►│                    │
 │               │   Bearer JWT                 │                         │
 │               │                              │──(3) JwtAuthGuard       │
 │               │                              │──(4) Load user + passwordHash►│
 │               │                              │◄──(4a) User──────────────│
 │               │                              │──(5) Có passwordHash?
 │               │                              │   [Không] → 400 (không hỗ trợ local password)
 │               │                              │──(6) bcrypt.compare(currentPassword, hash)
 │               │                              │   [Sai] → 401
 │               │                              │──(7) newPassword == currentPassword?
 │               │                              │   [Có] → 400
 │               │                              │──(8) Validate newPassword min 6
 │               │                              │──(9) bcrypt.hash + save passwordHash──►│
 │               │◄──(10) 200 "Đổi mật khẩu thành công"──│                  │
 │◄──(11) Hiển thị thông báo thành công──│      │                         │
```

**Business Rules**
- `POST /auth/change-password` yêu cầu JWT; DTO yêu cầu `currentPassword` và `newPassword` dạng string, `newPassword` tối thiểu 6 ký tự.
- Mật khẩu hiện tại phải khớp bcrypt hash.
- Mật khẩu mới phải khác mật khẩu hiện tại.
- Tài khoản không có `passwordHash` (ví dụ tài khoản Google-only) không dùng được flow này.
- Đổi mật khẩu không thu hồi các JWT đã phát hành; code hiện tại không có token revocation.
- Lỗi chính: 400 validation/mật khẩu mới trùng/tài khoản không có local password; 401 mật khẩu hiện tại sai hoặc JWT không hợp lệ; 404 user không tồn tại.

---

## Flow 18 — Quên và đặt lại mật khẩu

### Mô tả
Hai endpoint public cho phép tài khoản email/password đã xác thực yêu cầu email đặt lại mật khẩu, sau đó đặt mật khẩu mới bằng token một lần có thời hạn.

### Flow 18a — Yêu cầu đặt lại mật khẩu

```text
User          Frontend              AuthController / AuthService       Database / Email
 │               │                              │                         │
 │──(1) Nhập email──►│                          │                         │
 │               │──(2) POST /auth/forgot-password──►│                    │
 │               │   (public, không cần JWT)     │                         │
 │               │                              │──(3) Normalize email lower+trim
 │               │                              │──(4) Find verified user có passwordHash►│
 │               │                              │
 │               │                              │   [Không tồn tại/chưa verify/không có passwordHash]
 │               │◄──(5) 200 generic message────│                         │
 │               │                              │
 │               │                              │   [Tài khoản đủ điều kiện]
 │               │                              │──(6) Generate UUID token, expiry = now+1h
 │               │                              │──(7) Save reset token───────────────►│
 │               │                              │──(8) Send email link:
 │               │                              │   /reset-password?token=...────────►│
 │               │◄──(9) 200 generic message────│                         │
```

Nếu gửi SMTP thất bại, service xóa `passwordResetToken` và `passwordResetExpiresAt` vừa lưu rồi trả 400; frontend cần hiển thị lỗi gửi email.

### Flow 18b — Đặt lại mật khẩu

```text
User          Frontend              AuthController / AuthService       Database
 │               │                              │                         │
 │──(1) Mở link trong email──►│                 │                         │
 │               │──(2) Nhập token + newPassword│                         │
 │               │──(3) POST /auth/reset-password──►│                     │
 │               │   (public, không cần JWT)     │                         │
 │               │                              │──(4) Find user by passwordResetToken►│
 │               │                              │   [Không tìm thấy] → 400 invalid/used
 │               │                              │──(5) Check expiresAt
 │               │                              │   [Hết hạn] clear token → 400
 │               │                              │──(6) bcrypt.hash(newPassword)
 │               │                              │──(7) Save passwordHash; clear reset token/expiry►│
 │               │◄──(8) 200 "Đặt lại mật khẩu thành công, vui lòng đăng nhập lại"──│
 │◄──(9) Redirect /login──│                    │                         │
```

**Business Rules**
- `POST /auth/forgot-password` và `POST /auth/reset-password` là public, không yêu cầu JWT.
- Chỉ user có `isEmailVerified=true` và `passwordHash` mới nhận email reset; tài khoản không tồn tại, chưa verify hoặc Google-only đều nhận cùng response 200 để hạn chế user enumeration.
- Reset token là UUID, có hiệu lực 1 giờ; token và expiry được xóa sau khi reset thành công hoặc khi phát hiện hết hạn.
- `newPassword` tối thiểu 6 ký tự; không áp dụng rule đăng ký 6–12 ký tự/hoa/thường/số/ký tự đặc biệt cho DTO reset hiện tại.
- Token chỉ dùng được một lần trong luồng tuần tự; không khẳng định bảo vệ race condition đồng thời nếu chưa có kiểm thử.
- Đặt lại mật khẩu không có cơ chế thu hồi JWT đã phát hành trong implementation hiện tại.

---

## 📊 Tổng quan tất cả Flows

Bổ sung Flow 16 (profile), Flow 17 (change password), Flow 18 (forgot/reset password). Flow 3 là dự kiến. Internal notification runner hỗ trợ GET/POST `/internal/task-notifications/run` với CRON_SECRET; không hiển thị Swagger.

```
┌─────────────────────────────────────────────────────────────────┐
│                    SYSTEM FLOW MAP                               │
│                                                                  │
│  ┌─── AUTH ──────────────────────────────────────┐               │
│  │  Flow 1: Register → Verify Email              │               │
│  │  Flow 2: Login (Email/Password)               │               │
│  │  Flow 3: Google Login (planned, inactive)     │               │
│  │  Flow 15: JWT Guard (protected APIs)          │               │
│  │  Flow 16: Update Profile                      │               │
│  │  Flow 17: Change Password                     │               │
│  │  Flow 18: Forgot / Reset Password             │               │
│  └───────────────────────────────────────────────┘               │
│                          │                                       │
│                          ▼                                       │
│  ┌─── GROUPS ────────────────────────────────────┐               │
│  │  Flow 4: Create Group (+ auto-seed statuses)  │               │
│  │  Flow 5: Invite Member → Accept → Join        │               │
│  │  Flow 6: Remove Member (+ unassign tasks)     │               │
│  └───────────────────────────────────────────────┘               │
│                          │                                       │
│                          ▼                                       │
│  ┌─── TASKS & DATA ─────────────────────────────┐               │
│  │  Flow 7: Create Task                          │               │
│  │  Flow 8: Update Task / Drag-Drop Kanban       │               │
│  │  Flow 9: Delete Task (cascade)                │               │
│  │  Flow 10: Manage Statuses (CRUD)              │               │
│  │  Flow 11: Manage Labels (CRUD)                │               │
│  └───────────────────────────────────────────────┘               │
│                          │                                       │
│                          ▼                                       │
│  ┌─── MONITORING ────────────────────────────────┐               │
│  │  Flow 12: Dashboard (Aggregation)             │               │
│  │  Flow 13: Cron - Reminder (15min, anti-spam)   │               │
│  │  Flow 14: Cron - Overdue (15min, anti-spam)   │               │
│  └───────────────────────────────────────────────┘               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

> **Ghi chú:** Tài liệu này là phần bổ sung cho [API Specification](./api-specification.md) và [Database Diagram](./database-diagram.drawio.xml). Mọi thay đổi logic cần cập nhật đồng bộ cả 3 tài liệu.
