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
3. Commit as you like while working. Code, tests and docs for a change belong in the same branch.
4. Push and open a pull request into `develop`.
5. When CI passes and someone has reviewed it, choose **Squash and merge**. The whole branch becomes one commit on `develop`, titled `type(scope): summary`, for example `feat(tasks): add labels`.

## Releasing

Open a pull request from `develop` into `main`, and choose **Create a merge commit** when CI passes. Squashing here would make the two branches conflict at the next release.

## Urgent fixes

Branch from `main` and open the pull request into `main`. Then bring `main` back into `develop` with a second pull request.

## Old branches and history

On 31 December 2026 the history was shortened to one commit per feature. The original commits, including the merge conflict, revert and cherry-pick in [docs/git-evidence](docs/git-evidence/README.md), are kept under the tag `archive/full-history`.

Branches merged before 31 December 2026 are kept as tags under `archive/`.

```bash
git tag -l 'archive/*'
git switch -c feature/kanban-board archive/feature/kanban-board
```
