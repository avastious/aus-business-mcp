// Starts the built server (dist/index.js) over stdio, lists its tools and calls the offline ones.
// If ABR_GUID is set, it also calls every online tool against the live ABR (6 requests).
// Usage: npm run smoke (offline only) or npm run smoke:live (reads ABR_GUID from .env)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["dist/index.js"],
  env: { ...process.env },
  stderr: "pipe",
});
transport.stderr?.on("data", (d) => console.log("[server stderr]", String(d).trim()));

const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => t.name).join(", "));

const calls = [
  ["validate_abn", { abn: "51 824 753 556" }],
  ["validate_acn", { acn: "004 085 617" }],
  ["calculate_gst", { amount: "$1,234.56", mode: "extract" }],
  ["check_gst_registration", { abn: "51824753556" }],
];

if (process.env.ABR_GUID?.trim()) {
  calls.push(
    ["lookup_abn", { abn: "51 824 753 556" }],
    ["lookup_abn", { abn: "10000000000" }], // valid checksum, never issued
    ["lookup_acn", { acn: "004 085 616" }],
    ["search_business_name", { name: "bunnings", maxResults: 5 }],
    ["check_gst_registration", { abn: "44 008 698 628" }], // cancelled
  );
}

for (const [name, args] of calls) {
  const result = await client.callTool({ name, arguments: args });
  console.log(`\n${name}${result.isError ? " (isError)" : ""}:\n${result.content[0].text}`);
}

await client.close();
