import { DurableObject } from 'cloudflare:workers';
import { REQUESTS_PER_MINUTE } from './settings.ts';

const MINUTE = 60_000;

export type Verdict = 'ok' | 'rate' | 'budget';

/**
 * The one place that counts. There is a single instance in the world and it handles one call at a time, so requests
 * that arrive together cannot slip past a limit. Visitors' addresses are kept in memory for a minute and never stored.
 */
export class Limits extends DurableObject {
  private readonly visits = new Map<string, number[]>();

  constructor(ctx: DurableObject['ctx'], env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS spent (day TEXT PRIMARY KEY, amount INTEGER NOT NULL)',
    );
  }

  private spent(day: string): number {
    const rows = this.ctx.storage.sql.exec<{ amount: number }>(
      'SELECT amount FROM spent WHERE day = ?',
      day,
    );
    return rows.toArray()[0]?.amount ?? 0;
  }

  private add(day: string, amount: number) {
    this.ctx.storage.sql.exec(
      'INSERT INTO spent VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET amount = MAX(0, amount + excluded.amount)',
      day,
      amount,
    );
  }

  /** Sets aside the most a request could cost. What it did not use is given back by `settle`. */
  reserve(visitor: string, day: string, amount: number, limit: number): Verdict {
    const now = Date.now();
    for (const [other, times] of this.visits) {
      const recent = times.filter((time) => now - time < MINUTE);
      if (recent.length) this.visits.set(other, recent);
      else this.visits.delete(other);
    }
    const times = this.visits.get(visitor) ?? [];
    if (times.length >= REQUESTS_PER_MINUTE) return 'rate';
    this.visits.set(visitor, [...times, now]);

    // `limit` comes from a setting; one that is not a number allows nothing.
    if (!(this.spent(day) + amount <= limit)) return 'budget';
    this.add(day, amount);
    this.ctx.storage.sql.exec('DELETE FROM spent WHERE day < ?', day);
    return 'ok';
  }

  settle(day: string, reserved: number, used: number) {
    this.add(day, Math.ceil(used) - reserved);
  }
}
