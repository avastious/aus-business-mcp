import { ABR_JSON_BASE_URL, CACHE_TTL_MS, REQUEST_TIMEOUT_MS } from "../config.js";
import { TtlCache } from "./cache.js";
import { AbrError, missingGuidError } from "./errors.js";
import { parseJsonp } from "./jsonp.js";
import { parseAbnDetails, parseMatchingNames } from "./parse.js";
import type { AbnRecord, NameMatch } from "./types.js";

export type FetchLike = (url: string, init: { signal: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

export interface AbrClientOptions {
  /** The ABR GUID. When undefined, every online call throws a missing_guid error. */
  guid: string | undefined;
  fetch?: FetchLike;
  timeoutMs?: number;
  cacheTtlMs?: number;
  baseUrl?: string;
  now?: () => number;
}

/** A lookup result plus when it was fetched from the ABR (cached results keep their original time). */
export interface Lookup<T> {
  data: T;
  retrievedAt: string;
  fromCache: boolean;
}

const CALLBACK = "callback";
export const MAX_SEARCH_RESULTS = 50;

/** Talks to the ABR JSON web services. Successful results are cached in memory. */
export class AbrClient {
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly baseUrl: string;
  private readonly cache: TtlCache<unknown>;
  private readonly now: () => number;

  constructor(private readonly options: AbrClientOptions) {
    this.fetchImpl = options.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
    this.baseUrl = options.baseUrl ?? ABR_JSON_BASE_URL;
    this.now = options.now ?? Date.now;
    this.cache = new TtlCache(options.cacheTtlMs ?? CACHE_TTL_MS, 1000, this.now);
  }

  get hasGuid(): boolean {
    return Boolean(this.options.guid);
  }

  /** Looks up an ABN (11 digits, already validated). */
  lookupAbn(abn: string): Promise<Lookup<AbnRecord>> {
    return this.cached(`abn:${abn}`, async () =>
      parseAbnDetails(await this.request("AbnDetails.aspx", { abn })),
    );
  }

  /** Looks up an ACN (9 digits, already validated) and returns the linked ABN record. */
  lookupAcn(acn: string): Promise<Lookup<AbnRecord>> {
    return this.cached(`acn:${acn}`, async () =>
      parseAbnDetails(await this.request("AcnDetails.aspx", { acn })),
    );
  }

  /** Searches business, trading and entity names. */
  searchNames(name: string, maxResults: number): Promise<Lookup<NameMatch[]>> {
    const max = Math.min(Math.max(1, Math.floor(maxResults)), MAX_SEARCH_RESULTS);
    const normalised = name.trim().replace(/\s+/g, " ");
    return this.cached(`name:${max}:${normalised.toLowerCase()}`, async () =>
      parseMatchingNames(
        await this.request("MatchingNames.aspx", { name: normalised, maxResults: String(max) }),
      ),
    );
  }

  private async cached<T>(key: string, load: () => Promise<T>): Promise<Lookup<T>> {
    const hit = this.cache.get(key) as Lookup<T> | undefined;
    if (hit !== undefined) return { ...hit, fromCache: true };
    const data = await load(); // errors are thrown and never cached
    const result: Lookup<T> = {
      data,
      retrievedAt: new Date(this.now()).toISOString(),
      fromCache: false,
    };
    this.cache.set(key, result);
    return result;
  }

  private async request(endpoint: string, params: Record<string, string>): Promise<unknown> {
    const guid = this.options.guid;
    if (!guid) throw missingGuidError();

    const query = new URLSearchParams({ ...params, callback: CALLBACK, guid });
    const url = `${this.baseUrl}${endpoint}?${query.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let text: string;
    try {
      const response = await this.fetchImpl(url, { signal: controller.signal });
      if (!response.ok) {
        throw new AbrError(
          "http",
          `The ABR returned HTTP ${response.status}. The service may be down; try again shortly.`,
        );
      }
      text = await response.text();
    } catch (err) {
      if (err instanceof AbrError) throw err;
      if (controller.signal.aborted) {
        throw new AbrError(
          "timeout",
          `The ABR did not respond within ${this.timeoutMs / 1000} seconds. It may be busy; try again shortly.`,
        );
      }
      // Deliberately omit the underlying message: it can include the request URL, which holds the GUID.
      throw new AbrError(
        "network",
        "Could not reach the ABR (abr.business.gov.au). Check the internet connection and try again.",
      );
    } finally {
      clearTimeout(timer);
    }

    return parseJsonp(text, CALLBACK);
  }
}
