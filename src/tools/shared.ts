import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { AbrClient } from "../abr/client.js";
import { AbrError } from "../abr/errors.js";
import type { AbnRecord } from "../abr/types.js";
import { ABR_DISCLAIMER } from "../disclaimer.js";

export interface ToolDeps {
  client: AbrClient;
}

export function success(text: string, structured: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text }], structuredContent: structured };
}

/** A tool error the agent can read. The code is included so agents can branch on it. */
export function failure(error: unknown): CallToolResult {
  const message =
    error instanceof AbrError
      ? `Error (${error.code}): ${error.message}`
      : `Error (internal): ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text", text: message }], isError: true };
}

export function invalidInput(message: string): CallToolResult {
  return failure(new AbrError("invalid_input", message));
}

export const disclaimerShape = {
  disclaimer: z.string().describe("The ABR's disclaimer. Show it to the user with the result."),
  retrievedAt: z.string().describe("When the data was fetched from the ABR (ISO 8601). Results may be cached for up to 1 hour."),
};

export const abnRecordShape = {
  abn: z.string().describe("11-digit ABN with no spaces"),
  abnFormatted: z.string().describe('ABN formatted as "51 824 753 556"'),
  abnStatus: z.string().describe('ABN status as given by the ABR, e.g. "Active" or "Cancelled"'),
  isActive: z.boolean(),
  abnStatusEffectiveFrom: z.string().nullable().describe("Date the current status took effect (YYYY-MM-DD)"),
  acn: z.string().nullable().describe("ACN, for companies"),
  entityName: z.string().describe("Legal name of the entity"),
  entityTypeCode: z.string().nullable(),
  entityTypeName: z.string().nullable().describe('e.g. "Australian Private Company"'),
  gstRegistered: z.boolean(),
  gstRegisteredFrom: z.string().nullable().describe("Date GST registration took effect, or null"),
  gstStatus: z.string().describe('"Registered for GST from YYYY-MM-DD" or "Not registered for GST"'),
  state: z.string().nullable().describe("State or territory of the main business location"),
  postcode: z.string().nullable(),
  addressDate: z.string().nullable(),
  businessNames: z.array(z.string()).describe("Registered business names"),
};

export function describeRecord(r: AbnRecord): string {
  const lines = [
    `${r.entityName}`,
    `ABN: ${r.abnFormatted} (${r.abnStatus}${r.abnStatusEffectiveFrom ? ` from ${r.abnStatusEffectiveFrom}` : ""})`,
  ];
  if (!r.isActive) {
    lines.push(`WARNING: this ABN is ${r.abnStatus.toLowerCase()}, not active.`);
  }
  if (r.acn) lines.push(`ACN: ${r.acn.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3")}`);
  if (r.entityTypeName) lines.push(`Entity type: ${r.entityTypeName}`);
  lines.push(`GST: ${r.gstStatus}`);
  const location = [r.state, r.postcode].filter(Boolean).join(" ");
  if (location) lines.push(`Location: ${location}`);
  lines.push(`Business names: ${summariseNames(r.businessNames)}`);
  return lines.join("\n");
}

/** Some entities hold hundreds of business names; list a few in text (all are in structuredContent). */
export const MAX_NAMES_IN_TEXT = 15;

function summariseNames(names: string[]): string {
  if (names.length === 0) return "none registered";
  if (names.length <= MAX_NAMES_IN_TEXT) return names.join("; ");
  return (
    `${names.length} registered, including ${names.slice(0, MAX_NAMES_IN_TEXT).join("; ")}` +
    ` (all ${names.length} are in the businessNames field)`
  );
}

export function withDisclaimer(text: string): string {
  return `${text}\n\n${ABR_DISCLAIMER}`;
}

export { ABR_DISCLAIMER };
