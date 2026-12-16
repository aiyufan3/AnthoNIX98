# Connect the assistant to a model

Without a proxy the assistant answers from the facts in `site.config.ts`, and nothing here is needed. With one, questions go to a small [Cloudflare Worker](https://developers.cloudflare.com/workers/) that you run, and it asks the model. The free plan is enough.

The site never holds the key or the prompt. Both stay in the worker.

## Set it up

You need a free Cloudflare account and a key from a model provider. [DeepSeek](https://platform.deepseek.com/) is set up already; for another one, see [below](#another-provider). Use a new key, put only a little money on the account, and leave automatic top-up off: that is the last line of defence.

1. In [`proxy/wrangler.jsonc`](../proxy/wrangler.jsonc), set `ALLOWED_ORIGINS` to the address of your site, such as `https://you.github.io`. Leave out any path. Set `DAILY_USD` to the most you want to spend in a day.

2. Sign in and deploy. It prints the address of your proxy, which ends in `workers.dev`.

   ```bash
   npx wrangler login
   npm run proxy:deploy
   ```

3. Give it the key. The command asks for it, so it never lands in your shell history.

   ```bash
   npx wrangler secret put API_KEY --config proxy/wrangler.jsonc
   ```

4. Put the address in `site.config.ts` as `proxy`, and publish the site. Ask the assistant something: an answer from the model no longer says that the model could not be reached.

## Your own voice and facts

By default the proxy uses a short prompt about the first of the `names` and the facts in `site.config.ts`. These optional secrets replace them, and are set the same way as the key. Each holds up to 5 KB.

| Secret                        | Holds                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `PROMPT`                      | Who the assistant is and how it speaks. The rules about facts and fiction are always added. |
| `FACTS`, `FACTS_2`, `FACTS_3` | Lists such as `[{"title": "Work", "text": "…"}]`                                            |

A visitor can get the assistant to repeat any fact it knows, so list only what may be public.

## What keeps the bill small

- Only the sites in `ALLOWED_ORIGINS` are answered. This stops other websites. A script can fake the header, so the limits below are what really protects you.
- Each visitor gets 6 requests a minute. The worker counts them under a scrambled name that changes daily, never an address.
- The model, the length of an answer and every other setting are fixed in [`proxy/proxy.config.ts`](../proxy/proxy.config.ts). A request cannot change them.
- Before each request the most it could cost is set aside, in one counter for the whole world. When the day's money is gone, the proxy says no until midnight UTC and the site answers from its facts.
- If `DAILY_USD` is missing or is not a number, nothing is spent.

The worker's log holds the kind of a failure, never a question, an answer, an address or a key.

## Another provider

Any provider works that has a chat completions interface like OpenAI's: it takes `messages` and `max_tokens` with a bearer key, can answer in JSON mode, and says in `usage` how many tokens it counted. In [`proxy/proxy.config.ts`](../proxy/proxy.config.ts), set:

| Setting                   | What it is                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `url`, `model`            | The full address, ending in `/chat/completions`, and the model's name there                               |
| `dollarsIn`, `dollarsOut` | The dearest price for a million tokens, in and out. With a price too low, the daily limit comes too late. |
| `extra`                   | Anything else this provider wants in the request. Make it `{}` when there is nothing.                     |

Then deploy again, and give `API_KEY` the key of the new provider. The key is never written in a file.

## Try it on your computer

Copy `proxy/.dev.vars.example` to `proxy/.dev.vars`, which git ignores, and put the key in it. The copy also lets your own computer ask. Then, in two terminals:

```bash
npm run proxy:dev
```

```bash
VITE_ASSISTANT_PROXY=http://localhost:8787 npm run dev
```
