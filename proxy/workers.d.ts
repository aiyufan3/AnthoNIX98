/** The few parts of the Workers runtime this proxy uses. */
declare module 'cloudflare:workers' {
  export class DurableObject<Env = unknown> {
    protected readonly ctx: {
      readonly storage: {
        readonly sql: {
          exec<Row>(query: string, ...values: (string | number)[]): { toArray(): Row[] };
        };
      };
    };
    protected readonly env: Env;
    constructor(ctx: DurableObject['ctx'], env: Env);
  }
}
