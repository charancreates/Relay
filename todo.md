Phase 1: Foundation

[x] Install local prerequisites (Python 3.12+, Node LTS, Docker, Git) and initialize the GitHub repo.

[x] Spin up local PostgreSQL via docker-compose.yml.

[x] Scaffold the layered FastAPI backend (core, db, models, schemas, repositories, services, api/v1) and initialize Alembic.

Phase 2: Database & RBAC

[x] Define SQLAlchemy models (User, Project, Task) with enums, foreign keys (CASCADE / SET NULL), and composite indexes.

[x] Run initial Alembic migration and add a seed script (1 Admin, 1 Manager, 2 Employees, sample projects/tasks for quick testing).

[x] Implement JWT auth (/auth/register, /auth/login, /auth/me) and the RoleChecker OOP dependency.

Phase 3: Core APIs & Testing

[x] Build Projects CRUD endpoints + lightweight detail view with status counts.

[x] Build Tasks CRUD + PATCH /tasks/{id}/status + search, filter (status/priority/assignee), sort (created_at/priority/due_date), pagination, and activity log.

[x] Build Dashboard aggregation endpoint (single-query aggregates, overdue count, employee distribution, recent projects).

[x] Write Pytest integration tests covering happy paths, RBAC 403 blocks, invalid inputs, DB tenant isolation, LIKE escaping, inactive user guards, and 0-task project edge cases.

Phase 4: React Frontend

[x] Scaffold React + Vite + TypeScript + Tailwind CSS + TanStack Query.

[x] Build Auth pages (Login/Register) with flicker-free session hydration and role-aware navigation.

[x] Build Dashboard (KPI cards, overdue indicator, status bar, employee task distribution, recent projects with progress bars).

[x] Build Projects list + Project Detail page with Table View / Kanban View toggle (@dnd-kit/core with pointer/touch/keyboard sensors + scoped optimistic updates), debounced search, filters, sorting, URL state persistence, CSV export, and Task Detail slide-over drawer with Activity Log.

Phase 5: Deploy & Submission

[x] Add Dockerfiles for backend, frontend (built into Nginx), and wire up production docker-compose.prod.yml.

[ ] Pull and run on your Nutanix VM.

[x] Finalize README.md (setup steps, architecture explanation, RBAC matrix, ER diagram in Mermaid, API overview).

[x] Add screenshots or a short screen recording before final submission.

Phase 6: Collaboration Extension (one branch and PR per item)

[x] chore/ci-and-pr-template: PR checks for backend tests, migrations and frontend build, plus a PR template.

[x] fix/block-tasks-in-archived-projects: refuse new tasks in archived projects.

[ ] Cherry-pick the archived-project fix to main through its own PR.

[x] feature/project-members: project members table, filled from existing owners and assignees.

[x] feature/project-archive: archive and restore, who and when, separate archived list, read-only archived projects.

[x] feature/kanban-board: Review column, saved card positions, and a board query separate from the table.

[x] feature/notifications: bell, unread count, history, mark one or all as read.

[x] feature/task-comments: task comments and @mentions.

[x] feature/issues: assignee, severity, status, reopening, optional task link, comments, activity history, and notifications.

[x] feature/attachments: image and PDF upload, preview, download and delete for projects and tasks.

[x] docs/api-documentation: README, permissions table and database diagram.

[ ] Release PR from develop into main.

Phase 7: Git Evaluation Evidence

[x] Protect main and develop (PR and passing checks required).

[x] Sync a feature branch with develop, and resolve a real merge conflict.

[x] Revert an incorrect commit through a PR.

[x] Cherry-pick a fix from develop to a branch from main.

[ ] Review another developer's PR, and address feedback on one of mine.

Phase 8: Improvements After Review

[x] feature/view-files, feature/pdf-new-tab: view files without downloading.

[x] feature/delete-issue: admins can delete issues.

[x] feature/notification-popups: popups within 5 seconds.

[x] feature/comment-replies: replies on task and issue comments.

[x] feature/supabase-storage: keep uploaded files in a private Supabase bucket, or on local disk without keys.
