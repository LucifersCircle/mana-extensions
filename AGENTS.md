ALWAYS read the [Inkdex Contributing Guidelines] in full before planning, writing,
or changing any code. They are written for Paperback, but this repository follows them
for Mana, with the differences below. When existing code contradicts them, follow the
guidelines, not the existing code. If you cannot access them, STOP and tell the user
instead of guessing.

Differences for Mana:

- An extension lives in `src/sources/EXTENSION_NAME`, with its icon in `assets`.
  `index.ts` takes the place of both `pbconfig.ts` and `main.ts`. The other files are the
  same: `models.ts`, `network.ts`, `parsers.ts`, and `forms.ts` if there are any forms.
- ALWAYS use what `@mana-app/types` provides instead of writing it yourself. `HttpClient`
  already handles headers, rate limits, retries, timeouts, and Cloudflare challenges.
- `getCoverTransport` and `getPageTransport` return a client from `network.ts`. Do not track
  or restrict which images may be loaded.
- Set the `contentRating` of every title, and use `filterByRating` for lists.
- There are no automated tests. Run `npm run conformance` and `npm run bundle`, and ask the
  user to try the changes in the app. NEVER add test harnesses, live tests, or generated
  reports.

ALWAYS abide by the [Inkdex AI Tool Use Policy], with one exception: this is a
personal repository that does not contribute to Inkdex, so agents may write commit
messages, pull requests, and issues for this repository when the user asks.

NEVER list any agent, model, or tool (AI-powered or otherwise) as a co-author in a
commit message.

NEVER open or draft pull requests, issues, comments, or reviews for any [Inkdex]
repository, or for the `upstream` remote.

[Inkdex Contributing Guidelines]: https://raw.githubusercontent.com/inkdex/extensions/master/.github/CONTRIBUTING.md
[Inkdex AI Tool Use Policy]: https://raw.githubusercontent.com/inkdex/.github/master/AI_TOOL_POLICY.md
[Inkdex]: https://github.com/inkdex
