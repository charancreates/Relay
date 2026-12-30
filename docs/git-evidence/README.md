# Git evidence

## Branches and pull requests

Each feature has its own branch, started from `develop` and merged back through a pull request.

| PR | Branch | What it adds |
|---|---|---|
| [#1](https://github.com/charancreates/Relay/pull/1) | `chore/ci-and-pr-template` | Automatic checks and a pull request template |
| [#2](https://github.com/charancreates/Relay/pull/2) | `fix/block-tasks-in-archived-projects` | No new tasks in archived projects |
| [#3](https://github.com/charancreates/Relay/pull/3) | `feature/project-members` | Project members |
| [#4](https://github.com/charancreates/Relay/pull/4) | `feature/project-archive` | Archive and restore |
| [#5](https://github.com/charancreates/Relay/pull/5) | `feature/kanban-board` | Review column and saved card positions |
| [#6](https://github.com/charancreates/Relay/pull/6) | `feature/notifications` | Notifications |
| [#7](https://github.com/charancreates/Relay/pull/7) | `feature/task-comments` | Task comments and mentions |
| [#8](https://github.com/charancreates/Relay/pull/8) | `feature/issues` | Issue management |
| [#9](https://github.com/charancreates/Relay/pull/9) | `feature/attachments` | File uploads |
| [#10](https://github.com/charancreates/Relay/pull/10) | `docs/revert-practice` | Revert practice, no lasting change |

![Merged pull requests](pull-requests.png)

## Protected branches and checks

`main` and `develop` accept changes only through a pull request, for admins too. Force pushes and deletion are off. Three checks must pass before a merge: backend tests, database migrations and the frontend build. The project has one developer, so no approval is required.

![Check runs](checks.png)

## Merge conflict

`feature/issues` and `feature/attachments` started from the same commit, `37f70e3`. Issues was merged first. Merging `develop` into attachments (`aaaf76c`) then conflicted in five files. In `backend/app/api/v1/router.py`:

```
<<<<<<< HEAD
api_router.include_router(attachments.router, prefix="/attachments", tags=["attachments"])
=======
api_router.include_router(issues.router, prefix="/issues", tags=["issues"])
>>>>>>> origin/develop
```

Both features are needed, so both lines were kept.

Git could not see a second problem: both branches had added a database migration after the same one, so Alembic had two heads. A merge migration, `e5c7a1f93b26`, joins them. All 75 backend tests passed afterwards.

![Pull request with the conflict](conflict-pull-request.png)

## Revert

Commit `a2b214d` contains a deliberate mistake about the upload limit, and `05d013e` undoes it with `git revert`. Revert adds a new commit and keeps the history, so it is safe on shared branches.

## History

`git log --oneline --graph`, up to the merge of attachments:

```
*   63e5d33 Merge pull request #9 from charancreates/feature/attachments
|\  
| * 28c8dda docs: add file screenshots and mention files when deleting a project
| * ff58243 fix(migrations): join the issues and attachments migrations
| *   aaaf76c Merge develop into feature/attachments
| |\  
| |/  
|/|   
* |   45978c0 Merge pull request #8 from charancreates/feature/issues
|\ \  
| * | 6298229 docs: document issues
| * | a7a0d68 feat(ui): add issues tab to projects
| * | ef43081 test(issues): cover permissions, history, notifications and archived projects
| * | 9a375c6 feat(issues): add issue API with reopening, comments and notifications
| * | 7eb8394 feat(issues): add issue, comment and history tables
| * | d76817f refactor(ui): share the drawer behaviour and activity list
|/ /  
| * 51d7ae1 docs: document file attachments
| * ae52d02 feat(ui): add files to projects and tasks
| * 15207c7 chore(docker): keep uploads in a volume and allow 10 MB files
| * 4f1b14c test(attachments): cover file checks, permissions and clean-up
| * 780da49 feat(attachments): add upload, download and delete API
| * 1912060 feat(attachments): add attachments table
| * 3bf5a0a chore: ignore uploaded files
|/  
*   37f70e3 Merge pull request #7 from charancreates/feature/task-comments
|\  
| * ccef34d docs: document task comments
| * 280ed5a feat(ui): add task comments with mention suggestions
| * ff56618 test(comments): cover mentions, permissions and archived projects
| * fe1fa94 feat(comments): add task comment API with mentions
| * 4c747bb feat(comments): add task comments table
|/  
*   533223a Merge pull request #6 from charancreates/feature/notifications
|\  
| * b64460e docs: document notifications
| * 97171cc feat(ui): add notifications page and unread count
| * 4997cdb test(notifications): cover recipients, read state and privacy
```
