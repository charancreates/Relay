# How we work

## Branches

- `main` holds released code and must always be deployable.
- `develop` holds finished work for the next release.
- Every change gets a short-lived branch from `develop`: `feature/...`, `fix/...`, `docs/...` or `chore/...`.
- GitHub deletes a short-lived branch when its pull request is merged. `main` and `develop` are protected and stay.

The flow is drawn in [docs/git-workflow.excalidraw](docs/git-workflow.excalidraw). Open it at [excalidraw.com](https://excalidraw.com).

## Making a change

1. `git switch develop`, then `git pull`
2. `git switch -c feature/short-name`
3. Commit in small steps, using `type(scope): summary`, for example `feat(tasks): add labels`.
4. Push and open a pull request into `develop`.
5. Merge when CI passes and someone has reviewed it.

## Releasing

Open a pull request from `develop` into `main`, and merge it when CI passes.

## Urgent fixes

Branch from `main` and open the pull request into `main`. Then bring `main` back into `develop` with a second pull request.

## Old branches

Branches merged before 31 December 2026 are kept as tags under `archive/`.

```bash
git tag -l 'archive/*'
git switch -c feature/kanban-board archive/feature/kanban-board
```
