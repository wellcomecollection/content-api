# Content API – Agent Guidelines

Guidelines for AI assistants working on this codebase. Read this before implementing anything.

## Working Style

**Ask before assuming.** If requirements are unclear, the approach is ambiguous, or there are multiple reasonable solutions, ask rather than guessing.

Check `.nvmrc` for the Node version we use.

**Complete work properly.** Before considering a task done:

- Fix all linting errors (`yarn lint` from the root)
- Run `yarn tsc` from the root to check TypeScript across all packages
- Run `yarn knip` from the root to catch unused files, exports and dependencies, and imported packages that aren't listed (CI enforces it)
- Run `yarn test` inside the relevant service directory (e.g. `cd api && yarn test`)
- Check that new imports follow the import rules (see below)

Write casually. No emojis or excessive bold in responses.

## Repo Structure

This is a Yarn workspaces monorepo. The main packages are:

| Directory         | Purpose                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------- |
| `api/`            | Express API served to external consumers. Query params validated with Zod, responses from Elasticsearch. |
| `pipeline/`       | Scheduled Lambda. Fetches content from Prismic, transforms it, indexes into Elasticsearch.               |
| `webhook/`        | Lambda function URL. Receives Prismic webhooks, publishes events to EventBridge.                         |
| `unpublisher/`    | Lambda. Consumes EventBridge events, removes documents from Elasticsearch.                               |
| `common/`         | Shared types, services (Elasticsearch client, logging, AWS), and data constants.                         |
| `infrastructure/` | Terraform. Do not modify unless specifically asked.                                                      |

## Build and Test

```bash
# From the root
yarn install
yarn tsc          # TypeScript check across all packages
yarn knip         # Unused files, exports and dependencies

# Per service
cd api && yarn test
cd pipeline && yarn test
cd webhook && yarn test
cd unpublisher && yarn test

# Run the API locally (needs AWS auth)
AWS_PROFILE=catalogue-developer yarn dev   # from api/
```

To update Jest snapshots:

```bash
cd api && yarn jest --updateSnapshot
```

For production issues (failed pipeline runs, unpublished content still showing, API errors, rolling back), see [docs/runbook.md](docs/runbook.md).

## Import Rules

**No relative imports that cross a directory boundary.** You can only use `./` relative imports within the same directory. Any import that would require `../` must use the `@weco/` package alias instead — including imports from `common/`, which is a first-class workspace package:

```typescript
// ✅ correct — alias for cross-directory imports, including common/
import { something } from '@weco/content-api/src/helpers';
import { Clients } from '@weco/content-api/src/types';
import { logStream } from '@weco/content-common/services/logging';
import { defaultValues } from '@weco/content-common/data/defaultValues';

// ❌ wrong — ../ is blocked regardless of target
import { something } from '../helpers';
import { logStream } from '../../common/services/logging';
```

Imports within a file must be ordered: built-ins → external packages → `@weco/*` → local siblings. ESLint enforces this automatically.

**Scripts in `api/scripts/`** follow the same rule — use `@weco/content-api/src/...` for anything outside the scripts directory.

## Validation and Zod Schemas

Query parameter validation in `api/` is done with Zod schemas, not raw Express types.

- Each list endpoint has a `*QuerySchema` exported from its controller (e.g. `ArticlesQuerySchema`, `EventsQuerySchema`)
- Shared helpers (`commaSeparatedEnum`, `commaSeparatedPrismicIds`, `dateStringSchema`, `queryStringSchema`, `workIdsSchema`, `PaginationQuerySchema`) live in `api/src/controllers/validation.ts`
- `ZodError` is caught and converted to the standard `ErrorResponse` JSON shape in `api/src/controllers/error.ts` — do not add separate error handling in controllers
- When adding a new query parameter, add it to the Zod schema with a `.meta({ description: '...' })` annotation. The OpenAPI generator imports the schema directly, so the parameter appears in the spec automatically. Only touch `api/scripts/documentation/generate-openapi.ts` if you're changing response schemas.

## OpenAPI Spec Generation

The Content API spec is auto-generated and synced to `wellcomecollection/developers.wellcomecollection.org`.

- Generator: `api/scripts/documentation/generate-openapi.ts`
- Run it: `npx tsx api/scripts/documentation/generate-openapi.ts` (outputs YAML to stdout)
- Sync workflow: `.github/workflows/sync-openapi-spec.yml` — triggers on push to `main` when `api/src/**` or `common/types/**` changes
- **Do not manually edit `reference/content.yaml`** in the developers repo — it is overwritten by the generator

When adding or changing an endpoint, update the generator script to match.

## Elasticsearch

Controllers query Elasticsearch directly via the client in `common/services/elasticsearch.ts`. Each service has its own index (configured in `api/config.ts`). Do not add raw ES queries outside of `api/src/queries/`.

The `Displayable` type represents documents stored in the ES index — they have a `display` field containing the API response shape and a `query` field used for filtering.

## Error Handling

The API uses a single `HttpError` class (`api/src/controllers/error.ts`). Throw it for all expected 4xx errors:

