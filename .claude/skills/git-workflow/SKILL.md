---
name: git-workflow
description: Branching, commits, and pull requests for nanak-flow. Use when committing, creating branches, writing commit messages, or opening PRs.
---

# Git workflow

- `main` is always deployable. Do work on branches: `feat/<short-name>`, `fix/<short-name>`, `chore/<short-name>`.
- Commit only when the user asks.
- Use Conventional Commits: `feat: add task filtering`, `fix: prevent duplicate signup`, `chore: bump deps`. Write the subject in the imperative, ≤ 72 characters, and use the body to explain _why_.
- Keep commits small and focused. Don't mix refactors with behaviour changes.
- Never commit `.env`, credentials, `node_modules`, build output, or large binaries. Keep `.gitignore` up to date.
- Before committing, lint, type-check, and tests must pass.
- PR description: what changed, why, how it was tested, and screenshots for UI changes.
- Never force-push to `main`.
