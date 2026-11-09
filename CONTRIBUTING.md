# Contributing — Git workflow for the team

How the six of us work on the same repo without breaking each other's work. Read this once, then use the cheat sheet at the bottom.

## 1. Branches

```
main      ← demo/defense-ready only (protected)
 └── develop   ← integration branch, all PRs target this (protected)
      ├── feat/...
      ├── fix/...
      ├── docs/...
      └── chore/...
```

| Branch | Purpose | Who changes it |
| :---- | :---- | :---- |
| `main` | Stable versions for demos and defenses. Tagged at milestones. | Only by a PR from `develop` (or a hotfix) |
| `develop` | Latest combined work of the team. | Only by PRs from feature branches |
| `feat/<area>-<name>` | A new feature | One owner |
| `fix/<name>` | A bug fix | One owner |
| `docs/<name>` | Changes under `docs/` or other documentation | One owner |
| `chore/<name>` | Config, dependencies, tooling | One owner |

Name examples: `feat/frontend-chat-sidebar`, `feat/backend-auth-oidc`, `feat/retrieval-hybrid-search`, `fix/viewer-page-crash`, `docs/update-api-contract`.

## 2. Rules

1. **Never commit or push directly to `main` or `develop`.** Always use a branch and a PR.
2. **One branch per task.** Keep it small and short-lived (a day or two).
3. **One owner per branch.** If you want to help, open your own branch or ask the owner.
4. **PRs target `develop`.** GitHub may default to `main`, so check the base branch every time.
5. **At least one teammate reviews and approves** before merging. Don't merge your own PR unreviewed.
6. **Sync with `develop` before you push** and again before you merge.
7. **Never commit secrets, `.env`, uploaded PDFs, model files, `node_modules` or `.venv`.**
8. **Never force-push** to a shared branch. On your own feature branch, use `--force-with-lease` only if you rebased after pushing.
9. **Delete the branch after it is merged.**

## 3. Developing a feature, step by step

### Step 1 — Start from the latest `develop`

```bash
git switch develop
git pull
git switch -c feat/frontend-delete-chat
```

### Step 2 — Work and commit in small steps

```bash
git status
git diff
git add frontend/src/components/ChatItem.tsx     # add specific files, avoid "git add ."
git commit -m "feat(frontend): add delete button to chat list item"
```

Commit messages follow Conventional Commits: `type(scope): short description`, in the imperative mood.

| Type | Use for |
| :---- | :---- |
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `refactor` | Code change that doesn't change behavior |
| `test` | Adding or fixing tests |
| `chore` | Tooling, config, dependencies |

One commit = one thing. Don't mix a refactor with a new feature.

### Step 3 — Sync with `develop` regularly

Others merge while you work. Sync at least once a day and always before pushing:

```bash
git fetch origin
git rebase origin/develop
```

(`git pull --rebase origin develop` does the same in one command.)

If Git reports a conflict:

1. Open the conflicted file and look for `<<<<<<<`, `=======`, `>>>>>>>`.
2. Edit the file to the correct final result and delete the markers.
3. Continue:

```bash
git add <the-fixed-file>
git rebase --continue
```

4. If you are lost, run `git rebase --abort` to go back to before the rebase, or ask the teammate who wrote the other change. Don't guess.

### Step 4 — Run the checks

Before opening a PR (see [AGENTS.md](AGENTS.md) §5 and §6):

```bash
# backend changes
cd backend && uv run pytest
cd backend && uv run ruff check . && uv run ruff format .

# frontend changes
cd frontend && npm run lint && npm run build
```

Report failures honestly in the PR; don't hide them.

### Step 5 — Push and open a PR

```bash
git push -u origin feat/frontend-delete-chat
```

On GitHub: **base `develop`** ← **compare `feat/frontend-delete-chat`**. Fill in the PR checklist (section 4).

### Step 6 — Review

- The reviewer reads the diff, runs it if needed, and leaves comments.
- The author fixes things with **new commits on the same branch** and pushes. The PR updates by itself.
- When all comments are resolved and the reviewer approves, merge into `develop`.

### Step 7 — Clean up

```bash
git switch develop
git pull
git branch -d feat/frontend-delete-chat
```

## 4. PR checklist

GitHub pre-fills this from `.github/pull_request_template.md` when you open a PR (or copy it manually if needed):

```markdown
## What changed
-

## How to test
-

## Notes (placeholders, known gaps)
-

## Reviewer(s)
- @

## Checklist
- [ ] PR base is `develop`
- [ ] Synced with latest `develop`
- [ ] At least one teammate requested as reviewer
- [ ] Tests added/updated and `uv run pytest` passes (backend changes)
- [ ] `uv run ruff check` passes (backend changes)
- [ ] Docs in `docs/` updated if a decision changed
- [ ] No secrets, `.env`, PDFs, or model files committed
```

If your change touches access control, citations, or the not-covered response, the matching test from AGENTS.md §5 is required.

## 5. Milestone release (`develop` → `main`)

Only when the team agrees `develop` is demo-ready:

1. Open a PR from `develop` to `main`.
2. Merge it with **"Create a merge commit"** (not squash, so the branches don't drift apart).
3. Tag the version:

```bash
git switch main
git pull
git tag -a prototype-1 -m "Prototype 1: English RAG demo"
git push origin prototype-1
```

## 6. Hotfix on `main`

If `main` has a bug right before a defense:

1. Branch from `main`: `git switch -c fix/<name> main`.
2. Open a PR into `main`, get it reviewed, and merge.
3. Merge `main` back into `develop` so they stay in sync.

## 7. Things to avoid

| Don't | Why |
| :---- | :---- |
| `git push --force` on shared branches | Overwrites teammates' work |
| `git reset --hard` without checking `git status` | Permanently loses uncommitted work |
| Rebasing a branch someone else also uses | Rewrites history under them (use a merge instead) |
| `git add .` without checking | Stages stray files and secrets |
| Long-lived branches | Cause large, painful conflicts |
| Editing the same file as a teammate at the same time | Agree on who owns what first |

## 8. Cheat sheet

```bash
git switch develop && git pull                 # start from the latest develop
git switch -c feat/<area>-<name>               # new branch
git status / git diff                          # see what changed
git add <file> && git commit -m "feat: ..."    # commit
git pull --rebase origin develop               # sync your branch
git push -u origin <branch>                    # first push (then just "git push")
git restore <file>                             # discard uncommitted changes to a file
git restore --staged <file>                    # unstage a file
git revert <commit>                            # safely undo a pushed commit
git stash / git stash pop                      # set work aside temporarily
git log --oneline --graph                      # view history
```

## 9. Repo settings (maintainer, once)

- Make `develop` the **default branch** so new PRs target it.
- Protect `main` and `develop` (Settings → Branches): require a PR and 1 approval, block force-push.
- Enable **Automatically delete head branches** after merge.
- Optionally run `git config --global pull.rebase true` so a plain `git pull` rebases.
