import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { validateAcn } from "../validation/acn.js";
import { success } from "./shared.js";

export function registerValidateAcn(server: McpServer): void {
  server.registerTool(
    "validate_acn",
    {
      title: "Validate ACN (offline)",
      description:
        "Checks whether an Australian Company Number (ACN) is correctly formed: 9 digits with a valid " +
        "check digit. Runs offline, instantly, and needs no ABR_GUID. Spaces and dashes are allowed.\n\n" +
        "Use it to catch typos in a company number before calling lookup_acn. An ACN is 9 digits; if you " +
        "have 11 digits it is probably an ABN, so use validate_abn instead. It does NOT confirm that the " +
        "company exists or is registered; use lookup_acn for that.\n\n" +
        "Returns { valid, acn, formatted } for a valid ACN, or { valid: false, reason } explaining what is wrong.",
      inputSchema: {
        acn: z.string().describe('The ACN to check, e.g. "004 085 616" or "004085616"'),
      },
      outputSchema: {
        valid: z.boolean(),
        acn: z.string().optional().describe("The 9 digits with spaces and dashes removed"),
        formatted: z.string().optional().describe('Formatted as "004 085 616"'),
        reason: z.string().optional().describe("Why the ACN is invalid"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: true },
    },
    async ({ acn }) => {
      const result = validateAcn(acn);
      if (result.valid) {
        return success(`${result.formatted} is a correctly formed ACN (valid check digit).`, {
          valid: true,
          acn: result.acn,
          formatted: result.formatted,
        });
      }
      return success(`"${acn}" is not a valid ACN: ${result.reason}`, {
        valid: false,
        reason: result.reason,
      });
    },
  );
}
