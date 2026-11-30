#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { getAbrGuid } from "./config.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

async function main(): Promise<void> {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  // stdout carries the MCP protocol, so log to stderr only.
  console.error(
    `${SERVER_NAME} ${SERVER_VERSION} running on stdio` +
      (getAbrGuid() ? "" : " (ABR_GUID not set: only the offline tools will return data)"),
  );
}

main().catch((error: unknown) => {
  console.error(`${SERVER_NAME} failed to start:`, error);
  process.exit(1);
});