```typescript
throw new HttpError({ status: 400, label: 'Bad Request', description: '...' });
```

`ZodError` from query validation is caught by `errorHandler` and returns the same JSON shape. Do not catch `ZodError` yourself in controllers.

5xx errors are logged and captured in APM automatically via the else branch of `errorHandler`.

## Commits

Keep commits small and focused on one change, so `git blame` on any line points at a commit whose message explains why that line changed:

- One logical change per commit. If a message needs "and" to describe two unrelated things, split it into two commits
- Keep refactors, renames, moves and formatting in their own commits, separate from behaviour changes, so a line that only moved doesn't blame back to an unrelated feature
- Don't sweep in incidental tidy-ups (lint fixes, reworded comments, reordered imports) on lines the change doesn't otherwise touch. Leave them, or put them in a separate commit
- When a task covers several changes, split them into separate commits rather than one batch at the end, staging file by file (or hunk by hunk) where needed
- The message says why the change was made, not just what the diff shows

## Pull Requests

Keep PRs small and write them for the reviewer, so each one is quick to read and easy to reason about. This is guidance, not a rule: every extra PR is more notifications and overhead for the team, so don't split for the sake of it. When a split looks worthwhile, suggest it and let the human decide, rather than splitting on your own:

- Aim for one purpose per PR. A small related fix can ride along, but unrelated changes are usually better as their own PR
- When the work grows past what someone can review in one sitting, stop and propose how to split it (e.g. refactor first, then the behaviour change) rather than carrying on
- If prep work (renames, moves, extracting a shared helper) would bury the main change, consider putting it in its own PR first
- Tidy-ups that would distract from the main change are better raised as follow-ups

Our PR template ([.github/pull_request_template.md](.github/pull_request_template.md)) asks for:

- **What does this change?** — the problem, why the change is needed, and how it solves it
- **How was this tested?** — what you ran and where, what you saw, and links, so a reviewer can repeat it (e.g. "hit `/articles?sort=foo` and expect a 400"). For a routine change, passing CI and a sentence on what you checked locally or in stage is enough
- **Have we considered potential risks?** — anything that could affect the pipeline, Elasticsearch index, or downstream consumers, and how to mitigate it
- **How will we check it after deploy?** — what to look at once it reaches production. For a routine change, a green deploy pipeline and no new alarms is enough
- **How do we roll it back?** — for a routine change, "revert this PR" is enough. Say more when a revert won't undo it, such as a Terraform apply or an Elasticsearch index or mapping change

Keep the template's own headings verbatim.

When referencing GitHub issues, put `- For #123` or `- Refs #123` (never `Closes #123`, so merging doesn't auto-close the ticket) as the very first line of the description, before `## What does this change?` starts.

Breaking changes to the API response shape must be coordinated with the front-end team (`@wellcomecollection/digital-experience`) since they consume this API directly.

### Writing style

PR descriptions are for humans first — write them the way you'd explain the change to a teammate:

- Casual tone, not stiff or formal. British spelling in prose (see [copilot-instructions.md](.github/copilot-instructions.md)).
- Terse: cut padding, hedging, and anything already obvious from the diff. Don't restate context.
- Plain words over jargon or vivid-metaphor shorthand ("soak", "load-bearing", etc.) — if a normal phrase says it, use that.
- One line per paragraph or bullet — don't hard-wrap markdown at a column width.
- In "How was this tested?", keep specific example query strings rather than generic placeholders, and link them inline on the descriptive phrase where there's a URL to hit, e.g. `[Articles sorted by relevance](http://localhost:3002/articles?sort=relevance)` (`yarn dev` runs the API on port 3002).
- In "Have we considered potential risks?", cover the risk and any mitigation as the template asks — but don't tack on a boilerplate conclusion like "no alarms needed". Whether alarms/monitoring are actually needed is a call for the human reviewer, not something to assert.
- A `> [!NOTE]` callout is a good place for a genuine open caveat you want a reviewer to weigh in on (e.g. "response shape isn't final, pending sign-off from digital-experience") — skip it if there isn't one.

### AI-assisted PRs

When an AI assistant drafts the PR description, on top of the above:

- If there's a genuinely non-obvious decision, alternative considered, or open question worth recording for a future debugging session, add a collapsed section at the end of the body:

  ```markdown
  <details>
  <summary>For AI / future debugging</summary>

  Whatever's actually non-obvious - why this approach over another one, an edge case deliberately left unhandled, an assumption made, a gotcha hit while implementing.

  </details>
  ```

  Skip this entirely for straightforward PRs — it's for genuine signal, not a checklist item to fill in every time. Don't duplicate what's already stated plainly above the fold.

- Commit messages can carry more of the "why" than the PR body does — humans rarely read them, but they're useful `git blame`/`git log` context for AI-assisted debugging later. This doesn't change the general git workflow guidance elsewhere (new commits rather than amending, etc.).
- Append `_Written by Claude Code._` (or the relevant tool's name) as a short italic line at the very end of the body, after any "For AI" section.
