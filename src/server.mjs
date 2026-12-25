#!/usr/bin/env node
/**
 * Zero-dependency MIT-licensed MCP stdio server for:
 * Remote Jobs Scraper: Worldwide vs US-only Filter, 7 Boards on Apify.
 *
 * Actor URL: https://apify.com/benthepythondev/remote-jobs-aggregator
 * Hosted MCP: https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator
 * Endpoint: POST https://api.apify.com/v2/acts/benthepythondev~remote-jobs-aggregator/run-sync-get-dataset-items
 */

import readline from "node:readline";
import { fileURLToPath } from "node:url";

export const SERVER_NAME = "remote-jobs-aggregator-mcp";
export const SERVER_VERSION = "1.0.0";
export const PROTOCOL_VERSION = "2025-06-18";
export const ACTOR_SLUG = "benthepythondev~remote-jobs-aggregator";
export const ACTOR_URL = "https://apify.com/benthepythondev/remote-jobs-aggregator";
export const HOSTED_MCP_URL = "https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator";
export const APIFY_SYNC_URL = `https://api.apify.com/v2/acts/${ACTOR_SLUG}/run-sync-get-dataset-items`;

export const ALLOWED_PLATFORMS = [
  "arbeitnow",
  "jobicy",
  "himalayas",
  "remoteok",
  "remotive",
  "workingnomads",
  "weworkremotely",
];
export const ALLOWED_JOB_TYPES = ["full-time", "part-time", "contract", "freelance", "internship"];
export const ALLOWED_SENIORITY = ["entry", "senior", "lead", "manager", "executive", "unspecified"];
export const ALLOWED_FIRST_RUN_MODES = ["emitAll", "seedOnly"];
export const ALLOWED_REMOTE_SCOPES = ["worldwide", "restricted", "unknown"];
export const MAX_TOTAL_JOBS = 2000;
export const MAX_JOBS_PER_PLATFORM = 500;

const TOOL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

const SHARED_SEARCH_PROPERTIES = {
  searchQueries: {
    type: "array",
    items: { type: "string" },
    maxItems: 50,
    description:
      "One or more searches, e.g. ['python developer', 'react']. Leave empty for all available remote jobs.",
  },
  platforms: {
    type: "array",
    items: { type: "string", enum: ALLOWED_PLATFORMS },
    maxItems: 7,
    description: "Subset of the 7 keyless boards to combine (defaults to all 7).",
  },
  eligibleFrom: {
    type: "array",
    items: { type: "string" },
    maxItems: 50,
    description:
      "Countries or regions you can apply from (names or ISO-2 codes, e.g. ['Germany'] or ['DE', 'NL']). Worldwide jobs always pass.",
  },
  usOnly: {
    type: "boolean",
    default: false,
    description: "Shortcut that adds United States to eligibleFrom (keeps worldwide + US-eligible jobs).",
  },
  excludeHybrid: {
    type: "boolean",
    default: false,
    description: "Drop jobs whose employer text asks for office days.",
  },
  includeUnclearEligibility: {
    type: "boolean",
    default: false,
    description: "With eligibleFrom set, also keep jobs whose listing names no country, region, or worldwide hiring.",
  },
  visaSponsorshipOnly: {
    type: "boolean",
    default: false,
    description: "Keep only jobs whose text says the employer sponsors a visa.",
  },
  minSalaryUsd: {
    type: "integer",
    minimum: 0,
    maximum: 5000000,
    default: 0,
    description: "Drop jobs whose converted yearly USD salary tops out below this threshold (0 disables).",
  },
  salaryOnly: {
    type: "boolean",
    default: false,
    description: "Return only jobs where the source provides salary data.",
  },
  postedWithinDays: {
    type: "integer",
    minimum: 0,
    maximum: 365,
    default: 0,
    description: "Keep jobs posted within this many days (0 disables).",
  },
  excludeKeywords: {
    type: "array",
    items: { type: "string" },
    maxItems: 50,
    description: "Drop jobs containing any of these terms.",
  },
  companyKeywords: {
    type: "array",
    items: { type: "string" },
    maxItems: 50,
    description: "Keep jobs whose company contains at least one supplied term.",
  },
  locationKeywords: {
    type: "array",
    items: { type: "string" },
    maxItems: 50,
    description: "Keep jobs whose location contains at least one supplied term.",
  },
  jobTypes: {
    type: "array",
    items: { type: "string", enum: ALLOWED_JOB_TYPES },
    maxItems: 5,
    description: "Keep selected normalized employment types.",
  },
  seniorityLevels: {
    type: "array",
    items: { type: "string", enum: ALLOWED_SENIORITY },
    maxItems: 6,
    description: "Keep selected inferred seniority levels.",
  },
  maxJobsPerPlatform: {
    type: "integer",
    minimum: 1,
    maximum: MAX_JOBS_PER_PLATFORM,
    default: 25,
    description: "Maximum jobs collected per board before deduplication (1 to 500, default 25).",
  },
  maxTotalJobs: {
    type: "integer",
    minimum: 0,
    maximum: MAX_TOTAL_JOBS,
    default: 20,
    description: "Maximum dataset rows across all boards (0 for unlimited up to 2000, default 20).",
  },
  maxTotalChargeUsd: {
    type: "number",
    minimum: 0.01,
    maximum: 100,
    description: "Optional Apify spend cap in USD for this run.",
  },
};

