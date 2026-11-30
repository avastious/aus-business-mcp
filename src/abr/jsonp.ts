import { AbrError } from "./errors.js";

/**
 * Matches `callbackName( ... )` with an optional trailing semicolon. The callback name must be a
 * plain JavaScript identifier path, so nothing else (no code) can sit outside the parentheses.
 */
const JSONP_PATTERN = /^\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\(([\s\S]*)\)\s*;?\s*$/;

/**
 * Strips a JSONP wrapper and parses the payload with JSON.parse. Never evaluates the text.
 * Plain JSON (no wrapper) is accepted too. If expectedCallback is given, the wrapper must use it.
 */
export function parseJsonp(text: string, expectedCallback?: string): unknown {
  // Strip a UTF-8 byte-order mark if the server sends one.
  const body = text.replace(/^﻿/, "");
  const trimmed = body.trim();

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return parseJson(trimmed);
  }

  const match = JSONP_PATTERN.exec(body);
  if (!match) {
    throw new AbrError(
      "bad_response",
      "The ABR sent a response that is not JSONP or JSON. It may be down or returning an HTML error page.",
    );
  }

  const [, callback, payload] = match;
  if (expectedCallback && callback !== expectedCallback) {
    throw new AbrError(
      "bad_response",
      `The ABR response used an unexpected callback name ("${callback}").`,
    );
  }

  return parseJson(payload!);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new AbrError("bad_response", "The ABR sent a response whose contents are not valid JSON.");
  }
}
