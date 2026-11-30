export const ABR_REGISTRATION_URL =
  "https://abr.business.gov.au/Documentation/WebServiceRegistration";

export const ABR_JSON_BASE_URL = "https://abr.business.gov.au/json/";

export const REQUEST_TIMEOUT_MS = 10_000;

export const CACHE_TTL_MS = 60 * 60 * 1000;

/** Reads the ABR GUID from the environment. Returns undefined when it is missing or blank. */
export function getAbrGuid(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const guid = env.ABR_GUID?.trim();
  return guid ? guid : undefined;
}

export const MISSING_GUID_MESSAGE =
  "This tool needs an ABR web services GUID, and none is set. " +
  "Get one free by registering at " +
  ABR_REGISTRATION_URL +
  " (the ABR emails you a GUID), then set it as the ABR_GUID environment variable " +
  "in your MCP client config and restart the server. " +
  "The offline tools validate_abn, validate_acn and calculate_gst work without it.";
