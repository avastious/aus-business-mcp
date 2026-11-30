import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { validateAbn } from "../validation/abn.js";
import {
  ABR_DISCLAIMER,
  disclaimerShape,
  failure,
  invalidInput,
  success,
  withDisclaimer,
  type ToolDeps,
} from "./shared.js";

export function registerCheckGstRegistration(server: McpServer, { client }: ToolDeps): void {
  server.registerTool(
    "check_gst_registration",
    {
      title: "Check GST registration",
      description:
        "Answers yes or no: is this ABN currently registered for GST, and from what date? Needs ABR_GUID.\n\n" +
        "Use it before paying an invoice that charges GST, or before claiming a GST credit: a supplier must be " +
        "registered for GST to charge it. Also use it to check whether an invoice should include GST at all. " +
        "If you need more than the GST answer (business names, entity type, address), use lookup_abn.\n\n" +
        "A cancelled ABN always answers no. Results are cached for up to 1 hour.\n\n" +
        'Returns registered (true/false), answer ("yes"/"no"), gstRegisteredFrom (YYYY-MM-DD or null), ' +
        "entityName so you can match it to the invoice, abnStatus, a one-line reason and the ABR disclaimer.",
      inputSchema: {
        abn: z.string().describe('The supplier\'s 11-digit ABN, e.g. "51 824 753 556"'),
      },
      outputSchema: {
        abn: z.string(),
        abnFormatted: z.string(),
        entityName: z.string(),
        registered: z.boolean(),
        answer: z.enum(["yes", "no"]),
        gstRegisteredFrom: z.string().nullable(),
        abnStatus: z.string(),
        isActive: z.boolean(),
        reason: z.string(),
        ...disclaimerShape,
      },
      annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
    },
    async ({ abn }) => {
      const check = validateAbn(abn);
      if (!check.valid) return invalidInput(`"${abn}" is not a valid ABN: ${check.reason}`);
      try {
        const { data: r, retrievedAt } = await client.lookupAbn(check.abn);
        let reason: string;
        if (!r.isActive) {
          reason = `No. ABN ${r.abnFormatted} (${r.entityName}) is ${r.abnStatus.toLowerCase()}, so it cannot be registered for GST.`;
        } else if (r.gstRegistered) {
          reason = `Yes. ${r.entityName} (ABN ${r.abnFormatted}) has been registered for GST since ${r.gstRegisteredFrom}.`;
        } else {
          reason = `No. ${r.entityName} (ABN ${r.abnFormatted}) has an active ABN but is not registered for GST, so it should not charge GST.`;
        }
        return success(withDisclaimer(reason), {
          abn: r.abn,
          abnFormatted: r.abnFormatted,
          entityName: r.entityName,
          registered: r.gstRegistered,
          answer: r.gstRegistered ? "yes" : "no",
          gstRegisteredFrom: r.gstRegisteredFrom,
          abnStatus: r.abnStatus,
          isActive: r.isActive,
          reason,
          disclaimer: ABR_DISCLAIMER,
          retrievedAt,
        });
      } catch (error) {
        return failure(error);
      }
    },
  );
}
