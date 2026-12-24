// The slice of Tauri's global API Keel uses (`app.withGlobalTauri` is on).
// Absent in a plain browser, where `invoke.ts` falls back to the dev mock.
export {};

declare global {
  interface Window {
    __TAURI__?: {
      core: {
        invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown>;
      };
      /** Always there in the app; tests that fake `core` leave it out. */
      event?: {
        /** Calls `handler` on each event; resolves to the function that stops it. */
        listen(event: string, handler: () => void): Promise<() => void>;
      };
    };
  }
}
