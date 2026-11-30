import { afterEach, describe, expect, it, vi } from "vitest";
import { AbrError } from "../src/abr/errors.js";
import { parseJsonp } from "../src/abr/jsonp.js";
import { OBSERVED_ABN_INVALID, OBSERVED_NAMES_EMPTY } from "./fixtures.js";

describe("parseJsonp", () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>).__pwned;
  });

  it("parses the real ABR wrapper", () => {
    expect(parseJsonp(OBSERVED_ABN_INVALID, "callback")).toMatchObject({
      Abn: "",
      Gst: null,
      BusinessName: [],
      Message: "Search text is not a valid ABN or ACN",
    });
    expect(parseJsonp(OBSERVED_NAMES_EMPTY)).toEqual({
      Message: "No name search criteria entered",
      Names: [],
    });
  });

  it("tolerates whitespace, a trailing semicolon, newlines and a BOM", () => {
    expect(parseJsonp('﻿  callback (\n{"a":1}\n) ;\n')).toEqual({ a: 1 });
  });

  it("keeps parentheses that are inside strings", () => {
    expect(parseJsonp('callback({"Name":"SMITH (NSW) PTY LTD"})')).toEqual({
      Name: "SMITH (NSW) PTY LTD",
    });
  });

  it("accepts plain JSON without a wrapper", () => {
    expect(parseJsonp('{"Message":""}')).toEqual({ Message: "" });
  });

  it("rejects a different callback name when one is expected", () => {
    expect(() => parseJsonp('other({"a":1})', "callback")).toThrow(AbrError);
  });

  it("rejects HTML error pages", () => {
    expect(() => parseJsonp("<html><body>Service unavailable</body></html>")).toThrow(
      /not JSONP or JSON/,
    );
  });

  it("rejects payloads that are not JSON", () => {
    expect(() => parseJsonp("callback({a:1})")).toThrow(/not valid JSON/);
    expect(() => parseJsonp("callback()")).toThrow(AbrError);
  });

  it("never executes code in the response", () => {
    const evalSpy = vi.spyOn(globalThis, "eval");
    const attacks = [
      'callback((globalThis.__pwned = true, {"a":1}))',
      'callback({"a":1}); globalThis.__pwned = true; x(',
      'globalThis.__pwned=true;callback({"a":1})',
      'callback({"a":1});globalThis.__pwned=true',
      'alert(1)//callback({"a":1})',
    ];
    for (const attack of attacks) {
      expect(() => parseJsonp(attack, "callback")).toThrow(AbrError);
    }
    expect((globalThis as Record<string, unknown>).__pwned).toBeUndefined();
    expect(evalSpy).not.toHaveBeenCalled();
    evalSpy.mockRestore();
  });
});
