<!--
  Open as a Draft. Mark "Ready for review" only after the self-review below:
  from then on the PR is final and may be merged.
  先以 Draft 开出；做完下面的自查再点 Ready for review，之后就视为最终版，随时可能被合并。
-->

## Linked issue

<!--
  PRs need an open GitHub **Issue** (not another PR), referenced with a closing keyword:
  Fixes #123 / Closes #123 / Resolves #123
  Docs-only PR (only *.md, *.txt or docs/** files)? You may write this line instead:
  No-Issue: docs
-->

Fixes #

## Summary

-

## Type of change

- [ ] Agent Skill / docs
- [ ] Engine (`src/engine/`, physics, rendering)
- [ ] Character pack (`public/characters/`, `public/model/`, `src/characters/`)
- [ ] Other (UI, build, deploy, CI)

## How to test

-

## Self-review (before Ready for review)

- [ ] Every commit is pushed; this is the final version
- [ ] `npm run review:self` passes (commits, files, Markdown links; add `-- --body <file>` to check this description)
- [ ] This description matches the final diff: files, counts, numbers
- [ ] Docs: every number, count, path and link is checked against the source
- [ ] Code: `npm run check:packs`, `npm run test:pet` and `npm run build` pass
- [ ] No webcam footage of other people in screenshots