export const TOOLS = [
  {
    name: "search_remote_jobs",
    description:
      "Search 7 keyless remote job boards (Arbeitnow, Jobicy, Himalayas, RemoteOK, Remotive, Working Nomads, We Work Remotely) with employer-text worldwide vs US-only/country eligibility proof via benthepythondev/remote-jobs-aggregator on Apify.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: SHARED_SEARCH_PROPERTIES,
      additionalProperties: false,
    },
  },
  {
    name: "monitor_new_remote_jobs",
    description:
      "Run a stateful onlyNew monitor across 7 remote job boards so recurring agent checks return only unseen jobs for a given monitorId.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        ...SHARED_SEARCH_PROPERTIES,
        monitorId: {
          type: "string",
          maxLength: 80,
          description: "Stable monitor name such as 'daily-python-eu'. Leave empty to derive from filters.",
        },
        firstRunMode: {
          type: "string",
          enum: ALLOWED_FIRST_RUN_MODES,
          default: "emitAll",
          description: "Emit the current baseline ('emitAll') or seed silently ('seedOnly').",
        },
        resetState: {
          type: "boolean",
          default: false,
          description: "Clear only the selected monitor scope before this run.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "filter_eligible_remote_jobs",
    description:
      "Search 7 remote job boards and post-filter returned rows by remote_scope (worldwide, restricted, unknown), required eligibility_evidence, disclosed salary, company substring, or board.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        ...SHARED_SEARCH_PROPERTIES,
        remoteScopeIn: {
          type: "array",
          items: { type: "string", enum: ALLOWED_REMOTE_SCOPES },
          description: "Keep only rows whose remote_scope matches one of these values.",
        },
        requireEligibilityEvidence: {
          type: "boolean",
          default: false,
          description: "When true, keep only rows with a non-empty eligibility_evidence sentence.",
        },
        requireSalary: {
          type: "boolean",
          default: false,
          description: "When true, keep only rows with a disclosed salary or salary_usd_yearly_max.",
        },
        companyContains: {
          type: "string",
          description: "Optional case-insensitive substring filter on company name.",
        },
        platformIn: {
          type: "array",
          items: { type: "string", enum: ALLOWED_PLATFORMS },
          description: "Optional post-filter keeping only rows from these platforms.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "summarize_remote_job_market",
    description:
      "Summarize a 7-board remote job search: total listings, unique companies, board distribution, remote_scope breakdown (worldwide vs restricted vs unknown), hybrid count, visa sponsorship rate, salary disclosure rate, and top eligible locations.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: SHARED_SEARCH_PROPERTIES,
      additionalProperties: false,
    },
  },
];

