# Contributing · 贡献指南

English, 中文, 한국어, and 日本語 below. PRs that skip an Issue are rejected by CI.

先开 Issue，再用 `Fixes #编号` 开 PR。没有 Issue 的 PR 会被 GitHub Actions 关掉检查。

## 1. Talk first

| You want to… | Use |
|---|---|
| Report a bug | [Bug report](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=01-bug-report.yml) |
| Propose a concrete feature | [Feature request](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=02-feature-request.yml) |
| Fix docs / the Agent Skill | [Docs](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=03-docs.yml) |
| Track a character remake | [Character remake](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=04-character-remake.yml) |
| Ask how to run it | [Discussions › Q&A](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/q-a) |
| Show a finished rig | [Discussions › Show and tell](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/show-and-tell) |

Search existing issues before opening a new one.

## 2. Issue before PR

1. Open an issue and wait for a maintainer label (`status: confirmed` or a short “go ahead”).
2. Branch from `main`.
3. In the PR body, put **one** GitHub closing keyword pointing at **that issue**, for example:

   ```text
   Fixes #42
   ```

   `Closes` and `Resolves` also work. Linking another PR (`Fixes #12` when #12 is a pull request) does **not** count.
4. Docs-only PRs (every changed file is `*.md`, `*.txt` or under `docs/`) may skip the Issue: write `No-Issue: docs` on its own line instead. CI checks the file list.
5. Dependabot is exempt. Everyone else, including maintainers, is not.

## 3. Local loop

```bash
npm install
npm run dev
npm run check:packs
```

Do not commit webcam recordings of other people. Character art you add must match [ASSETS_LICENSE.md](../docs/ASSETS_LICENSE.md) (CC BY-NC-ND 4.0) or live outside `public/model/`.

## 4. PR lifecycle and self-review

A PR may be merged as soon as it is marked ready, so it must be final by then.

1. **Draft until done.** Open the PR as a Draft, or open it only when the work is finished.
2. **Self-review before “Ready for review”.** Read the final diff again, not your memory of it:
   - Run `npm run review:self` (add `-- --body pr-body.md` to check the description too). It lists your commits and files against `upstream/main` (or `origin/main`), checks relative links in changed Markdown, and flags paths named in the description that do not exist.
   - Check that the description matches the final diff: file names, counts, numbers.
   - Docs-only PRs too: check every number, count and link against the source.
   - Code: `npm run check:packs`, `npm run test:pet` and `npm run build` must pass.
3. **“Ready for review” means final.** Do not push more unless a reviewer asks. If you must, say so in a comment, run the self-review again and update the description.
4. **Merge** only when the PR is not a draft, its self-review boxes are ticked and CI is green. Maintainers' own changes go through a PR as well; an admin may bypass the checks only in an emergency.
5. **After merge**, do not push to the branch or edit the description. Open a follow-up Issue and PR instead.

Maintainers: the branch rules for `main` are in [.github/rulesets/](./rulesets/README.md).

## 5. Review bar

- Keep the WebGL2 engine **zero Cubism SDK**.
- Match existing i18n keys if you add UI copy (zh-CN / zh-TW / en / ja / ko).
- One concern per PR.

## 6. Newcomers

Filter issues by [`good first issue`](https://github.com/Misakago/langcore-live2d-studio/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or [`help wanted`](https://github.com/Misakago/langcore-live2d-studio/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).

## 中文

先开 Issue，再用 `Fixes #编号` 开 PR。没有关联 Issue 的 PR，GitHub Actions 检查会失败。

### 先沟通

| 你想要… | 去哪里 |
|---|---|
| 报告 bug | [Bug report](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=01-bug-report.yml) |
| 提出具体功能 | [Feature request](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=02-feature-request.yml) |
| 修改文档 / Agent Skill | [Docs](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=03-docs.yml) |
| 跟踪角色重制 | [Character remake](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=04-character-remake.yml) |
| 问怎么运行 | [Discussions › Q&A](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/q-a) |
| 展示做好的模型 | [Discussions › Show and tell](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/show-and-tell) |

开新 Issue 前先搜一下有没有重复的。

### 先 Issue 后 PR

1. 开 Issue，等维护者打标签（`status: confirmed`）或简单回复“可以做”。
2. 从 `main` 拉分支。
3. 在 PR 正文里写**一个**指向**这个 Issue** 的关闭关键字，例如：

   ```text
   Fixes #42
   ```

   `Closes` 和 `Resolves` 也可以。指向另一个 PR（#12 是 pull request 时写 `Fixes #12`）**不算**。
4. 只改文档的 PR（改动的文件全是 `*.md`、`*.txt` 或 `docs/` 下的文件）可以不开 Issue，在正文里单独写一行 `No-Issue: docs`。CI 会核对文件清单。
5. 只有 Dependabot 豁免，其他人（包括维护者）都要遵守。

### 本地运行

```bash
npm install
npm run dev
npm run check:packs
```

不要提交拍到其他人的摄像头录像。新增的角色美术必须符合 [ASSETS_LICENSE.md](../docs/ASSETS_LICENSE.md)（CC BY-NC-ND 4.0），否则放在 `public/model/` 之外。

### PR 流程与自查

PR 一旦标记为 Ready for review 就可能被合并，所以那时必须已经是最终版。

1. **没做完就保持 Draft。** 以 Draft 开 PR，或者等做完再开。
2. **点 Ready for review 前先自查一遍。** 重新看一遍最终的 diff，不要凭记忆：
   - 运行 `npm run review:self`（加 `-- --body pr-body.md` 可以同时检查 PR 描述）。它会列出相对 `upstream/main`（或 `origin/main`）的提交和文件，检查改动过的 Markdown 里的相对链接，并标出描述里提到但不存在的路径。
   - 核对 PR 描述和最终 diff 一致：文件名、数量、数字。
   - 只改文档的 PR 也要逐个核对数字、数量和链接。
   - 改了代码要跑通 `npm run check:packs`、`npm run test:pet` 和 `npm run build`。
3. **Ready for review 就是最终版。** 除非审核人要求，不要再推提交。确实要推，就在评论里说明，重新自查，并同步改描述。
4. **合并条件**：不是 Draft、自查清单已勾完、CI 全绿。维护者自己的改动也走 PR；只有紧急情况下 admin 才能绕过检查。
5. **合并之后**不要再往这个分支推提交，也不要改 PR 描述。需要补充就另开 Issue 和 PR。

维护者：`main` 的分支规则见 [.github/rulesets/](./rulesets/README.md)。

### 审核标准

- WebGL2 引擎保持**零 Cubism SDK**。
- 新增界面文案要沿用现有 i18n 键（zh-CN / zh-TW / en / ja / ko）。
- 一个 PR 只做一件事。

## 한국어

이슈를 먼저 연 다음 `Fixes #번호`로 PR을 올리세요. Issue가 없는 PR은 GitHub Actions가 검사를 실패시킵니다.

### 먼저 이야기하기

| 하고 싶은 일 | 사용 |
|---|---|
| 버그 신고 | [Bug report](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=01-bug-report.yml) |
| 기능 제안 | [Feature request](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=02-feature-request.yml) |
| 문서 / Agent Skill 수정 | [Docs](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=03-docs.yml) |
| 캐릭터 리메이크 추적 | [Character remake](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=04-character-remake.yml) |
| 실행 방법 질문 | [Discussions › Q&A](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/q-a) |
| 완성된 리그 공유 | [Discussions › Show and tell](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/show-and-tell) |

기존 이슈를 먼저 검색하세요.

### PR 전에 Issue

1. 이슈를 열고 메인테이너 라벨(`status: confirmed` 또는 짧은 “go ahead”)을 기다리세요.
2. `main`에서 브랜치를 만드세요.
3. PR 본문에 **그 이슈**를 가리키는 GitHub closing keyword를 **하나** 넣으세요. 예:

   ```text
   Fixes #42
   ```

   `Closes`와 `Resolves`도 됩니다. 다른 PR을 가리키는 링크(`#12`가 pull request일 때 `Fixes #12`)는 **인정되지 않습니다**.
4. 문서만 바꾸는 PR(바뀐 파일이 모두 `*.md`, `*.txt` 또는 `docs/` 아래)은 이슈 없이 본문에 `No-Issue: docs`를 한 줄로 쓰면 됩니다. CI가 파일 목록을 확인합니다.
5. Dependabot만 예외입니다. 메인테이너를 포함한 다른 모든 사람은 해당됩니다.

### 로컬 루프

```bash
npm install
npm run dev
npm run check:packs
```

웹캠으로 찍은 다른 사람의 영상은 커밋하지 마세요. 추가하는 캐릭터 아트는 [ASSETS_LICENSE.md](../docs/ASSETS_LICENSE.md) (CC BY-NC-ND 4.0)와 맞거나 `public/model/` 바깥에 두세요.

### PR 진행과 셀프 리뷰

PR은 Ready for review로 바뀌는 즉시 병합될 수 있으므로, 그 시점에 최종본이어야 합니다.

1. **끝날 때까지 Draft.** PR을 Draft로 열거나, 작업이 끝난 뒤에 여세요.
2. **Ready for review 전에 셀프 리뷰.** 기억이 아니라 최종 diff를 다시 읽으세요.
   - `npm run review:self`를 실행하세요(`-- --body pr-body.md`를 붙이면 설명도 확인). `upstream/main`(또는 `origin/main`) 대비 커밋과 파일을 보여 주고, 바뀐 Markdown의 상대 링크를 확인하며, 설명에 적었지만 존재하지 않는 경로를 표시합니다.
   - 설명이 최종 diff와 맞는지 확인하세요: 파일 이름, 개수, 숫자.
   - 문서만 바꾸는 PR도 숫자, 개수, 링크를 원본과 하나씩 대조하세요.
   - 코드: `npm run check:packs`, `npm run test:pet`, `npm run build`가 통과해야 합니다.
3. **Ready for review는 최종본입니다.** 리뷰어가 요청하지 않는 한 더 푸시하지 마세요. 꼭 필요하면 댓글로 알리고 셀프 리뷰를 다시 하고 설명을 고치세요.
4. **병합 조건**: Draft가 아니고, 셀프 리뷰 체크박스가 모두 체크되어 있고, CI가 통과해야 합니다. 메인테이너의 변경도 PR로 올립니다. admin은 긴급할 때만 검사를 우회할 수 있습니다.
5. **병합 후**에는 브랜치에 푸시하거나 설명을 고치지 마세요. 새 Issue와 PR을 여세요.

## 日本語

Issue を先に作成し、PR では `Fixes #番号` でその Issue を参照してください。Issue のない PR は GitHub Actions のチェックで失敗します。

### まず相談する

| やりたいこと | 使うもの |
|---|---|
| バグ報告 | [Bug report](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=01-bug-report.yml) |
| 機能の提案 | [Feature request](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=02-feature-request.yml) |
| ドキュメント / Agent Skill の修正 | [Docs](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=03-docs.yml) |
| キャラクターのリメイク追跡 | [Character remake](https://github.com/Misakago/langcore-live2d-studio/issues/new?template=04-character-remake.yml) |
| 実行方法の質問 | [Discussions › Q&A](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/q-a) |
| 完成したリグの共有 | [Discussions › Show and tell](https://github.com/Misakago/langcore-live2d-studio/discussions/categories/show-and-tell) |

既存の Issue を先に検索してください。

### PR の前に Issue

1. Issue を作成し、メンテナーのラベル（`status: confirmed` または短い「go ahead」）を待ちます。
2. `main` からブランチを作成します。
3. PR 本文に、**その Issue** を指す GitHub の closing keyword を **1 つ**だけ書きます。例:

   ```text
   Fixes #42
   ```

   `Closes` と `Resolves` も使えます。別の PR を指すリンクは認められません。
4. ドキュメントだけの PR（変更ファイルがすべて `*.md`、`*.txt`、または `docs/` 以下）は Issue なしで、本文に `No-Issue: docs` を 1 行で書けば構いません。CI がファイル一覧を確認します。
5. 例外は Dependabot だけです。メンテナーを含め、ほかの全員が対象です。

### ローカルでの確認

```bash
npm install
npm run dev
npm run check:packs
```

### PR の流れとセルフレビュー

PR は Ready for review になった時点でマージされることがあるので、その時点で最終版にしてください。

1. **終わるまで Draft。** PR は Draft で作成するか、作業が終わってから作成します。
2. **Ready for review の前にセルフレビュー。** 記憶ではなく最終的な diff を読み直します。
   - `npm run review:self` を実行します（`-- --body pr-body.md` を付けると説明文も確認）。`upstream/main`（または `origin/main`）に対するコミットとファイルを一覧し、変更した Markdown の相対リンクを確認し、説明文に書かれているのに存在しないパスを示します。
   - 説明文が最終的な diff と一致しているか確認します: ファイル名、件数、数値。
   - ドキュメントだけの PR でも、数値・件数・リンクを元データと 1 つずつ照合します。
   - コード: `npm run check:packs`、`npm run test:pet`、`npm run build` が通ること。
3. **Ready for review は最終版です。** レビュアーに頼まれない限り追加で push しないでください。どうしても必要なら、コメントで知らせ、セルフレビューをやり直し、説明文を更新します。
4. **マージの条件**: Draft でないこと、セルフレビューのチェックがすべて付いていること、CI が通っていること。メンテナー自身の変更も PR を通します。admin がチェックを迂回できるのは緊急時だけです。
5. **マージ後**はブランチへの push や説明文の編集をしないでください。新しい Issue と PR を作成します。

## 行为守则

See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md). Security reports: [SECURITY.md](./SECURITY.md).
