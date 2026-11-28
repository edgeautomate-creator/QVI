# Content JSON format

One JSON file per page. `scripts/build.mjs` checks it and turns it into the page.

## Top level

| Field | Needed | Meaning |
|---|---|---|
| `title` | yes | Short name, e.g. "Water Cycle Test" |
| `grade` | yes | Whole number, e.g. `3` |
| `mode` | yes | `practice`, `test` (locked key), `climb`, `games` or `study` |
| `subject` | no | e.g. "Science" |
| `student` | no | Kid's name, prefilled on the page |
| `questions` | practice, test, climb | Array of questions (climb: exactly 20) |
| `extra` | climb | Round-2 pool, ~30 questions |
| `banks` | if any `bank` questions | `{ "A": ["word", ...] }` |
| `terms` | games, study | `[{ "term": "vapor", "clue": "Water as an invisible gas", "sentence": "Water as an invisible gas is called water ___." }]` (`sentence` is used by the word search; falls back to the clue) |
| `spelling` | no | `true` for spelling lists: word search shows the plain word list |
| `games` | no | Limit games: any of `wordsearch`, `crossword`, `match`, `scramble`, `memory` |
| `climb` | no | `{ "step": 4, "target": 100, "maxExtra": 30 }` (these are the defaults) |
| `study` | study | See below |

## Question

```json
{ "id": "q1", "type": "mc", "q": "Clouds are made of...", "choices": ["Cotton", "Tiny drops of water", "Smoke"], "answer": "Tiny drops of water", "explain": "Water vapor cools into tiny drops." }
{ "type": "bank", "bank": "A", "q": "Water falling from clouds is called ___.", "answer": "precipitation", "explain": "..." }
{ "type": "fill", "q": "The water cycle is powered by the ___.", "answer": "sun", "accept": ["the sun"], "explain": "..." }
```

- `id`: optional (auto `q1`, `q2`, ...), but set ids for climb so `extra[].of` can point at them.
- `mc`: `answer` must be exactly one of `choices`.
- `bank`: `answer` must be in `banks[bank]`.
- `fill`: graded ignoring capitals, accents and punctuation. Add variants to `accept`.
- `extra` items (climb only) take the same shape, plus optional `"of": "q7"` when it rewords round-1 question q7.

## Study

```json
"study": {
  "intro": "One or two sentences.",
  "sections": [{ "h": "Heading", "p": ["Paragraph", "Paragraph"], "bullets": ["optional"] }],
  "highlights": [{ "h": "Key idea", "text": "One line" }],
  "quick": [{ "q": "...", "choices": ["..."], "answer": "...", "explain": "..." }]
}
```

The page estimates reading time from word count (about 90 words a minute for grade 3 and below, 140 above).
