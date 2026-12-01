// Lets `npm run functions:check` type-check the Edge Functions with plain tsc (no Deno install needed).
declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

declare module 'npm:web-push@3.6.7' {
  // deno-lint-ignore no-explicit-any
  const webpush: any;
  export default webpush;
}
