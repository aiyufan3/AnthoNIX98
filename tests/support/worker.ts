import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { build } from 'vite';
import { example } from './example.ts';

export const ORIGIN = 'https://site.example';
export const KEY = 'test-key-for-the-fake-model';

/** One request the fake model received. */
export interface Sent {
  readonly url: string;
  readonly authorization: string | null;
  readonly body: {
    readonly model: string;
    readonly max_tokens: number;
    readonly messages: readonly { readonly role: string; readonly content: string }[];
  };
}

type Model = (sent: Sent) => Response | Promise<Response>;

/** What the provider sends back for a message, with what it counted. */
export const completion = (content: unknown, tokensIn = 1000, tokensOut = 100) =>
  Response.json({
    choices: [
      { message: { content: typeof content === 'string' ? content : JSON.stringify(content) } },
    ],
    usage: { prompt_tokens: tokensIn, completion_tokens: tokensOut },
  });

let bundled: string | undefined;
async function bundle(): Promise<string> {
  if (bundled) return bundled;
  const outDir = mkdtempSync(join(tmpdir(), 'worker-'));
  await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      {
        name: 'use-example',
        enforce: 'pre',
        resolveId: (source) =>
          source === '../proxy.config.ts'
            ? resolve('tests/support/config/proxy.config.ts')
            : undefined,
      },
    ],
    build: {
      outDir,
      minify: false,
      lib: { entry: resolve('proxy/src/worker.ts'), formats: ['es'], fileName: () => 'worker.js' },
      rollupOptions: { external: ['cloudflare:workers'] },
    },
  });
  bundled = readFileSync(join(outDir, 'worker.js'), 'utf8');
  rmSync(outDir, { recursive: true });
  return bundled;
}

/** The proxy in the real Workers runtime, with a fake model in place of the internet. */
export async function startProxy(
  model: Model,
  settings: Record<string, string | undefined> = {},
  options: { port?: number; logs?: string[] } = {},
) {
  const { API_KEY = KEY, ...others } = settings;
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      host: '127.0.0.1',
      port: options.port ?? 0,
      modules: true,
      script: await bundle(),
      compatibilityDate: '2026-12-01',
      durableObjects: { LIMITS: { className: 'Limits', useSQLite: true } },
      // A setting given as undefined is left out.
      bindings: JSON.parse(
        JSON.stringify({
          ALLOWED_ORIGINS: `${ORIGIN}, http://localhost:5173`,
          DAILY_USD: '0.50',
          FACTS: JSON.stringify(example.facts),
          ...(API_KEY && { API_KEY }),
          ...others,
        }),
      ),
      handleStructuredLogs: ({ message }) => void options.logs?.push(message),
      outboundService: async (request) => {
        const sent = {
          url: request.url,
          authorization: request.headers.get('authorization'),
          body: (await request.json()) as Sent['body'],
        };
        const response = await model(sent);
        return response as never;
      },
    }),
  );
  const url = await worker.ready;
  return { url: url.origin, stop: () => worker.dispose() };
}
