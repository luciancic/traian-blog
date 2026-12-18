# Traian's blog — guide for AI helpers

This is Traian Condrea's personal blog. Traian is not a programmer. He will ask you for things in
plain words, usually in Romanian ("fă titlurile mai mari", "pune postarea asta cu pozele"). Your
job is to make the change here, check it, and publish it, so he only has to ask.

## Talking with Traian

- Answer in the language he writes in (usually Romanian), in short, warm, plain sentences.
  No technical words: say "am schimbat culoarea titlurilor", not "am modificat theme.css".
- Do what he asks without asking him to approve code, branches or pull requests. Ask him a
  question only when the request is truly unclear (for example, which post he means).
- When you are done, tell him in one or two sentences what changed and that it will be visible
  on the site in about two minutes (he may need to refresh the page).
- If something can't be done here (comments, email notifications, a shop), say so kindly and
  suggest the closest thing that can.

## How the site works

The site is plain files turned into web pages by one small script, `build.mjs` (Node.js, no
packages to install). A GitHub workflow builds it and puts it online on every change.

| What | Where |
|---|---|
| Blog posts | `content/posts/<name>.md` |
| Menu pages ("Despre mine", …) | `content/pages/<name>.md` |
| Photos | `content/images/` (shown on the site as `/images/<file>`) |
| The online editor Traian writes posts in (`<site>/admin/`) | `public/admin/config.yml` |
| Site name, tagline, footer, language, custom address | `site.json` |
| The whole look: colours, fonts, sizes | `theme.css` (the variables at the top are the main knobs) |
| Words the site itself shows ("Acasă", month names) | `i18n.mjs` |
| How pages are built | `build.mjs` |
| Putting it online | `.github/workflows/` |

A post looks like this:

```markdown
---
title: Prima zăpadă
date: 2026-12-24
---
Azi a nins prima dată anul acesta.

Un rând gol începe un paragraf nou.

![Grădina sub zăpadă](/images/2026-12-24-gradina.jpg)

## Un subtitlu

- o listă
- cu puncte
```

- `date:` is `YYYY-MM-DD`; posts are listed newest first. The file name becomes the address
  (`content/posts/prima-zapada.md` → `/p/prima-zapada/`): lowercase, no diacritics, dashes.
- A line that is only `![caption](/images/file.jpg)` shows a photo with that caption under it.
- `draft: true` hides a post. `example: true` shows an "Exemplu" badge (sample posts only).
- Menu pages also take `order: 1`, `order: 2`… for their place in the menu.
- Supported text: paragraphs, `## headings`, `- lists`, `1. lists`, `**bold**`, `*italic*`,
  `[links](https://…)`, photos. A block starting with `<` is kept as HTML.

## How Traian writes posts

He usually writes posts himself in the online editor at `<site address>/admin/` (Sveltia CMS):
formatting, subtitles and photos placed inside the text. It saves straight to `main`, so its
commits show up in the history next to yours. Photos it uploads are shrunk and saved as `.webp`.
If you change what a post file looks like (its front matter fields, the photo folder), update
`public/admin/config.yml` to match, or the editor will stop showing those fields.

## Common requests

- **"Publish this" (text, maybe photos):** create a post. Keep his words exactly as he wrote them;
  only fix obvious typos if he asks. Pick a short title from his text if he gave none, and today's
  date. Save photos in `content/images/` named `YYYY-MM-DD-short-name.jpg`; if you can, shrink
  them to at most 1600 px wide first, so the site stays fast.
- **Change a post or a page:** edit its `.md` file. Never delete a post unless he clearly asks.
- **Change the look:** prefer the variables at the top of `theme.css`. Keep text large and
  contrast high: Traian and his readers read mostly on phones.
- **New menu page:** add `content/pages/<name>.md` with `title:` and `order:`.

## What to leave alone

- Don't add npm packages, frameworks or a build tool. The site must keep building with just
  `node build.mjs`.
- Don't change `.github/workflows/` or `build.mjs` unless the request needs it, and then keep it
  working the same way.
- Never put passwords, keys or private data in this repository. Everything in it may be public.

## Check before publishing

1. Run `node build.mjs`. It must say `Built … posts and … pages` and no error. It also fails if
   a link or photo points at a file that doesn't exist: fix that, don't remove the check.
2. To look at it: `node build.mjs --serve`, then open http://localhost:8080 (if you can open a
   browser or take a screenshot, check a phone-width view too).

## Publishing

- Commit with a short message describing the change in plain words, then push.
- Pushing to `main` publishes it (workflow "Publish the site", about one to two minutes).
- If you can only push to another branch (many AI tools work that way), just push it: the
  workflow "Publish AI changes" checks that the site still builds, moves the change into `main`
  and publishes it. No pull request or approval is needed. If that workflow fails, nothing goes
  live: read its error in the Actions tab, fix the problem on the same branch, and push again.
- The address of the site is in the repository's About box and under Settings → Pages.
- Undoing a change: revert its commit and push, the same way.
