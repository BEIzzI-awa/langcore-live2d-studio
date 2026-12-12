# Branch ruleset for `main`

[`main.json`](./main.json) is the ruleset behind the PR flow in [CONTRIBUTING.md](../CONTRIBUTING.md). GitHub does not read this folder: an admin imports the file once.

```bash
gh api -X POST repos/Misakago/langcore-live2d-studio/rulesets --input .github/rulesets/main.json
```

Or: Settings → Rules → Rulesets → New ruleset → Import a ruleset → `main.json`.

What it does on the default branch:

| Rule | Effect |
|---|---|
| Require a pull request | No direct pushes to `main` |
| Required status checks | `Character pack integrity` and `PR must link an issue` must pass before merge |
| Block force pushes and deletion | History on `main` stays as merged |
| Bypass: Repository admin, pull requests only | An admin can merge a PR in an emergency even if a check fails; GitHub logs each bypass. Admins cannot push to `main` directly |

Approvals are not required (0): the review step is the author's self-review before "Ready for review", see CONTRIBUTING. Raise `required_approving_review_count` when the project has more reviewers.

To check it is live:

```bash
gh api repos/Misakago/langcore-live2d-studio/rules/branches/main
```

The older, disabled ruleset `misaka` (deletion and force-push only, no target branch) is covered by this one and can be deleted.

---

`main.json` 是 CONTRIBUTING 里 PR 流程对应的分支规则。GitHub 不会自动读取这个目录，需要 admin 用上面的命令导入一次。效果：`main` 只能通过 PR 合并；两项 CI 必须通过；禁止强推和删除；admin 只能在 PR 里紧急绕过，不能直接推送。不要求他人批准，复审由作者在点 Ready for review 前自查完成。
