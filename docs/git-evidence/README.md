# How this project was built

This page shows how changes were made, checked and added to Relay. No coding knowledge is needed. The technical proof is under each **Details for developers** line.

## 1. Every change follows the same steps

![Five steps: a separate copy, a request, three automatic checks, the shared version, and later a release](how-changes-travel.png)

<details>
<summary>Details for developers</summary>

- Each change has its own branch from `develop` and is merged back through a pull request.
- `main` and `develop` are protected, for admins too: a pull request and three passing checks are required, and force pushes and deletion are off.
- The checks are backend tests, database migrations and the frontend build. [See all check runs](https://github.com/charancreates/Relay/actions).
- The project has one developer, so no approval is required.

</details>

## 2. What was built

![The 20 finished requests in order, from automatic checks to clickable images](what-was-built.png)

This is the same list on GitHub. The green **3/3** beside each one means it passed all three checks.

![GitHub's list of 20 merged pull requests, each with 3 of 3 checks passed](pull-requests.png)

[Open the list on GitHub](https://github.com/charancreates/Relay/pulls?q=is%3Apr+is%3Amerged)

## 3. Two changes collided, and both were kept

![Issues and file uploads edited the same place, and both were kept](two-changes-collided.png)

<details>
<summary>Details for developers</summary>

- `feature/issues` and `feature/attachments` both started from commit `37f70e3`. Issues was merged first.
- Merging `develop` into attachments ([`aaaf76c`](https://github.com/charancreates/Relay/commit/aaaf76c)) conflicted in five files. In `backend/app/api/v1/router.py`, each branch had added its own router line, and both lines were kept.
- Git could not see a second problem: both branches had added a database migration after the same one. A merge migration, `e5c7a1f93b26`, joins them ([`ff58243`](https://github.com/charancreates/Relay/commit/ff58243)).
- The full story is in [pull request #9](https://github.com/charancreates/Relay/pull/9):

![Pull request 9, which explains the conflict](conflict-pull-request.png)

</details>

## 4. A mistake was undone safely

![The limit goes from 10 MB, to a wrong 25 MB, and back to 10 MB](undoing-a-mistake.png)

<details>
<summary>Details for developers</summary>

- [`a2b214d`](https://github.com/charancreates/Relay/commit/a2b214d) is the deliberate mistake, and [`05d013e`](https://github.com/charancreates/Relay/commit/05d013e) undoes it with `git revert`. See [pull request #10](https://github.com/charancreates/Relay/pull/10).
- Revert adds a new commit and keeps the history, so it is safe on shared branches.

</details>
