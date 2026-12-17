# Working on AnthoNIX98

A 1998-style desktop that runs in the browser, with a configurable assistant. This file is the only source of rules for the repository; files for individual tools just point here.

## Commands

| Command          | What it does                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------ |
| `npm ci`         | Install                                                                                    |
| `npm run dev`    | Local server                                                                               |
| `npm run check`  | Types, lint, styles, unit tests, build, scans and browser tests. CI runs the same command. |
| `npm run format` | Format                                                                                     |
| `npm run hooks`  | Scan before every push                                                                     |

## Layout

| Path                      | Holds                                                      |
| ------------------------- | ---------------------------------------------------------- |
| `site.config.ts`          | Name, texts, theme, wallpaper, the assistant and its facts |
| `windows.config.ts`       | The list of windows                                        |
| `story.config.ts`         | The start-up text, the example story and its files         |
| `ai.config.ts`            | Answer sources beyond the facts. None here.                |
| `windows/`                | Windows a copy writes itself. Empty here.                  |
| `src/public.ts`           | The stable interface                                       |
| `src/`                    | The static site. Internal, apart from `src/public.ts`.     |
| `scripts/`                | Checks, run directly by Node                               |
| `tests/unit`, `tests/e2e` | Vitest and Playwright                                      |
| `assets.json`             | Origin, licence and SHA-256 of every media file            |

## Stable and internal

- **Stable:** what `src/public.ts` exports, the settings in the four configuration files, the classes `prose`, `row`, `button`, `field`, `group`, `choice` and `well`, the variable names in `src/styles/tokens.css`, and what the build writes to `llms.txt`. Change these only by adding to them. Anything else needs a word in the pull request about what a copy has to do.
- **Internal:** everything else. Move it freely.
- Keep the core small. A new window, look or persona goes through configuration and `defineWindow`. When that is not enough, widen `src/public.ts` by the least that helps, with a test and a line in `README.md`.
- Configuration files and `windows/` import from `src/public.ts` only. The linter checks it.
- No configuration has a field for a key or a prompt: all of it reaches every visitor. A key belongs on a server of your own.

## Adding a window

`README.md` has the interface and a whole example under "For developers". A window that comes with the desktop lives in `src/apps/` and is listed in `builtIn`; it uses `load`, so its code is fetched when it is opened.

Window order and position live in `src/shell/windows.ts`, which never touches the page. Icons are 16 by 16 letter grids in `src/icons/pixel.ts`. Shared controls are in `src/styles/controls.css`, and the Control Sampler window shows them all.

The browser tests run on the example site in `tests/support/config`, so they hold whatever a copy changes. `site.published.spec.ts` opens every window of the real one.

## Modules

The site is one build with clear inner borders. Each folder in `src/` has one job:

| Folder                                 | Job                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| `src/shell/`                           | The desktop: windows, taskbar, Start menu, icons, wallpaper                     |
| `src/apps/`                            | The windows that come with it, each loaded when first opened                    |
| `src/ai/`                              | The AI layer: facts, conversation and answer sources. Knows nothing of the page |
| `src/archive/`                         | Reading and drawing what the weekly job found                                   |
| `src/music/`                           | The music window's player, deck and words                                       |
| `src/terminal/`                        | The terminal's commands, which never touch the page                             |
| `src/session/`                         | Start-up and shut-down                                                          |
| `src/ui/`, `src/icons/`, `src/styles/` | Shared elements, pixel icons and styles                                         |

## The AI layer

- Everything else uses `src/ai/` through `src/ai/index.ts` only, also with `import()`. Inside, it imports only its own files, `site.config.ts`, `ai.config.ts` and the archive's types, loads nothing while it runs, and never touches the page, the network or storage. Lint checks all of it; it is a border for honest work, not a sandbox.
- It answers from the conversation and the facts in `site.config.ts`, with no network. The answer sources in `ai.config.ts` are asked first, in order. A failure falls back to the facts, and the page names the source.
- A question about a repository the weekly job found, or about the conversation itself, never goes to a source.
- The build writes `llms.txt` from the facts, with `scripts/lib/llms.ts`, for AI agents to read.

## The weekly job

- `scripts/crawl.ts` reads public repositories, `src/archive/digest.ts` finds terms and links, and the Archive window shows the result. The same input always gives the same output.
- The result is published with the site as `archive.json` and read back from there the next time. `scripts/published.ts` does that, and stops the run when it cannot reach what is online. The archive is never committed: the file in `public/` is an empty one.
- `publish.yml` holds the steps for both `pages.yml` and `weekly.yml`. Each job names its own permissions, and none can write to the repository.

## Code

- TypeScript and plain DOM and CSS, with no runtime dependencies.
- One job per module, 300 lines at most.
- Names in code are plain (`runCrawl`). Names from the story belong in interface text and story data.
- Build elements and set `textContent`. `innerHTML` is refused by lint.
- Colours, spacing and type sizes come from `src/styles/tokens.css`. `npm run styles` refuses undefined and unused variables.
- Links to the site's own files are relative, because the site can be served from any path.

## Never commit

- Keys, tokens or a real assistant prompt. They belong on a server of your own, never in this repository.
- Contact details, home folder paths or anyone's private information.
- Media without an entry in `assets.json`: what it is, where it came from and its licence. When a file is replaced, keep its old entry too, because history is scanned as well.

## Changes

- Work on a branch and open a pull request. `main` takes squash merges only, with `check` green.
- A change in behaviour comes with a test that fails without it. After adding tests, run `npm run check`, then `npm run test:count -- --write`. Existing tests are not weakened to pass. When a feature is removed, name it and its tests under `removed` in `tests/count.json`.
- Anything the assistant says about a real person comes from its fact list. The story is fiction and is labelled so.
