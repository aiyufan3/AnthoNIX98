import { DurableObject } from 'cloudflare:workers';
import { REQUESTS_PER_MINUTE } from './settings.ts';

const MINUTE = 60_000;

export type Verdict = 'ok' | 'rate' | 'budget';

/**
 * The one place that counts. There is a single instance in the world and it handles one call at a time, so requests
 * that arrive together cannot slip past a limit. Both counts are stored, because an idle instance loses its memory.
 * It is given a name for each visitor, never an address (see visitor.ts), and drops it after a minute.
 */
export class Limits extends DurableObject {
  constructor(ctx: DurableObject['ctx'], env: unknown) {
    super(ctx, env);
    this.run('CREATE TABLE IF NOT EXISTS spent (day TEXT PRIMARY KEY, amount INTEGER NOT NULL)');
    this.run('CREATE TABLE IF NOT EXISTS visits (visitor TEXT NOT NULL, at INTEGER NOT NULL)');
    // Without these every request would read every visit, and use up the free plan's reads.
    this.run('CREATE INDEX IF NOT EXISTS visits_by_visitor ON visits (visitor)');
    this.run('CREATE INDEX IF NOT EXISTS visits_by_time ON visits (at)');
  }

  private run<Row>(query: string, ...values: (string | number)[]): Row[] {
    return this.ctx.storage.sql.exec<Row>(query, ...values).toArray();
  }

  private add(day: string, amount: number) {
    this.run(
      'INSERT INTO spent VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET amount = MAX(0, amount + excluded.amount)',
      day,
      amount,
    );
  }

  /** Sets aside the most a request could cost. What it did not use is given back by `settle`. */
  reserve(visitor: string, day: string, amount: number, limit: number): Verdict {
    const now = Date.now();
    this.run('DELETE FROM visits WHERE at <= ?', now - MINUTE);
    const [visits] = this.run<{ n: number }>(
      'SELECT COUNT(*) AS n FROM visits WHERE visitor = ?',
      visitor,
    );
    if ((visits?.n ?? 0) >= REQUESTS_PER_MINUTE) return 'rate';

    const [spent] = this.run<{ amount: number }>('SELECT amount FROM spent WHERE day = ?', day);
    // A limit that is not a plain amount allows nothing.
    if (!Number.isFinite(limit) || !((spent?.amount ?? 0) + amount <= limit)) return 'budget';
    this.run('INSERT INTO visits VALUES (?, ?)', visitor, now);
    this.add(day, amount);
    // Yesterday stays: a request from just before midnight may still be settled.
    this.run("DELETE FROM spent WHERE day < date(?, '-1 day')", day);
    return 'ok';
  }

  settle(day: string, reserved: number, used: number) {
    this.add(day, Math.ceil(used) - reserved);
  }
}
