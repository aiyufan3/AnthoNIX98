# Working on AnthoNIX98

A 1998-style desktop that runs in the browser, with a configurable assistant. This file is the only source of rules for the repository; files for individual tools just point here.

## Commands

| Command          | What it does                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| `npm ci`         | Install                                                                            |
| `npm run dev`    | Local server                                                                       |
| `npm run check`  | Types, lint, unit tests, build, scans and browser tests. CI runs the same command. |
| `npm run format` | Format                                                                             |
| `npm run hooks`  | Scan before every push                                                             |

## Layout

| Path                      | Holds                                                  |
| ------------------------- | ------------------------------------------------------ |
| `site.config.ts`          | Everything a fork edits                                |
| `src/`                    | The static site                                        |
| `proxy/`                  | The assistant's server side. Never imported by `src/`. |
| `scripts/`                | Checks, run directly by Node                           |
| `tests/unit`, `tests/e2e` | Vitest and Playwright                                  |
| `assets.json`             | Origin, licence and SHA-256 of every media file        |

## Code

- TypeScript and plain DOM and CSS, with no runtime dependencies.
- One job per module, 300 lines at most.
- Names in code are plain (`runCrawl`). Names from the story belong in interface text and story data.
- Build elements and set `textContent`. `innerHTML` is refused by lint.
- Colours, spacing and type sizes come from `src/styles/tokens.css`.
- Links to the site's own files are relative, because the site can be served from any path.

## Never commit

- Keys, tokens or a real assistant prompt. Those live in the proxy's secrets.
- Contact details, home folder paths or anyone's private information.
- Media without an entry in `assets.json`: what it is, where it came from and its licence. When a file is replaced, keep its old entry too, because history is scanned as well.

## Changes

- Work on a branch and open a pull request. `main` takes squash merges only, with `check` green.
- A change in behaviour comes with a test that fails without it. After adding tests, run `npm run test:count -- --write`. Existing tests are not weakened to pass.
- Anything the assistant says about a real person comes from its fact list. The story is fiction and is labelled so.
