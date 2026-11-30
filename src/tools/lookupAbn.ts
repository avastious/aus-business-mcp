import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { validateAbn } from "../validation/abn.js";
import {
  ABR_DISCLAIMER,
  abnRecordShape,
  describeRecord,
  disclaimerShape,
  failure,
  invalidInput,
  success,
  withDisclaimer,
  type ToolDeps,
} from "./shared.js";

export function registerLookupAbn(server: McpServer, { client }: ToolDeps): void {
  server.registerTool(
    "lookup_abn",
    {
      title: "Look up ABN on the Australian Business Register",
      description:
        "Fetches the public Australian Business Register (ABR) record for an ABN. Needs ABR_GUID.\n\n" +
        "Use it to confirm who is behind an ABN (for example, the name on an invoice or contract), whether " +
        "the ABN is active or cancelled, and to see the entity type, GST status, state, postcode and " +
        "registered business names. If you only need a yes/no on GST, use check_gst_registration. " +
        "If you only have a company's name, use search_business_name first. If you have a 9-digit ACN, " +
        "use lookup_acn.\n\n" +
        "The ABN's checksum is checked offline first, so a mistyped ABN fails fast without a network call. " +
        "Results are cached for up to 1 hour.\n\n" +
        "Returns entityName, abnStatus (check isActive: a cancelled ABN should not be relied on), " +
        "abnStatusEffectiveFrom, entityTypeName, gstStatus/gstRegisteredFrom, state, postcode, " +
        "businessNames and the ABR disclaimer. Errors are returned with a code: invalid_input, not_found, " +
        "missing_guid, guid_rejected, timeout, network, http, bad_response or abr_error.",
      inputSchema: {
        abn: z.string().describe('The 11-digit ABN, e.g. "51 824 753 556". Spaces and dashes are fine.'),
      },
      outputSchema: { ...abnRecordShape, ...disclaimerShape },
      annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
    },
    async ({ abn }) => {
      const check = validateAbn(abn);
      if (!check.valid) return invalidInput(`"${abn}" is not a valid ABN: ${check.reason}`);
      try {
        const { data, retrievedAt } = await client.lookupAbn(check.abn);
        return success(withDisclaimer(describeRecord(data)), {
          ...data,
          disclaimer: ABR_DISCLAIMER,
          retrievedAt,
        });
      } catch (error) {
        return failure(error);
      }
    },
  );
}
