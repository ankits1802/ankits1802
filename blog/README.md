# Writing

Every Markdown file in this folder becomes a post on [ankits1802.github.io/ankits1802/blog](https://ankits1802.github.io/ankits1802/blog/). The newest three also appear on the home page.

## Publish a post

1. Copy [`_template.md`](_template.md) to a new file named `YYYY-MM-DD-short-title.md`, for example `2027-01-05-agents-in-production.md`. On github.com: **Add file → Create new file** in this folder.
2. Fill in the front matter and write the post in Markdown.
3. Commit to `main`. The site rebuilds and the post is live in about a minute.

| Field | Required | What it does |
|---|---|---|
| `title` | yes | The post's title |
| `date` | no | `2027-01-05`; taken from the file name when missing |
| `summary` | no | One or two sentences for the cards, the feed and link previews |
| `tags` | no | `[agents, retrieval]` |
| `cover` | no | `images/cover.jpg`, shown under the title and in link previews |
| `draft` | no | `true` keeps the post off the site |
| `slug` | no | The address; taken from the file name when missing |

Images go in [`images/`](images/) and are referenced as `images/name.jpg`. A title after the address, `![Alt](images/a.jpg "Caption")`, becomes a caption. Code blocks are highlighted when you name the language after the opening fence.

Files whose names start with `_`, and this README, are never published.
