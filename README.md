# AnthoNIX98

A 1998-style desktop for the browser, with a configurable assistant. Static, written in TypeScript with no runtime dependencies.

> Early construction. The desktop, terminal, start-up, assistant and PRD writer work. The assistant answers from a list of facts, or through [your own proxy](docs/proxy.md) to a model.
>
> Add `?wake` to the address to go straight to the desktop.

## Run it

Needs Node 22.18 or later.

```bash
npm ci
npm run dev
```

`npm run check` runs every check that CI runs.

## Make it yours

Change [`site.config.ts`](site.config.ts). It holds the name, the assistant and every fact the assistant may use. The Anthony in it is an example with an invented life; put in whoever the site is about. All of that file is sent to visitors, so keep secrets out of it.

Then write your own [`story.config.ts`](story.config.ts).

## Licence

The code is under the [MIT License](LICENSE).

The AnthoNIX and AnthoNIX98 names, the logo, the wallpapers and the story text are not covered by that licence, and all rights in them are reserved. A fork is welcome to the code; please give it your own name, artwork and story.
