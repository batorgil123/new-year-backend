# Games data model (MongoDB)

GAMES_SPEC §5 describes Postgres tables with Row Level Security. The games run on the
existing NestJS + MongoDB backend instead, so the spec maps like this:

| Spec (Postgres) | Here (MongoDB) | Uniqueness |
|---|---|---|
| `profiles` | existing `users` collection, plus `department`, `isOrganizer`, `isTest`, `disqualified`, `createdAt` | `email`, `id` |
| `daily_logins` | `daily_logins` | `(userId, day)` |
| `attempts` | `attempts` | `(userId, day)`: one attempt per player per day |
| `trivia_questions` | `trivia_questions` (`answerIndex` is `select: false`) | `(day, position)` |
| `trivia_answers` | `trivia_answers` (+ `optionOrder`, the per-player shuffle) | `(attemptId, position)` |
| `puzzles` | `puzzles` (`solution` is `select: false`) | `day` |

Schemas: `src/games/game.schemas.ts`. Schedule: `src/games/config/schedule.ts`. Full spec: `docs/GAMES_SPEC.md`.

## Instead of Row Level Security

- The browser never connects to MongoDB. Every read and write goes through the API, which
  checks the signed-in player and returns only that player's rows.
- `trivia_questions.answerIndex` and `puzzles.solution` are excluded from queries by default;
  code has to ask for them explicitly (`+answerIndex`, `+solution`) and must never return them
  before the player has answered.
- The leaderboard endpoint (step 4) returns only display name, department, points, rank and
  prize. Never emails.

## Days

All `day` fields are Ulaanbaatar dates as `YYYY-MM-DD` strings, so the unique indexes
match the spec's "one per day" rule without timezone maths in queries.

## Content

See `content/README.md`. Real content files (`content/*.json`) are git-ignored because they
hold the answers; only `content/sample/` is committed.
