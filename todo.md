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

[ ] Add screenshots or a short screen recording before final submission.
