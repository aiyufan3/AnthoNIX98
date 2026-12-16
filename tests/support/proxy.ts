import { afterEach } from 'vitest';
import { ORIGIN, startProxy } from './worker.ts';

type Proxy = Awaited<ReturnType<typeof startProxy>>;
const running: Proxy[] = [];
export async function start(...args: Parameters<typeof startProxy>) {
  const proxy = await startProxy(...args);
  running.push(proxy);
  return proxy;
}
afterEach(async () => {
  await Promise.all(running.splice(0).map(({ stop }) => stop()));
});

export const good = { text: 'Tidebook is a tide table.', sources: ['Tidebook'] };
export const ask = (text = 'What is Tidebook?') => ({ turns: [{ role: 'user', text }] });

export const post = (
  proxy: Proxy,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
  visitor = '203.0.113.1',
) =>
  fetch(`${proxy.url}${path}`, {
    method: 'POST',
    headers: {
      origin: ORIGIN,
      'content-type': 'application/json',
      'cf-connecting-ip': visitor,
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
