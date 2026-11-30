import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AbrClient, type AbrClientOptions } from "./abr/client.js";
import { getAbrGuid } from "./config.js";
import { registerCalculateGst } from "./tools/calculateGst.js";
import { registerCheckGstRegistration } from "./tools/checkGstRegistration.js";
import { registerLookupAbn } from "./tools/lookupAbn.js";
import { registerLookupAcn } from "./tools/lookupAcn.js";
import { registerSearchBusinessName } from "./tools/searchBusinessName.js";
import { registerValidateAbn } from "./tools/validateAbn.js";
import { registerValidateAcn } from "./tools/validateAcn.js";

export const SERVER_NAME = "aus-business-mcp";
export const SERVER_VERSION = "0.1.0";

export type CreateServerOptions = Partial<AbrClientOptions>;

/** Builds the MCP server with all tools registered. Pass options to inject a GUID or fetch in tests. */
export function createServer(options: CreateServerOptions = {}): McpServer {
  const guid = "guid" in options ? options.guid : getAbrGuid();
  const client = new AbrClient({ ...options, guid });

  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        "Tools for Australian business data. validate_abn, validate_acn and calculate_gst work offline. " +
        "lookup_abn, lookup_acn, search_business_name and check_gst_registration query the Australian " +
        "Business Register and need the ABR_GUID environment variable" +
        (client.hasGuid ? "." : " (not set: those tools will explain how to get a free GUID).") +
        " Show the ABR disclaimer to users alongside register results.",
    },
  );

  registerValidateAbn(server);
  registerValidateAcn(server);
  registerLookupAbn(server, { client });
  registerLookupAcn(server, { client });
  registerSearchBusinessName(server, { client });
  registerCheckGstRegistration(server, { client });
  registerCalculateGst(server);

  return server;
}
