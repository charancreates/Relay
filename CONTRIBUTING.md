# How we work

## Branches

- `main` is the only long-lived branch and must always be deployable.
- Every change gets a short-lived branch from `main`: `feature/…`, `fix/…`, `docs/…` or `chore/…`.
- A branch is deleted as soon as it is merged. GitHub does this automatically.

## Making a change

1. `git switch main && git pull`
2. `git switch -c feature/short-name`
3. Commit in small steps, using `type(scope): summary`, for example `feat(tasks): add labels`.
4. Push and open a pull request into `main`.
5. Merge when CI passes and someone has reviewed it.

## Old branches

Branches from before this workflow are kept as tags under `archive/`.

```bash
git tag -l 'archive/*'                                    # list them
git switch -c feature/kanban-board archive/feature/kanban-board   # bring one back
```
