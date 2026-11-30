import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { validateAbn } from "../validation/abn.js";
import { success } from "./shared.js";

export function registerValidateAbn(server: McpServer): void {
  server.registerTool(
    "validate_abn",
    {
      title: "Validate ABN (offline)",
      description:
        "Checks whether an Australian Business Number (ABN) is correctly formed: 11 digits with a valid " +
        "checksum. Runs offline, instantly, and needs no ABR_GUID. Spaces and dashes are allowed.\n\n" +
        "Use it to catch typos before calling lookup_abn, or when you only need to know whether a number " +
        "could be an ABN. It does NOT tell you whether the ABN is registered, active or registered for GST: " +
        "a number can pass this check and still not exist. Use lookup_abn or check_gst_registration for that.\n\n" +
        "Returns { valid, abn, formatted } for a valid ABN, or { valid: false, reason } explaining what is wrong.",
      inputSchema: {
        abn: z.string().describe('The ABN to check, e.g. "51 824 753 556" or "51824753556"'),
      },
      outputSchema: {
        valid: z.boolean(),
        abn: z.string().optional().describe("The 11 digits with spaces and dashes removed"),
        formatted: z.string().optional().describe('Formatted as "51 824 753 556"'),
        reason: z.string().optional().describe("Why the ABN is invalid"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: true },
    },
    async ({ abn }) => {
      const result = validateAbn(abn);
      if (result.valid) {
        return success(`${result.formatted} is a correctly formed ABN (valid checksum).`, {
          valid: true,
          abn: result.abn,
          formatted: result.formatted,
        });
      }
      return success(`"${abn}" is not a valid ABN: ${result.reason}`, {
        valid: false,
        reason: result.reason,
      });
    },
  );
}
