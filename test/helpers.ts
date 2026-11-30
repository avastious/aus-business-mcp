import { vi } from "vitest";
import type { FetchLike } from "../src/abr/client.js";

export interface MockRoute {
  /** Matches the endpoint file name, e.g. "AbnDetails.aspx". */
  endpoint: string;
  body?: string;
  status?: number;
  /** Throw this instead of responding. */
  error?: Error;
  /** Never respond (until aborted). */
  hang?: boolean;
}

/** A fetch mock that never touches the network. Unmatched requests fail the test loudly. */
export function mockFetch(routes: MockRoute[]) {
  const fn = vi.fn<FetchLike>(async (url, init) => {
    const parsed = new URL(url);
    const endpoint = parsed.pathname.split("/").pop();
    const route = routes.find((r) => r.endpoint === endpoint);
    if (!route) throw new Error(`Unexpected request in test: ${parsed.pathname}`);
    if (route.hang) {
      return new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => {
          const err = new Error("This operation was aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }
    if (route.error) throw route.error;
    return {
      ok: (route.status ?? 200) < 400,
      status: route.status ?? 200,
      text: async () => route.body ?? "",
    };
  });
  return fn;
}