function normalizeStringList(value, fieldName, maxItems = 50, allowed = null) {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    throw new Error(`${fieldName} must be an array of strings`);
  }
  if (value.length > maxItems) {
    throw new Error(`${fieldName} supports at most ${maxItems} items`);
  }
  const out = [];
  for (const item of value) {
    if (typeof item !== "string") {
      throw new Error(`Every ${fieldName} entry must be a string`);
    }
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (allowed && !allowed.includes(trimmed)) {
      throw new Error(`Invalid ${fieldName} value '${trimmed}'; allowed: ${allowed.join(", ")}`);
    }
    if (!out.includes(trimmed)) out.push(trimmed);
  }
  return out;
}

export function normalizeActorInput(args = {}, { forceOnlyNew = false } = {}) {
  const input = {};

  const searchQueries = normalizeStringList(args.searchQueries, "searchQueries", 50);
  if (searchQueries !== undefined) input.searchQueries = searchQueries;

  const platforms = normalizeStringList(args.platforms, "platforms", 7, ALLOWED_PLATFORMS);
  if (platforms && platforms.length > 0) input.platforms = platforms;

  const eligibleFrom = normalizeStringList(args.eligibleFrom, "eligibleFrom", 50);
  if (eligibleFrom && eligibleFrom.length > 0) input.eligibleFrom = eligibleFrom;

  const excludeKeywords = normalizeStringList(args.excludeKeywords, "excludeKeywords", 50);
  if (excludeKeywords && excludeKeywords.length > 0) input.excludeKeywords = excludeKeywords;

  const companyKeywords = normalizeStringList(args.companyKeywords, "companyKeywords", 50);
  if (companyKeywords && companyKeywords.length > 0) input.companyKeywords = companyKeywords;

  const locationKeywords = normalizeStringList(args.locationKeywords, "locationKeywords", 50);
  if (locationKeywords && locationKeywords.length > 0) input.locationKeywords = locationKeywords;

  const jobTypes = normalizeStringList(args.jobTypes, "jobTypes", 5, ALLOWED_JOB_TYPES);
  if (jobTypes && jobTypes.length > 0) input.jobTypes = jobTypes;

  const seniorityLevels = normalizeStringList(args.seniorityLevels, "seniorityLevels", 6, ALLOWED_SENIORITY);
  if (seniorityLevels && seniorityLevels.length > 0) input.seniorityLevels = seniorityLevels;

  for (const boolKey of [
    "usOnly",
    "excludeHybrid",
    "includeUnclearEligibility",
    "visaSponsorshipOnly",
    "salaryOnly",
  ]) {
    if (args[boolKey] !== undefined) {
      if (typeof args[boolKey] !== "boolean") {
        throw new Error(`${boolKey} must be a boolean`);
      }
      input[boolKey] = args[boolKey];
    }
  }

  const intLimits = [
    ["minSalaryUsd", 0, 5000000],
    ["postedWithinDays", 0, 365],
    ["maxJobsPerPlatform", 1, MAX_JOBS_PER_PLATFORM],
    ["maxTotalJobs", 0, MAX_TOTAL_JOBS],
  ];
  for (const [key, min, max] of intLimits) {
    if (args[key] !== undefined && args[key] !== null) {
      if (!Number.isInteger(args[key]) || args[key] < min || args[key] > max) {
        throw new Error(`${key} must be an integer between ${min} and ${max}`);
      }
      input[key] = args[key];
    }
  }
  if (input.maxJobsPerPlatform === undefined) input.maxJobsPerPlatform = 25;
  if (input.maxTotalJobs === undefined) input.maxTotalJobs = 20;

  if (forceOnlyNew) {
    input.onlyNew = true;
    if (args.monitorId !== undefined && args.monitorId !== null) {
      if (typeof args.monitorId !== "string" || args.monitorId.trim().length > 80) {
        throw new Error("monitorId must be a string up to 80 characters");
      }
      if (args.monitorId.trim()) input.monitorId = args.monitorId.trim();
    }
    if (args.firstRunMode !== undefined && args.firstRunMode !== null) {
      if (!ALLOWED_FIRST_RUN_MODES.includes(args.firstRunMode)) {
        throw new Error(`firstRunMode must be one of: ${ALLOWED_FIRST_RUN_MODES.join(", ")}`);
      }
      input.firstRunMode = args.firstRunMode;
    }
    if (args.resetState !== undefined) {
      if (typeof args.resetState !== "boolean") {
        throw new Error("resetState must be a boolean");
      }
      input.resetState = args.resetState;
    }
  }

  let maxTotalChargeUsd = null;
  if (args.maxTotalChargeUsd !== undefined && args.maxTotalChargeUsd !== null) {
    if (typeof args.maxTotalChargeUsd !== "number" || Number.isNaN(args.maxTotalChargeUsd) || args.maxTotalChargeUsd < 0.01 || args.maxTotalChargeUsd > 100) {
      throw new Error("maxTotalChargeUsd must be a number between 0.01 and 100");
    }
    maxTotalChargeUsd = args.maxTotalChargeUsd;
  }

  return { payload: input, maxTotalChargeUsd };
}

