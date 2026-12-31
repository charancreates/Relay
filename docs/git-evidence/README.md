# Git evidence

These commits are from the original history, which is kept under the tag `archive/full-history`. See it with `git log --graph --oneline archive/full-history`.

## 1. Create and switch branches

Every feature was built on its own branch, started from `develop`.

```bash
git switch develop
git switch -c feature/attachments
```

![All branches](1-branches.png)

## 2. Merge changes from the development branch

`develop` changed while file uploads were being built, so it was merged into `feature/attachments`. See the commit "Merge develop into feature/attachments".

```bash
git switch feature/attachments
git merge origin/develop
```

![Merge commit in pull request 9](2-merge.png)

## 3. Resolve a merge conflict

Issues and file uploads both added a line in the same place, so that merge stopped with a conflict. The app needs both features, so both lines were kept and the conflict markers were removed.

```bash
git add backend/app/api/v1/router.py
git commit
```

![The conflict and how it was resolved](3-conflict.png)

## 4. Revert an incorrect commit safely

A commit said files can be up to 25 MB, but the limit is 10 MB. It was a deliberate mistake, made for practice. `git revert` undid it with a new commit, so the history was not rewritten.

```bash
git revert a2b214d
```

![The revert commit](4-revert.png)

## 5. Cherry-pick a commit

Cherry-pick copies one commit to another branch. It is useful when `main` needs one urgent fix but the rest of `develop` is not ready to release.

Here, the fix that blocks new tasks in archived projects was copied to a branch from `main`, together with the automatic checks that `main` requires.

```bash
git switch -c fix/archived-tasks-main origin/main
git cherry-pick -x 4dcc72d d6f3542
```

`-x` adds the "cherry picked from commit" line to the message.

![The cherry-picked commit](5-cherry-pick.png)
