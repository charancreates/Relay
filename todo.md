Phase 1: Foundation

[ ] Install local prerequisites (Python 3.12+, Node LTS, Docker, Git) and initialize the GitHub repo.

[x] Spin up local PostgreSQL via docker-compose.yml.

[x] Scaffold the layered FastAPI backend (core, db, models, schemas, repositories, services, api/v1) and initialize Alembic.

Phase 2: Database & RBAC

[x] Define SQLAlchemy models (User, Project, Task) with enums, foreign keys (CASCADE / SET NULL), and composite indexes.

[x] Run initial Alembic migration and add a seed script (1 Admin, 1 Manager, 2 Employees, sample projects/tasks for quick testing).

[x] Implement JWT auth (/auth/register, /auth/login, /auth/me) and the RoleChecker OOP dependency.

Phase 3: Core APIs & Testing

[ ] Build Projects CRUD endpoints + nested project detail view.

[ ] Build Tasks CRUD + PATCH /tasks/{id}/status + search, filter (status/assignee), and sort (created_at/priority).

[ ] Build Dashboard aggregation endpoint (GROUP BY status and per-employee counts).

[ ] Write Pytest integration tests covering happy paths, RBAC 403 blocks, invalid inputs, and edge cases (like projects with 0 tasks).

Phase 4: React Frontend

[ ] Scaffold React + Vite + TypeScript + Tailwind CSS + TanStack Query.

[ ] Build Auth pages (Login/Register) and role-aware navigation.

[ ] Build Dashboard (summary cards + employee task distribution).

[ ] Build Projects list + Project Detail page with Table View / Kanban View toggle (@dnd-kit/core + optimistic updates), search, filters, and sorting.

Phase 5: Deploy & Submission

[ ] Add Dockerfiles for backend, frontend (built into Nginx), and wire up production docker-compose.yml.

[ ] Pull and run on your Nutanix VM.

[ ] Finalize README.md (setup steps, architecture explanation, ER diagram in Mermaid/Excalidraw, Swagger API docs link, and screenshots/short demo recording).