// Lets `npm run functions:check` type-check the Edge Functions with plain tsc (no Deno install needed).
declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};
