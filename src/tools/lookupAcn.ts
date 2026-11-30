import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { validateAcn } from "../validation/acn.js";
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

export function registerLookupAcn(server: McpServer, { client }: ToolDeps): void {
  server.registerTool(
    "lookup_acn",
    {
      title: "Look up ACN on the Australian Business Register",
      description:
        "Finds the ABN record linked to an Australian Company Number (ACN) on the Australian Business " +
        "Register. Needs ABR_GUID.\n\n" +
        "Use it when you have a company's 9-digit ACN (often printed as 'ACN 004 085 616') and need its " +
        "ABN, legal name, status or GST registration. If you have an 11-digit ABN, use lookup_abn instead. " +
        "A company with an ACN but no ABN returns not_found.\n\n" +
        "The ACN's check digit is checked offline first. Results are cached for up to 1 hour.\n\n" +
        "Returns the same fields as lookup_abn (abn, entityName, abnStatus, isActive, entityTypeName, " +
        "gstStatus, state, postcode, businessNames, acn) plus the ABR disclaimer.",
      inputSchema: {
        acn: z.string().describe('The 9-digit ACN, e.g. "004 085 616". Spaces and dashes are fine.'),
      },
      outputSchema: { ...abnRecordShape, ...disclaimerShape },
      annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
    },
    async ({ acn }) => {
      const check = validateAcn(acn);
      if (!check.valid) return invalidInput(`"${acn}" is not a valid ACN: ${check.reason}`);
      try {
        const { data, retrievedAt } = await client.lookupAcn(check.acn);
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
