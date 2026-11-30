import { ABR_REGISTRATION_URL, MISSING_GUID_MESSAGE } from "../config.js";

export type AbrErrorCode =
  | "missing_guid"
  | "guid_rejected"
  | "invalid_input"
  | "not_found"
  | "timeout"
  | "network"
  | "http"
  | "bad_response"
  | "abr_error";

/** An error with a message written for an AI agent to read and act on. Never contains the GUID. */
export class AbrError extends Error {
  constructor(
    public readonly code: AbrErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AbrError";
  }
}

export function missingGuidError(): AbrError {
  return new AbrError("missing_guid", MISSING_GUID_MESSAGE);
}

/**
 * Turns the ABR's own Message text into a typed error, or returns undefined when the
 * message is empty (success). Known messages come from the ABR web services
 * exceptions list (https://abr.business.gov.au/Documentation/Exceptions).
 */
export function errorFromAbrMessage(message: string | null | undefined): AbrError | undefined {
  const text = (message ?? "").trim();
  if (!text) return undefined;
  const lower = text.toLowerCase();

  if (lower.includes("guid")) {
    return new AbrError(
      "guid_rejected",
      `The ABR rejected the configured ABR_GUID: "${text}". Check the GUID in your MCP client config ` +
        `matches the one the ABR emailed you, or register for a new one at ${ABR_REGISTRATION_URL}.`,
    );
  }
  if (lower.includes("no records found") || lower.includes("no record found")) {
    return new AbrError("not_found", "The ABR has no record matching that search.");
  }
  if (lower.includes("not a valid abn or acn") || lower.includes("is invalid")) {
    return new AbrError("invalid_input", `The ABR rejected the search: "${text}".`);
  }
  if (lower.includes("system problems")) {
    return new AbrError(
      "abr_error",
      `The ABR is having problems: "${text}". Try again in a few minutes.`,
    );
  }
  return new AbrError("abr_error", `The ABR returned an error: "${text}".`);
}
