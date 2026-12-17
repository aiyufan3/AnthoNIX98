# AnthoNIX98

**A Windows 98 desktop for your own website: a retro OS in the browser, with an AI persona assistant that answers questions about you.**

**[▶ Open the live demo](https://rockaneroll.github.io/AnthoNIX98/)**

[![check](https://github.com/rockaneroll/AnthoNIX98/actions/workflows/check.yml/badge.svg)](https://github.com/rockaneroll/AnthoNIX98/actions/workflows/check.yml) [![Live demo](https://img.shields.io/badge/demo-live-008080)](https://rockaneroll.github.io/AnthoNIX98/) [![Code: MIT](https://img.shields.io/badge/code-MIT-000080)](#licence)

[![AnthoNIX98, a Windows 98 desktop in your browser, with the music player and the assistant open](public/social-preview.png)](https://rockaneroll.github.io/AnthoNIX98/)

<p align="center"><a href="https://rockaneroll.github.io/AnthoNIX98/"><img src="docs/phone.png" width="300" alt="The same desktop on a phone: the music window floats over the icons, with its own Minimise, Maximise and Close"></a></p>

Two things, done well: a desktop for the browser, and an assistant in it that speaks about you. Static, written in TypeScript, with zero runtime dependencies. The code is [MIT](#licence).

## Make your own in three steps

1. **Copy it.** Press **Use this template** → **Create a new repository** at the top of this page, and make it **Public**: free accounts can only publish public ones. A fork works too: open its **Actions** tab once and turn workflows on.
2. **Change one file.** Edit [`site.config.ts`](site.config.ts) right on GitHub: the name, and the facts the assistant may use. The name alone is enough to start.
3. **Publish it.** Go to **Settings → Pages** and set **Source** to **GitHub Actions**. Then open **Actions → pages → Run workflow**.

A few minutes later your desktop is at `https://<you>.github.io/<repository>/`, and links to it show a picture of your own desktop. Every later change to `main` publishes itself.

## What is in it

- **A real desktop.** Windows you can drag, resize, minimise and maximise; a taskbar, a Start menu, a selection box, icons that snap to a grid, and a right-click menu. A phone has the same windows: drag one by its title bar, size it from its corner, and tap Maximise, or the title bar twice, to fill the screen. On a phone held sideways, the music window opens filling the screen, with its keys and fields side by side.
- **An assistant with a persona.** It answers from a list of facts you write, names its source, and says so when it does not know. It runs in the visitor's browser with no server and no key, and it makes nothing up. Its [AI layer](#the-ai-layer) is where a model of your own plugs in.
- **Readable by AI agents.** The build writes `llms.txt`, the facts as you wrote them, so an agent can read them without asking anyone.
- **A music player.** Five songs from the story on a CD player laid out as in 1998: a green readout of the track and its time, Play, Pause and Stop over Previous Track, Skip Backwards, Skip Forwards and Next Track, read-only Artist and Title fields, a Track list, Volume with a Mute check box, the Disc, View, Options and Help menus, and a status bar with the total and the track's length. It shows only what the player reports, and dashes until it has; stopped, the time played is 00:00. The sound comes from YouTube's player, kept hidden under the deck, and nothing from YouTube loads until a visitor presses Play. Closing the window stops it. A hidden player goes against YouTube's terms for embedded players, which may stop it working at any time; a copy may want to show the player instead.
- **A weekly archive.** A job on GitHub reads the public repositories you name and finds what connects them by counting words. The assistant can tell visitors about each one by name. No model, no key, and the site shows when it last ran.
- **A terminal.** `DIR`, `CD`, `TYPE`, `START`, `ASK`, history and Tab completion.
- **Start-up and shut-down.** A BIOS screen, a wake word, a chime and a picture that collapses to a line.
- **Windows of your own.** One short file adds one, with no need to read the rest of the code: see [For developers](#for-developers).
- **Pixel icons and wallpaper drawn in letters.** Change them in a text editor, or use your own picture.
- **Keyboard and screen reader support**, and respect for reduced motion.

## How the assistant answers

```mermaid
flowchart LR
  config[site.config.ts] --> site[Static site on GitHub Pages]
  visitor([Visitor]) --> site
  agent([AI agent]) -- reads --> llms[llms.txt: the facts]
  site --> ai[The AI layer]
  ai -- "no answer source, or it fails" --> facts[Answer from the facts]
  ai -. "only a source you add" .-> yours[Your own server and model]
```

Everything runs in the visitor's browser: no server, no key and nothing to pay. The site never holds a key or a prompt, and publishing stops if something shaped like a key turns up in it.

## Configuration

Everything that makes a copy yours is in these files. An update never has a reason to touch them.

| File                                     | Holds                                                                                   |
| ---------------------------------------- | --------------------------------------------------------------------------------------- |
| [`site.config.ts`](site.config.ts)       | Name, texts, colours, wallpaper, the assistant and its facts                            |
| [`windows.config.ts`](windows.config.ts) | Which windows there are, and in which order                                             |
| [`story.config.ts`](story.config.ts)     | The start-up screen and the little fiction in the Story window                          |
| [`ai.config.ts`](ai.config.ts)           | Answer sources beyond the facts, such as a model behind a server of your own. None here |

The settings in `site.config.ts`:

| Setting                                | What it does                                                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `name`                                 | The name on the start-up screen and in the Start menu                                                                       |
| `title`, `description`                 | The browser tab, search results and shared links                                                                            |
| `icon`                                 | The picture on the Start button: the name of a built-in icon, or your own drawing                                           |
| `theme`                                | Colours to change, such as `{ desktop: '#3a6ea5' }`                                                                         |
| `wallpaper`                            | A plain colour, a pattern drawn in letters, or a picture in `public/`                                                       |
| `startUp`, `chime`                     | Turn the start-up screen and the sound on or off                                                                            |
| `crawl`                                | Public repositories the weekly job reads. It keeps their name, description, language and last change. Empty means this one. |
| `music`                                | The title of the music window, and its songs: title, artist and the YouTube video id of an upload by the artist or label    |
| `assistant.title`, `names`, `greeting` | Who the assistant speaks about                                                                                              |
| `assistant.facts`                      | What it may say. The first fact is about the person in general.                                                             |
| `assistant.suggestions`                | The questions offered as buttons                                                                                            |

These files are public and reach every visitor. Keys and prompts have no place in any of them, and the checks refuse a setting made for one. The Anthony in the example has an invented life, and the story is invented too.

A picture or sound that you add has to be listed with its origin, or the checks refuse it:

```bash
npm run asset -- public/sea.png "My own photo" "All rights reserved"
```

## For developers

Your own code goes into `windows/` and leans on one file, [`src/public.ts`](src/public.ts). What it exports is stable. Everything else in `src/` may change at any time, and the linter stops you from importing it by accident.

### Add a window

1. Make the file `windows/countdown.ts`:

   ```ts
   import { defineWindow, el } from '../src/public.ts';

   export const countdown = defineWindow({
     id: 'countdown',
     title: 'Countdown',
     icon: 'clock',
     size: { width: 320, height: 200 },
     mount(body, { signal, close }) {
       const left = el('p', { role: 'timer' });
       const show = () => {
         const newYear = new Date(new Date().getFullYear() + 1, 0, 1);
         const hours = Math.ceil((newYear.getTime() - Date.now()) / 3_600_000);
         left.textContent = `${hours} hours until the new year.`;
       };
       show();
       const timer = setInterval(show, 1000);
       signal.addEventListener('abort', () => clearInterval(timer));

       const done = el('button', { type: 'button', class: 'button' }, 'Close');
       done.addEventListener('click', close);
       body.append(el('div', { class: 'prose' }, el('h2', {}, 'Countdown'), left, done));
     },
   });
   ```

2. Add it to the list in `windows.config.ts`:

   ```ts
   import { builtIn, type WindowDefinition } from './src/public.ts';
   import { countdown } from './windows/countdown.ts';

   export const windows: readonly WindowDefinition[] = [
     countdown,
     builtIn.about,
     builtIn.terminal,
     builtIn.assistant,
     builtIn.controls,
     builtIn.archive,
     builtIn.story,
   ];
   ```

3. Look at it with `npm run dev`, which also names any mistake on the page. The shortcut, the Start menu item, the title bar, the taskbar button and the terminal command `START COUNTDOWN` are made for you.

### The interface

| In `defineWindow`             | What it is                                                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                          | Its own short name: lower-case letters, digits and dashes                                                                                                           |
| `title`, `size`               | The title bar, and the size it opens at                                                                                                                             |
| `icon`                        | One of these names: `book`, `cassette`, `clock`, `computer`, `drawers`, `floppy`, `power`, `sliders`, `speech`, `terminal`. Or `{ pixels }`, 16 lines of 16 letters |
| `openAtStart`                 | Open it with the desktop                                                                                                                                            |
| `opensFilled(area)`           | Given the size of the desktop, whether it opens maximised, as the music window does on a phone held sideways                                                        |
| `mount(body, context)`        | Fills the window each time it is opened                                                                                                                             |
| `context.signal`              | Aborted when the window closes. Give it to every listener on the page, timer and request                                                                            |
| `context.open(id)`, `close()` | Opens another window, or closes this one                                                                                                                            |
| `load` in place of `mount`    | For a large window: `load: () => import('./windows/big.ts')`, where that file exports `mount`. Its code is fetched when the window is first opened                  |

`src/public.ts` also gives you `el(tag, attributes, ...children)`, which builds an element and never reads markup; `copyButton(label, text)`; and `createGauge(label)`, a progress bar that gives back `{ element, set }`, where `set(40)` fills 40 percent.

For looks, use these classes: `prose`, `row`, `button`, `field`, `group`, `choice` and `well`. The Control Sampler window shows each of them. In a style sheet of your own, use the variables in [`src/styles/tokens.css`](src/styles/tokens.css), and your window follows the theme.

In a drawing, a dot is see-through and each letter is a colour: `k` black, `w` white, `g` light grey, `s` dark grey, `t` teal, `r` red, `b` blue, `n` green, `d` the deeper desktop colour.

### What is stable

| Stable                                                  | Internal                                        |
| ------------------------------------------------------- | ----------------------------------------------- |
| Everything `src/public.ts` exports                      | Every other module in `src/`                    |
| The settings in the four configuration files            | How they are read                               |
| The classes named above, and the names in `tokens.css`  | All other classes and the structure of the page |
| `llms.txt` and `archive.json`, as the build writes them | `scripts/` and the steps of the workflows       |

### The AI layer

What the assistant knows and how it answers lives in `src/ai/`, and the rest of the site reaches it only through `src/ai/index.ts`: lint refuses any other way in. It knows nothing of the page and opens no connection. It answers from the conversation and the facts in `site.config.ts`, and it is where you add more.

To let it ask something else, such as a language model, name an answer source in `ai.config.ts`:

```ts
import type { AnswerSource } from './src/public.ts';

const model: AnswerSource = {
  name: 'The model',
  async ask(turns, signal) {
    const response = await fetch('https://answers.example.com/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turns }),
      signal,
    });
    if (!response.ok) throw new Error(`The server said ${response.status}`);
    return response.json();
  },
};

export const sources: readonly AnswerSource[] = [model];
```

A source is given the conversation, which ends with the question. It gives back `{ text, sources }`, where `sources` names the facts the answer rests on, or nothing when it has no answer. Sources are asked in order. One that fails, is too slow or gives back something else is named under the answer, and the facts answer instead. A question about a repository the weekly job found, or "what did I ask?", never leaves the page.

A source runs in the visitor's browser, so it can hold no key. Point it at a server of your own, which keeps the key and the prompt, and give that server the same facts: `llms.txt` has them.

A copy made before this layer may have named a proxy in `site.config.ts`. It is no longer asked, and the build says so. The example above posts the same `{ turns }` to `/ask` that the proxy took, so an answer source can point at a proxy that is still running.

## Run it on your computer

Needs Node 22.18 or later.

```bash
npm ci
npm run dev
```

`npm run check` runs every check that CI runs. Run `npm run format` first, because it also looks at the layout of the code. `npm run pictures` takes the pictures above again from your own desktop: the first is also the picture for shared links, and publishing takes that one by itself.

## FAQ

**Can I skip the start-up screen?** Press any key, or link to your site with `?wake` at the end. To drop it for everyone, set `startUp: false`.

**Does it work on a phone?** Yes. One tap opens an icon, and a finger drags, sizes, minimises and maximises the windows as a mouse does. The music stops when the screen locks or another app comes to the front: the browser pauses a player that cannot be seen, and YouTube's terms do not allow one to play in the background.

**The weekly job has stopped?** GitHub turns schedules off after 60 days without activity in a repository, and a fork starts with them off. Open **Actions → weekly**, enable it, and press **Run workflow**.

**Is the assistant a chatbot?** Not by itself. It picks the fact that fits a question, and it will not make anything up. An answer source in `ai.config.ts` can bring in a model of your own.

**Can an AI agent read it?** Yes. `llms.txt`, at the root of your site, holds the facts the assistant answers from, as you wrote them. `archive.json` holds what the weekly job found.

**Is this made by Microsoft?** No. It is an independent tribute and is not connected with Microsoft. It contains none of their icons, sounds or code.

**What does YouTube learn?** Nothing, until a visitor presses Play. Then the song plays from `youtube-nocookie.com`, YouTube's player that sets no cookies until a video plays, and YouTube's own terms apply from there. The player is hidden under the deck and only its sound is heard, which goes against YouTube's terms for embedded players: they ask for a player that can be seen. YouTube may stop it working at any time, and on an iPhone a hidden player may not start at all. A copy may want to show the player instead. The window names YouTube only when a visitor presses Info. There is no spectrum: the sound stays inside YouTube's player, so anything that danced along would be made up.

**Can it speak my language?** Everything in the configuration files can, and so can the assistant. The desktop's own labels, such as Start and Close, are in English.

**Can I use it for my portfolio?** Yes, that is what it is for.

## Contributing

Bugs, ideas and pull requests are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

**The code is under the [MIT License](LICENSE)**, and so are the example wallpaper, icons, story and character that come with it. Use them for anything, commercial work included.

**The songs are not in this repository, and not under its licence.** The music window lists five songs and plays uploads by their artists or labels through YouTube's own player, hidden in the window, which YouTube's terms for embedded players do not allow; a copy may want to show the player instead. The recordings belong to their owners. A copy may keep the list or put in its own.

**The AnthoNIX and AnthoNIX98 names, the AnthoNIX logo, and the original AnthoNIX wallpaper and story are not.** All rights in them are reserved. The template does not use that artwork; it can still be seen in earlier versions in the history, and the MIT License does not cover it there either.

For a copy this means: give it your own name in `site.config.ts`, and use your own wallpaper, logo and story, or the neutral ones that are there. You can say that your site is made with AnthoNIX98, but not that it is AnthoNIX98.
