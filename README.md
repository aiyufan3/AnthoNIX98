# AnthoNIX98

**A Windows 98 desktop for your own website: a retro OS in the browser, with an AI persona assistant that answers questions about you.**

[![check](https://github.com/aiyufan3/AnthoNIX98/actions/workflows/check.yml/badge.svg)](https://github.com/aiyufan3/AnthoNIX98/actions/workflows/check.yml) [![Code: MIT](https://img.shields.io/badge/code-MIT-000080)](#licence)

[![A Windows 98 style desktop with a terminal and the assistant open](docs/screenshot.png)](#make-your-own-in-three-steps)

Static, written in TypeScript, with zero runtime dependencies. The code is [MIT](LICENSE). The names, logo, wallpaper and story [have their own terms](#the-artwork).

## Make your own in three steps

1. **Copy it.** Press **Use this template** → **Create a new repository** at the top of this page, and make it **Public**: free accounts can only publish public ones. A fork works too: open its **Actions** tab once and turn workflows on.
2. **Change one file.** Edit [`site.config.ts`](site.config.ts) right on GitHub: the name, and the facts the assistant may use.
3. **Publish it.** Go to **Settings → Pages** and set **Source** to **GitHub Actions**. Then open **Actions → pages → Run workflow**.

A few minutes later your desktop is at `https://<you>.github.io/<repository>/`, and links to it show a picture of your own desktop. Every later change to `main` publishes itself.

## What is in it

- **A real desktop.** Windows you can drag, resize, minimise and maximise; a taskbar, a Start menu, a selection box, icons that snap to a grid, and a right-click menu. On a phone each window fills the screen.
- **An AI persona assistant.** It answers from a list of facts you write, names its source, and says so when it does not know. It works with no server, and can use a model through your own proxy.
- **A weekly archive.** A job on GitHub reads the public repositories you name and finds what connects them by counting words. The assistant can tell visitors about each one by name. No model, no key, and the site shows when it last ran.
- **A terminal.** `DIR`, `CD`, `TYPE`, `START`, `ASK`, history and Tab completion.
- **A PRD writer.** It turns an idea into a short product document, offline or with a model.
- **Start-up and shut-down.** A BIOS screen, a wake word, a chime and a picture that collapses to a line.
- **Pixel icons and wallpaper drawn in code.** No image files to replace.
- **Keyboard and screen reader support**, and respect for reduced motion.

## Two ways to run the assistant

|                   | Pages only                    | Pages and a proxy                                   |
| ----------------- | ----------------------------- | --------------------------------------------------- |
| Answers come from | The facts in `site.config.ts` | A language model that is given your facts           |
| You need          | Nothing more                  | A free Cloudflare account and a model key           |
| Costs             | Nothing                       | What the model charges, up to a daily limit you set |
| Set-up            | Done                          | About ten minutes: [docs/proxy.md](docs/proxy.md)   |

If the proxy is down or the day's money is spent, the assistant goes back to the facts by itself.

```mermaid
flowchart LR
  config[site.config.ts] --> site[Static site on GitHub Pages]
  visitor([Visitor]) --> site
  site -- "no proxy, or it fails" --> facts[Answer from the facts]
  site -- question --> proxy[Your proxy on Cloudflare Workers]
  proxy -- "key and prompt stay here" --> model[Language model]
```

The site never needs a key or a prompt. Publishing stops if something shaped like a key, or any text from `proxy/`, turns up in it.

## Configuration

Everything is in [`site.config.ts`](site.config.ts):

| Setting                                | What it does                                                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `name`                                 | The name on the start-up screen and in the Start menu                                                                       |
| `title`, `description`                 | The browser tab, search results and shared links                                                                            |
| `startUp`, `chime`                     | Turn the start-up screen and the sound on or off                                                                            |
| `crawl`                                | Public repositories the weekly job reads. It keeps their name, description, language and last change. Empty means this one. |
| `assistant.title`, `names`, `greeting` | Who the assistant speaks about                                                                                              |
| `assistant.facts`                      | What it may say. The first fact is about the person in general.                                                             |
| `assistant.suggestions`                | The questions offered as buttons                                                                                            |
| `assistant.proxy`                      | The address of your proxy, or empty                                                                                         |

The whole file is sent to every visitor, so keep secrets out of it. The Anthony in it is an example with an invented life.

The fiction around the desktop is in [`story.config.ts`](story.config.ts). You may keep it [on a few conditions](#the-artwork), or write your own. To add a window, see [AGENTS.md](AGENTS.md#adding-a-window).

## Run it on your computer

Needs Node 22.18 or later.

```bash
npm ci
npm run dev
```

`npm run check` runs every check that CI runs. `npm run pictures` takes the screenshot above and the picture for shared links again, from your own desktop. Publishing does the second by itself.

## FAQ

**Can I skip the start-up screen?** Press any key, or link to your site with `?wake` at the end. To drop it for everyone, set `startUp: false`.

**Does it work on a phone?** Yes. One tap opens an icon and windows fill the screen.

**The weekly job has stopped?** GitHub turns schedules off after 60 days without activity in a repository, and a fork starts with them off. Open **Actions → weekly**, enable it, and press **Run workflow**.

**Is the assistant a chatbot?** Only if you connect a model. Otherwise it picks the fact that fits a question, and it will not make anything up.

**Is this made by Microsoft?** No. It is an independent tribute and is not connected with Microsoft. It contains none of their icons, sounds or code.

**Can I use it for my portfolio?** Yes, that is what it is for.

## Contributing

Bugs, ideas and pull requests are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

There are two sets of terms, one for the code and one for the artwork.

### The code

The code is under the [MIT License](LICENSE). Use it for anything, commercial work included. Two files are artwork written as code, and belong to the next section instead: `src/shell/wallpaper.ts`, which draws the wallpaper, and `story.config.ts`, which holds the story.

### The artwork

The AnthoNIX and AnthoNIX98 names, the logo, the wallpaper, the story text and the pictures of this site are **not** under the MIT License. All rights in them are reserved, with one permission:

> You may publish a copy of this template with its original wallpaper and story, and the pictures that show them, as long as the copy is **not commercial**, the wallpaper and story are **unchanged**, and the **credit stays**.

- **The rest of the site is yours to change.** "Unchanged" is only about the wallpaper and the story, not about the name, the facts or the code.
- **The credit** comes with every copy, in `LICENSE.TXT` on the desktop's own drive. If you remove the Terminal or that file, put this line where visitors can see it: _Wallpaper and story from [AnthoNIX98](https://github.com/aiyufan3/AnthoNIX98)._
- **For commercial use, or to change them,** put your own wallpaper and story in their place. Then the limits on them no longer concern you, and you can empty `CREDIT` in `src/terminal/files.ts`. If you replace only one of the two, keep the credit for the other.
- **The names and the logo.** Give your copy its own name. These are not part of the permission, except where the original story, its pictures or the credit contain them.
