/** Authoring contract shown in the How to use modal (and mirrored in `/readme/how-to-use`). */
export const HOW_TO_HREF = "/notes/readme/how-to-use";

export const HOW_TO_MARKDOWN = `# Notes vault — authoring contract

Paste this guide to Claude / Cursor when you want notes or import JSON prepared so they render here correctly.

---

## Mental model

| Thing | What it is |
| --- | --- |
| **Folder** | Title + children. No answer body. |
| **Question** | Leaf note: title + optional markdown body, tags, confidence, attachments. |
| **Path** | Auto from slugs, e.g. \`/readme/how-to-use\`. |

---

## Prose markdown (always bare)

Never wrap a whole doc in a fence.

- Paragraphs (blank line) · soft break = single newline
- **bold** \`**text**\` · *italic* \`*text*\` · \`inline code\`
- Links: \`[label](https://…)\` · \`[label](/notes/…)\` · \`[label](#frag)\`
- Quote: \`> line\` · lists: \`- item\` / \`1. item\` · headings \`#\`–\`######\`
- Rule: a line that is only \`---\` / \`***\` / \`___\`

### Tables

| Feature | Description |
| --- | --- |
| HTTP checks | Custom intervals |
| Keyword checks | Pass or fail on page text |

Pipe rows + \`| --- | --- |\` separator. Align \`:---\` / \`:---:\` / \`---:\`.

### Fenced code

\`\`\`ts
export const ok = true;
\`\`\`

Literal — markdown and \`:::\` inside do **not** run. Plain \`html\` fence = source only.

---

## Live HTML preview

\`\`\`html preview demo.html
<div class="box">hi</div>
\`\`\`

| Opener | Opens on |
| --- | --- |
| \`html preview demo.html\` | Preview |
| \`html preview split demo.html\` | Split |
| \`html preview code demo.html\` | Code |

Sandboxed: scripts ok, **no** network / CDNs / remote fonts. Inline CSS/JS only.

---

## Containers (\`:::\`)

Close every block with \`:::\` on its own line.

### Quiz

::: quiz Which is O(log n)?
- Linear search
+ Binary search
= It halves the range each step.
:::

\`+\` correct · \`-\` wrong · two \`+\` → checkboxes · \`=\` reason under Show answer.

### Details / callouts

::: details Deeper dive
Nested markdown works here.
:::

::: note Remember
The input has to be sorted.
:::

::: tip
Prefer tables over screenshots.
:::

::: warn
No secrets in exported note bodies.
:::

Kinds: \`note\` · \`tip\` · \`warn\` (optional title after the kind).

---

## Tags & confidence

| Feature | Values |
| --- | --- |
| Tags | Comma-separated; filter with \`tag:name\` |
| Confidence | \`unrated\` · \`again\` · \`shaky\` · \`good\` · \`solid\` (or 0–4) |

Filter chips: \`conf:<=2\` · \`is:solid\` · \`is:empty\` · \`is:untagged\` · \`has:code\` · \`is:never\`

---

## Import JSON

**Import** on vault root or inside a folder (paste or choose a \`.json\` file).

Limits: **5 000** nodes · **32** depth · body ≤ **200 k** chars · JSON ≤ **4 MB**.

### Shapes the importer accepts

| Shape | Top-level JSON | Who writes it |
| --- | --- | --- |
| **A. Nested outline** | \`[ … ]\` | Claude / you — usual choice |
| **B. Notes wrapper** | \`{ "notes": [ … ] }\` (\`version: 1\` optional) | Same tree, wrapped |
| **C. Vault export** | \`{ "format": "yatindora.notes.vault", "version": 1, "nodes": [ … ] }\` | **Export → JSON** round-trip |

### How outline nodes become folders vs questions

| You write | Becomes |
| --- | --- |
| Object **with** \`children\` (even \`[]\`) | **Folder** |
| Object **without** \`children\` | **Question** |
| Plain string | **Question** (title only, empty body) |
| Optional \`kind\": "FOLDER"\` / \`"QUESTION"\` | Override — usually omit; containment is enough |

### Outline fields (every field you can set)

| Field | Where | Rules |
| --- | --- | --- |
| \`title\` | folder + question | Required · ≤ 300 chars |
| \`children\` | folder | Array of notes. \`[]\` = empty folder. **Omit** on questions |
| \`body\` | **question only** | Markdown (full dialect below) · ≤ 200 k · folder + body is **refused** |
| \`tags\` | question | \`["graphs","dsa"]\` **or** \`"graphs, dsa"\` · lowercased · de-duped · each ≤ 64 |
| \`confidence\` | question | Words: \`unrated\` · \`again\` · \`shaky\` · \`good\` · \`solid\` · **or** ints \`0\`–\`4\` · unknown → unrated |
| \`kind\` | optional | \`"FOLDER"\` \\| \`"QUESTION"\` |

Array order is kept. Nest ≤ 32 deep.

---

### A1 — Flat list of title-only questions

\`\`\`json
[
  "When is BFS enough for shortest path?",
  "What is an idempotency key?",
  "Explain CAP vs PACELC"
]
\`\`\`

### A2 — Single question with body / tags / confidence

\`\`\`json
[
  {
    "title": "Dijkstra vs Bellman-Ford",
    "body": "Dijkstra assumes **non-negative** weights.\\n\\nBellman-Ford allows negatives and detects negative cycles.",
    "tags": ["graphs", "shortest-path"],
    "confidence": "good"
  }
]
\`\`\`

Tags as a string also works: \`"tags": "graphs, shortest-path"\`. Confidence as a number: \`"confidence": 3\`.

### A3 — Empty folder + nested tree (Claude’s usual emit)

\`\`\`json
[
  { "title": "DSA", "children": [
      { "title": "Graphs", "children": [
          {
            "title": "Dijkstra vs Bellman-Ford",
            "body": "Dijkstra assumes non-negative weights.",
            "tags": ["graphs"],
            "confidence": "good"
          },
          "When is BFS enough for shortest path?"
      ]},
      { "title": "Dynamic Programming", "children": [] }
  ]}
]
\`\`\`

### A4 — Question body with quiz + callout

\`\`\`json
[
  {
    "title": "Which of these is O(log n)?",
    "body": "::: quiz\\n- Linear search\\n+ Binary search\\n= It halves the range each step.\\n:::\\n\\n::: note Remember\\nThe input has to be sorted.\\n:::",
    "tags": ["complexity"],
    "confidence": "shaky"
  }
]
\`\`\`

### A5 — Body with details / tip / warn / table

\`\`\`json
[
  {
    "title": "Flexbox cross-axis cheatsheet",
    "body": "## Quick table\\n\\n| Axis | Property |\\n| --- | --- |\\n| Main | justify-content |\\n| Cross | align-items |\\n\\n---\\n\\n::: tip\\nOn a **grid** parent, place-items: center does both.\\n:::\\n\\n::: warn\\nDo not confuse align-items with align-content.\\n:::\\n\\n::: details Deeper dive\\nMore notes here.\\n:::",
    "tags": "css, layout",
    "confidence": 2
  }
]
\`\`\`

### A6 — Body with fenced code or live HTML preview

Inside \`body\`, write fences the same way as in the editor (open line → content → close line), with newlines as \`\\n\`:

- Source code: first fence line is a language tag (\`ts\`, \`prisma\`, \`sql\`, …)
- Live HTML: first fence line is \`html preview name.html\` (or \`html preview split name.html\` / \`html preview code name.html\`)
- Plain \`html\` fence = source only (does not run)

\`\`\`json
[
  {
    "title": "Centering demo",
    "body": "Offline sandbox — put an html preview fence here (inline CSS/JS only, no CDN).",
    "tags": ["html", "css"],
    "confidence": "again"
  }
]
\`\`\`

### A7 — Mixed root: folders + loose questions

\`\`\`json
[
  { "title": "System Design", "children": [
      { "title": "Idempotency keys", "body": "Client-generated key; server dedupes.", "tags": ["api"], "confidence": "solid" }
  ]},
  "What is a write-ahead log?",
  { "title": "Scratch", "children": [] }
]
\`\`\`

### B — Notes wrapper (same outline, wrapped)

\`\`\`json
{
  "version": 1,
  "notes": [
    { "title": "Interview", "children": [
        { "title": "Behavioral", "children": ["Tell me about a conflict", "A time you failed"] },
        { "title": "System design", "children": [] }
    ]}
  ]
}
\`\`\`

\`version\` is optional — \`{ "notes": [ … ] }\` alone is enough.

### C — Vault export (round-trip)

Paste any **Export → JSON** file. Shape:

\`\`\`json
{
  "format": "yatindora.notes.vault",
  "version": 1,
  "exportedAt": "2026-01-15T12:00:00.000Z",
  "count": 2,
  "nodes": [
    {
      "id": "folder1",
      "parentId": null,
      "kind": "FOLDER",
      "title": "DSA",
      "slug": "dsa",
      "path": "/dsa",
      "depth": 1,
      "sortOrder": 0,
      "body": "",
      "tags": [],
      "confidence": 0,
      "lastRevisedAt": null
    },
    {
      "id": "q1",
      "parentId": "folder1",
      "kind": "QUESTION",
      "title": "Dijkstra vs Bellman-Ford",
      "slug": "dijkstra-vs-bellman-ford",
      "path": "/dsa/dijkstra-vs-bellman-ford",
      "depth": 2,
      "sortOrder": 0,
      "body": "Dijkstra assumes non-negative weights.",
      "tags": ["graphs"],
      "confidence": 3,
      "lastRevisedAt": "2026-01-10T09:00:00.000Z"
    }
  ]
}
\`\`\`

Required on each node: \`id\`, \`parentId\` (or \`null\`), \`kind\`, \`title\`. Optional: \`slug\`, \`path\`, \`depth\`, \`sortOrder\`, \`body\`, \`tags\`, \`confidence\`, \`lastRevisedAt\`. Ids are \`[A-Za-z0-9_-]+\` ≤ 128.

Claude should prefer **A/B outlines** — vault export is for backups you already made.

### Dialog modes (after paste)

| Control | Meaning |
| --- | --- |
| **Import** | Fresh ids — never collides with what is already here |
| **Restore** | Keep file ids (only when vault is empty + shape is vault export) |
| **Use existing folders** | Merge into folders that already share the same name |
| **Always make new ones** | Land the file whole beside anything with the same name |

### Import don'ts

| Don't | Do |
| --- | --- |
| \`body\` on a folder | Questions only |
| Confidence word \`ok\` | \`shaky\` / \`good\` / \`solid\` (or 0–4) |
| Wrap markdown docs in a fence inside \`body\` | Bare markdown in \`body\` |
| Full HTML in a plain \`html\` fence | \`html preview name.html\` |
| > 5 000 nodes / depth > 32 / JSON > 4 MB | Split or flatten |
| Invent \`path\` / \`slug\` in outlines | Titles + nesting only — vault builds paths |

---

## AI brief

1. Docs / handovers → bare markdown (no outer fence).
2. HTML explainers → \`html preview name.html\` (offline, inline only).
3. Schemas / SQL / Prisma → language-tagged fence.
4. Matrices → pipe tables.
5. Self-checks → \`::: quiz\` with \`+\` / \`-\` / \`=\`.
6. Tips / warnings → \`::: tip\` / \`::: warn\` / \`::: note\`.
7. Long asides → \`::: details Title\`.
8. Bulk load → nested outline JSON for Import.
9. One question = one topic; folders for structure.
10. No secrets in bodies.

### Don't

| Don't | Do |
| --- | --- |
| Wrap markdown in a fence | Leave bare |
| Full HTML in plain \`html\` fence | \`html preview\` |
| Screenshot of a table | Pipe table |
| Unclosed \`:::\` | Close every container |
| \`body\` on a folder | Questions only |
| Confidence word \`ok\` | \`shaky\` / \`good\` / \`solid\` |
`;
