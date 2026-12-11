# Tasks Module — QA Checklist

Generated during hardening session. All items must pass before merging to production.

---

## 1. Task CRUD — Happy Paths

| #   | Action                                                                   | Expected                          |
| --- | ------------------------------------------------------------------------ | --------------------------------- |
| 1   | `POST /api/groups/:groupId/tasks` as group member, valid body            | 201 + task object returned        |
| 2   | `GET /api/groups/:groupId/tasks` (kanban view)                           | 200 + `{ statuses: [...] }` array |
| 3   | `GET /api/groups/:groupId/tasks/:taskId`                                 | 200 + full task detail            |
| 4   | `PATCH /api/groups/:groupId/tasks/:taskId` (update title only)           | 200 + updated task                |
| 5 | `DELETE /api/groups/:groupId/tasks/:taskId` as group admin (creator or non-creator) | 200 |
| 6   | `DELETE /api/groups/:groupId/tasks/:taskId` as group owner (non-creator) | 200                               |

---

## 2. Task CRUD — Authorization Boundaries

| #   | Action                                                                                 | Expected |
| --- | -------------------------------------------------------------------------------------- | -------- |
| 7   | `POST /api/groups/:groupId/tasks` without JWT                                          | 401      |
| 8   | `POST /api/groups/:groupId/tasks` as non-member of the group                           | 403      |
| 9 | `DELETE /api/groups/:groupId/tasks/:taskId` as regular member (non-creator) | 403 |
| 9a | Delete task as regular member who created the task | 403 |
| 10  | `PATCH /api/groups/:groupId/tasks/:taskId` as non-member                               | 403      |

---

## 3. Task CRUD — Input Validation

| #   | Action                                                           | Expected                          |
| --- | ---------------------------------------------------------------- | --------------------------------- |
| 11 | POST task with valid JWT and invalid groupId | HTTP 400 from GroupMemberGuard; direct service unit call throws NotFoundException (404) |
| 12  | `PATCH` with invalid (non-ObjectId) `taskId` param               | 404 `Task không tồn tại`          |
| 13  | `POST` with `statusId` that belongs to a different group         | 400                               |
| 14  | `POST` with `assigneeId` of a user NOT in the group              | 400                               |
| 15  | `POST` with `deadline` set to a past timestamp                   | 400                               |
| 16  | `POST` without `statusId` when no default status exists in group | 400                               |
| 17  | `POST` with an invalid (non-ObjectId) string in `labelIds` array | 400                               |
| 18 | `GET /api/groups/:groupId/tasks` with valid JWT and invalid groupId | HTTP 400 from GroupMemberGuard; direct service unit call returns empty statuses |

---

## 4. Notification Flag Reset — Critical Business Logic

| #   | Action                                                                               | Expected (verify in DB)                               |
| --- | ------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| 19  | Seed task with `reminderSentAt = <date>`, then PATCH status from Done → incomplete   | `reminderSentAt = null`, `overdueSentAt = null` in DB |
| 20  | Seed task with `reminderSentAt = <date>`, then PATCH `deadline` to a new future date | `reminderSentAt = null`, `overdueSentAt = null` in DB |
| 21  | Seed completed task, PATCH `deadline` only (status stays completed)                  | Flags must NOT be reset (still sent)                  |
| 22  | PATCH status from incomplete → Done                                                  | Flags must NOT be reset                               |

---

## 5. Cron — Reminder Notifications

| #   | Scenario                                                                           | Expected                                                       |
| --- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 23  | Seed: task with `deadline = now+30min`, `reminderSentAt = null`, incomplete status | Reminder email sent; `reminderSentAt` set in DB after cron run |
| 24 | Run reminder cron with reminderSentAt within the last 60 minutes | Email NOT sent again during cooldown |
| 24a | Run reminder cron with reminderSentAt older than 60 minutes, incomplete status and future deadline within 60 minutes | Email sent to valid recipient; timestamp updated after successful send |
| 25  | Task with `deadline = now+90min` (outside 60-min window)                           | Reminder NOT sent                                              |
| 26  | Task with `deadline = now-10min` (already past)                                    | Reminder NOT sent (deadline `$gt: now` filter)                 |
| 27  | Task with completed status                                                         | Reminder NOT sent (filtered by `isCompleted = false`)          |
| 28  | Cron SMTP failure → check DB                                                       | `reminderSentAt` remains `null`; next run retries              |
| 29 | Verify reminder email subject | Subject contains `[Nhắc hạn]` |

---

## 6. Cron — Overdue Notifications

| #   | Scenario                                                                          | Expected                                                     |
| --- | --------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 30  | Seed: task with `deadline = yesterday`, `overdueSentAt = null`, incomplete status | Overdue email sent; `overdueSentAt` set in DB after cron run |
| 31  | Run same cron again (flag already set)                                            | Email NOT sent again                                         |
| 32  | Task with `deadline = null`                                                       | Overdue NOT sent (`$ne: null` filter)                        |
| 33  | Task with completed status                                                        | Overdue NOT sent                                             |
| 34  | Cron SMTP failure → check DB                                                      | `overdueSentAt` remains `null`; next run retries             |
| 35 | Verify overdue email subject | Subject contains `[Trễ hạn]` as prefix, not `[Quá hạn]` |

---

## 7. Dashboard

| #   | Action                                         | Expected                             |
| --- | ---------------------------------------------- | ------------------------------------ |
| 36  | `GET /api/groups/:groupId/dashboard` as member | 200 + correct task counts per status |
| 37  | Dashboard with 0 tasks in group                | 200 + all counts = 0                 |
| 38  | Dashboard after task is completed              | Completed count increments           |

---

## 8. Performance / Database

| #   | Check                                                                                                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 39 | Profile database operations during both cron jobs | Up to 3 primary read operations. Early returns may use fewer reads. Each successful email send is followed by an updateOne attempt. No per-task user lookup (N+1). |
| 40 | Inspect indexes on tasks collection | Separate compound indexes `{ deadline: 1, reminderSentAt: 1 }` and `{ deadline: 1, overdueSentAt: 1 }` |
| 41  | Confirm compound index on `(groupId, statusId)` exists for kanban query                                                                                  |

---

## 9. Schema Integrity

| #   | Check                                                                                                                      |
| --- | -------------------------------------------------------------------------------------------------------------------------- |
| 42  | `DELETE /api/groups/:groupId/tasks/:taskId` — verify corresponding `task_labels` documents are also deleted (cascade)      |
| 43  | `DELETE /api/groups/:groupId` — verify all group tasks and task_labels are deleted (if group-level cascade is implemented) |