export function isRealJobRow(row) {
  return Boolean(row && typeof row === "object" && row.status !== "no_results" && (row.job_id || row.title || row.url));
}

export function filterJobRows(rows, args = {}) {
  const scopes = normalizeStringList(args.remoteScopeIn, "remoteScopeIn", 3, ALLOWED_REMOTE_SCOPES);
  const platforms = normalizeStringList(args.platformIn, "platformIn", 7, ALLOWED_PLATFORMS);
  const companyNeedle = typeof args.companyContains === "string" ? args.companyContains.trim().toLowerCase() : "";

  return rows.filter((row) => {
    if (!isRealJobRow(row)) return false;
    if (scopes && scopes.length > 0 && !scopes.includes(String(row.remote_scope || "").toLowerCase())) {
      return false;
    }
    if (args.requireEligibilityEvidence && !String(row.eligibility_evidence || "").trim()) {
      return false;
    }
    if (args.requireSalary && !String(row.salary || "").trim() && typeof row.salary_usd_yearly_max !== "number") {
      return false;
    }
    if (companyNeedle && !String(row.company || "").toLowerCase().includes(companyNeedle)) {
      return false;
    }
    if (platforms && platforms.length > 0 && !platforms.includes(String(row.platform || "").toLowerCase())) {
      return false;
    }
    return true;
  });
}

export function summarizeJobRows(rows) {
  const jobs = rows.filter(isRealJobRow);
  const companies = new Set();
  const byPlatform = {};
  const byScope = { worldwide: 0, restricted: 0, unknown: 0 };
  const byArrangement = {};
  const locationCounts = {};
  const salariesMax = [];
  let visaTrue = 0;
  let visaFalse = 0;
  let withEvidence = 0;

  for (const job of jobs) {
    const company = String(job.company || "").trim();
    if (company) companies.add(company.toLowerCase());

    const platform = String(job.platform || "unknown").trim().toLowerCase();
    byPlatform[platform] = (byPlatform[platform] || 0) + 1;

    const scope = String(job.remote_scope || "unknown").trim().toLowerCase();
    if (scope in byScope) byScope[scope] += 1;
    else byScope.unknown += 1;

    const arr = String(job.work_arrangement || "unknown").trim().toLowerCase();
    byArrangement[arr] = (byArrangement[arr] || 0) + 1;

    if (String(job.eligibility_evidence || "").trim()) withEvidence += 1;
    if (job.visa_sponsorship === true) visaTrue += 1;
    if (job.visa_sponsorship === false) visaFalse += 1;

    if (typeof job.salary_usd_yearly_max === "number" && job.salary_usd_yearly_max > 0) {
      salariesMax.push(job.salary_usd_yearly_max);
    }

    if (Array.isArray(job.eligible_locations)) {
      for (const loc of job.eligible_locations) {
        const key = String(loc || "").trim();
        if (key) locationCounts[key] = (locationCounts[key] || 0) + 1;
      }
    }
  }

  const topEligibleLocations = Object.entries(locationCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([location, count]) => ({ location, count }));

  const avgMaxSalaryUsd =
    salariesMax.length > 0 ? Math.round(salariesMax.reduce((sum, n) => sum + n, 0) / salariesMax.length) : null;

  return {
    totalJobs: jobs.length,
    uniqueCompanies: companies.size,
    byPlatform,
    byRemoteScope: byScope,
    byWorkArrangement: byArrangement,
    eligibilityEvidenceRate: jobs.length > 0 ? Number((withEvidence / jobs.length).toFixed(3)) : 0,
    salaryDisclosureRate: jobs.length > 0 ? Number((salariesMax.length / jobs.length).toFixed(3)) : 0,
    averageSalaryUsdYearlyMax: avgMaxSalaryUsd,
    visaSponsorshipMentioned: { sponsored: visaTrue, notSponsored: visaFalse },
    topEligibleLocations,
  };
}

