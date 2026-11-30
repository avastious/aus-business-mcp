import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { MAX_SEARCH_RESULTS } from "../abr/client.js";
import {
  ABR_DISCLAIMER,
  disclaimerShape,
  failure,
  invalidInput,
  success,
  withDisclaimer,
  type ToolDeps,
} from "./shared.js";

export function registerSearchBusinessName(server: McpServer, { client }: ToolDeps): void {
  server.registerTool(
    "search_business_name",
    {
      title: "Search Australian business names",
      description:
        "Searches the Australian Business Register by name (entity names, business names and trading " +
        "names) and returns the closest matches with their ABNs. Needs ABR_GUID.\n\n" +
        "Use it when you know a business's name but not its ABN, for example to find the ABN of a supplier " +
        "from an invoice letterhead. Matches are fuzzy and several businesses often share similar names, so " +
        "confirm the right one by state/postcode, then call lookup_abn on the chosen ABN for full details. " +
        "Do not use it to check an ABN you already have.\n\n" +
        `Returns up to maxResults (default 10, maximum ${MAX_SEARCH_RESULTS}) matches, best first, each with ` +
        "abn, name, nameType, abnStatus, state, postcode, score (higher is a closer match) and isCurrent. " +
        'Results often include CANCELLED ABNs (abnStatus "Cancelled"): never treat one of those as the ' +
        "current business. An empty list means nothing matched.",
      inputSchema: {
        name: z.string().describe('The business name to search for, e.g. "Bunnings"'),
        maxResults: z
          .number()
          .int()
          .min(1)
          .max(MAX_SEARCH_RESULTS)
          .optional()
          .describe(`How many matches to return (1-${MAX_SEARCH_RESULTS}, default 10)`),
      },
      outputSchema: {
        query: z.string(),
        count: z.number(),
        matches: z.array(
          z.object({
            abn: z.string(),
            abnFormatted: z.string(),
            name: z.string(),
            nameType: z.string().nullable().describe('e.g. "Entity Name", "Business Name", "Trading Name"'),
            abnStatus: z.string().nullable().describe('"Active" or "Cancelled"'),
            isCurrent: z.boolean().nullable().describe("Whether this name is current for the ABN"),
            state: z.string().nullable(),
            postcode: z.string().nullable(),
            score: z.number().nullable().describe("Match score from the ABR; higher is closer"),
          }),
        ),
        ...disclaimerShape,
      },
      annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
    },
    async ({ name, maxResults }) => {
      const query = name.trim();
      if (query.length < 2) return invalidInput("Give at least 2 characters of the business name to search for.");
      try {
        const { data: matches, retrievedAt } = await client.searchNames(query, maxResults ?? 10);
        const text = matches.length
          ? `Top ${matches.length} match${matches.length === 1 ? "" : "es"} for "${query}":\n` +
            matches
              .map((m, i) => {
                const where = [m.state, m.postcode].filter(Boolean).join(" ");
                const extras = [
                  m.abnStatus && m.abnStatus !== "Active" ? `ABN ${m.abnStatus.toUpperCase()}` : null,
                  m.nameType,
                  where,
                  m.score !== null ? `score ${m.score}` : null,
                  m.isCurrent === false ? "historical name" : null,
                ]
                  .filter(Boolean)
                  .join(", ");
                return `${i + 1}. ${m.name} (ABN ${m.abnFormatted})${extras ? ` - ${extras}` : ""}`;
              })
              .join("\n")
          : `No businesses found matching "${query}".`;
        return success(withDisclaimer(text), {
          query,
          count: matches.length,
          matches,
          disclaimer: ABR_DISCLAIMER,
          retrievedAt,
        });
      } catch (error) {
        return failure(error);
      }
    },
  );
}
