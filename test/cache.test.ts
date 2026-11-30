import { describe, expect, it } from "vitest";
import { TtlCache } from "../src/abr/cache.js";

describe("TtlCache", () => {
  it("returns values until they expire", () => {
    let now = 0;
    const cache = new TtlCache<string>(1000, 10, () => now);
    cache.set("a", "one");
    now = 999;
    expect(cache.get("a")).toBe("one");
    now = 1000;
    expect(cache.get("a")).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it("evicts the oldest entry when full", () => {
    const cache = new TtlCache<number>(1000, 2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBe(2);
    expect(cache.get("c")).toBe(3);
  });

  it("refreshes the expiry when a key is set again", () => {
    let now = 0;
    const cache = new TtlCache<string>(1000, 10, () => now);
    cache.set("a", "one");
    now = 800;
    cache.set("a", "two");
    now = 1500;
    expect(cache.get("a")).toBe("two");
  });

  it("clears", () => {
    const cache = new TtlCache<string>(1000);
    cache.set("a", "one");
    cache.clear();
    expect(cache.get("a")).toBeUndefined();
  });
});
