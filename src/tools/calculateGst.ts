import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { calculateGst } from "../gst/calculate.js";
import { formatCentsDisplay, MoneyParseError } from "../gst/money.js";
import { invalidInput, success } from "./shared.js";

export function registerCalculateGst(server: McpServer): void {
  server.registerTool(
    "calculate_gst",
    {
      title: "Calculate Australian GST (10%)",
      description:
        "Calculates Australian GST at 10%, exactly, to the cent. Runs offline and needs no ABR_GUID.\n\n" +
        'mode "add": the amount EXCLUDES GST (ex-GST price). GST = amount / 10; total = amount + GST.\n' +
        'mode "extract": the amount INCLUDES GST (GST-inclusive price, the usual shelf or invoice total). ' +
        "GST = amount / 11; ex-GST = amount - GST.\n\n" +
        "Use it instead of doing GST arithmetic yourself: it uses whole-cent integer maths (no floating-point " +
        "errors) and rounds to the nearest cent, with half a cent rounding up. Pass the amount as a string " +
        'such as "1234.50" for best accuracy; "$1,234.50" is also accepted. Negative amounts (credit notes) ' +
        "work. At most 2 decimal places. It assumes the whole amount is taxable; GST-free items must be left out.\n\n" +
        "Returns exclusive, gst and inclusive as 2-decimal strings, the same values in cents, and the rate.",
      inputSchema: {
        amount: z
          .union([z.string(), z.number()])
          .describe('The amount in Australian dollars, e.g. "110.00". A string is preferred.'),
        mode: z
          .enum(["add", "extract"])
          .describe('"add" if the amount excludes GST; "extract" if the amount already includes GST'),
      },
      outputSchema: {
        mode: z.enum(["add", "extract"]),
        exclusive: z.string().describe("Amount excluding GST, e.g. \"100.00\""),
        gst: z.string().describe("GST component, e.g. \"10.00\""),
        inclusive: z.string().describe("Amount including GST, e.g. \"110.00\""),
        exclusiveCents: z.number().int(),
        gstCents: z.number().int(),
        inclusiveCents: z.number().int(),
        ratePercent: z.number(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: true },
    },
    async ({ amount, mode }) => {
      try {
        const r = calculateGst(amount, mode);
        const ex = formatCentsDisplay(BigInt(r.exclusiveCents));
        const gst = formatCentsDisplay(BigInt(r.gstCents));
        const inc = formatCentsDisplay(BigInt(r.inclusiveCents));
        const text =
          mode === "add"
            ? `${ex} excluding GST + ${gst} GST = ${inc} including GST.`
            : `${inc} including GST contains ${gst} GST (1/11th); ${ex} excluding GST.`;
        return success(text, { ...r });
      } catch (error) {
        if (error instanceof MoneyParseError || error instanceof RangeError) {
          return invalidInput(error.message);
        }
        throw error;
      }
    },
  );
}