export async function runApifyActor(payload, { token = process.env.APIFY_TOKEN, maxTotalChargeUsd = null, fetchImpl = fetch } = {}) {
  if (!token || !String(token).trim()) {
    throw new Error("APIFY_TOKEN environment variable is required. Create one at https://console.apify.com/settings/integrations");
  }
  const url = new URL(APIFY_SYNC_URL);
  url.searchParams.set("clean", "true");
  url.searchParams.set("format", "json");
  if (maxTotalChargeUsd !== null) {
    url.searchParams.set("maxTotalChargeUsd", String(maxTotalChargeUsd));
  }

  const resp = await fetchImpl(url.toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${String(token).trim()}`,
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Apify API error HTTP ${resp.status}: ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  if (!Array.isArray(data)) {
    throw new Error("Unexpected non-array dataset response from Apify");
  }
  return data;
}

export async function callTool(name, args = {}, deps = {}) {
  if (name === "search_remote_jobs") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(args);
    const rows = await runApifyActor(payload, { ...deps, maxTotalChargeUsd });
    const jobs = rows.filter(isRealJobRow);
    return {
      actor: ACTOR_URL,
      input: payload,
      count: jobs.length,
      jobs,
    };
  }

  if (name === "monitor_new_remote_jobs") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(args, { forceOnlyNew: true });
    const rows = await runApifyActor(payload, { ...deps, maxTotalChargeUsd });
    const jobs = rows.filter(isRealJobRow);
    return {
      actor: ACTOR_URL,
      input: payload,
      onlyNew: true,
      count: jobs.length,
      jobs,
    };
  }

  if (name === "filter_eligible_remote_jobs") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(args);
    const rows = await runApifyActor(payload, { ...deps, maxTotalChargeUsd });
    const filtered = filterJobRows(rows, args);
    return {
      actor: ACTOR_URL,
      input: payload,
      totalFetched: rows.filter(isRealJobRow).length,
      count: filtered.length,
      jobs: filtered,
    };
  }

  if (name === "summarize_remote_job_market") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(args);
    const rows = await runApifyActor(payload, { ...deps, maxTotalChargeUsd });
    return {
      actor: ACTOR_URL,
      input: payload,
      summary: summarizeJobRows(rows),
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

export async function handleRpcMessage(msg, deps = {}) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
    return {
      jsonrpc: "2.0",
      id: msg?.id ?? null,
      error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" },
    };
  }

  if (msg.method === "notifications/initialized") {
    return null;
  }

  if (msg.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      },
    };
  }

  if (msg.method === "ping") {
    return { jsonrpc: "2.0", id: msg.id, result: {} };
  }

  if (msg.method === "tools/list") {
    return { jsonrpc: "2.0", id: msg.id, result: { tools: TOOLS } };
  }

  if (msg.method === "tools/call") {
    const toolName = msg.params?.name;
    const toolArgs = msg.params?.arguments || {};
    try {
      const output = await callTool(toolName, toolArgs, deps);
      return {
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
          structuredContent: output,
          isError: false,
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: `Error: ${err.message}` }],
          isError: true,
        },
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id: msg.id ?? null,
    error: { code: -32601, message: `Method not found: ${msg.method}` },
  };
}

function startStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        }) + "\n"
      );
      return;
    }
    const response = await handleRpcMessage(parsed);
    if (response !== null) {
      process.stdout.write(JSON.stringify(response) + "\n");
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startStdioServer();
}
