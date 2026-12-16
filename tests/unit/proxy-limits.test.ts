import { expect, test, vi } from 'vitest';
import { cost, mostTokens } from '../../proxy/src/money.ts';
import { config as settings } from '../support/config/proxy.config.ts';
import { network, visitorName } from '../../proxy/src/visitor.ts';
import { ask, good, post, start } from '../support/proxy.ts';
import { completion, KEY } from '../support/worker.ts';

test('limits each visitor, even when the requests arrive together', async () => {
  const proxy = await start(() => completion(good));
  const all = await Promise.all(Array.from({ length: 12 }, () => post(proxy, '/ask', ask())));
  const statuses = all.map(({ status }) => status);
  expect(statuses.filter((status) => status === 200)).toHaveLength(settings.requestsPerMinute);
  expect(statuses.filter((status) => status === 429)).toHaveLength(12 - settings.requestsPerMinute);
  expect((await post(proxy, '/ask', ask(), {}, '203.0.113.2')).status).toBe(200);
});

test('never spends more than the daily limit, whatever arrives at once', async () => {
  let spent = 0;
  const charge = { in: 1500, out: 500 };
  const proxy = await start(
    async () => {
      spent += cost(charge.in, charge.out, settings.provider);
      await new Promise((resolve) => setTimeout(resolve, 50));
      return completion(good, charge.in, charge.out);
    },
    { DAILY_USD: '0.01' },
  );
  const round = (from: number) =>
    Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        post(proxy, '/ask', ask(), {}, `198.51.100.${from + i}`),
      ),
    );
  const statuses = [...(await round(0)), ...(await round(50)), ...(await round(100))].map(
    ({ status }) => status,
  );
  expect(spent).toBeLessThanOrEqual(10_000);
  // Room that was set aside and not used is given back, so most of the limit does get used.
  expect(spent).toBeGreaterThan(8_000);
  expect(new Set(statuses)).toEqual(new Set([200, 503]));
  const refused = await post(proxy, '/ask', ask(), {}, '198.51.100.200');
  expect(await refused.json()).toEqual({ error: 'budget' });
});

test('a limit that is missing or not a number allows nothing', async () => {
  const model = vi.fn(() => completion(good));
  for (const DAILY_USD of ['', 'lots', '0', '-1', 'Infinity', undefined]) {
    const proxy = await start(model, { DAILY_USD });
    expect((await post(proxy, '/ask', ask())).status, String(DAILY_USD)).toBe(503);
  }
  expect(model).not.toHaveBeenCalled();
});

test('a reservation is never less than the real cost', () => {
  expect(cost(1_000_000, 0, { dollarsIn: 0.3, dollarsOut: 1.2 })).toBe(300_000);
  expect(mostTokens('潮汐')).toBe(6);
});

test('a cost that is unknown or makes no sense counts in full', async () => {
  const usages = [
    undefined,
    { prompt_tokens: -1_000_000, completion_tokens: 0 },
    { prompt_tokens: 'few', completion_tokens: 1 },
    { prompt_tokens: 1.5, completion_tokens: 1 },
  ];
  for (const usage of usages) {
    const model = vi.fn(() =>
      Response.json({ choices: [{ message: { content: JSON.stringify(good) } }], usage }),
    );
    const proxy = await start(model, { DAILY_USD: '0.01' });
    for (let i = 0; i < 20; i++) await post(proxy, '/ask', ask(), {}, `198.51.100.${i}`);
    expect(model.mock.calls.length, JSON.stringify(usage)).toBeGreaterThan(0);
    expect(model.mock.calls.length, JSON.stringify(usage)).toBeLessThan(10);
  }
  const failing = vi.fn(() => new Response('busy', { status: 500 }));
  const proxy = await start(failing, { DAILY_USD: '0.01' });
  for (let i = 0; i < 20; i++) await post(proxy, '/ask', ask(), {}, `198.51.100.${i}`);
  expect(failing.mock.calls.length).toBeLessThan(10);
});

test('one IPv6 home is one visitor, and nobody can be recognised', async () => {
  expect(network('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2');
  expect(network('2001:0DB8:1:2::9')).toBe('2001:db8:1:2');
  expect(network('2001:db8::1')).toBe('2001:db8:0:0');
  expect(network('203.0.113.9')).toBe('203.0.113.9');
  expect(network('::ffff:203.0.113.9')).toBe('203.0.113.9');
  const name = await visitorName('203.0.113.9', '2026-12-15', KEY);
  expect(name).toMatch(/^[0-9a-f]{32}$/);
  expect(await visitorName('203.0.113.9', '2026-12-16', KEY)).not.toBe(name);
  expect(await visitorName('203.0.113.9', '2026-12-15', 'another')).not.toBe(name);
});

test('limits outlive an idle spell, which wipes the memory of the one that counts', async () => {
  const proxy = await start(() => completion(good));
  const burst = async () =>
    (await Promise.all(Array.from({ length: 7 }, () => post(proxy, '/ask', ask())))).filter(
      ({ status }) => status === 200,
    ).length;
  expect(await burst()).toBe(settings.requestsPerMinute);
  await new Promise((resolve) => setTimeout(resolve, 15_000));
  expect(await burst()).toBe(0);
});
