import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  ACTOR_URL,
  PROTOCOL_VERSION,
  TOOLS,
  filterJobRows,
  handleRpcMessage,
  normalizeActorInput,
  summarizeJobRows,
} from "../src/server.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_ROWS = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "examples", "live-sample-jobs.json"), "utf8"));

test("initialize and tools/list return expected protocol and 4 read-only tools", async () => {
  const init = await handleRpcMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.equal(init.result.protocolVersion, PROTOCOL_VERSION);
  assert.equal(init.result.serverInfo.name, "remote-jobs-aggregator-mcp");

  const list = await handleRpcMessage({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
  assert.equal(list.result.tools.length, 4);
  for (const tool of TOOLS) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
  }
});

test("normalizeActorInput validates boards, country filters, and monitor options", () => {
  const { payload, maxTotalChargeUsd } = normalizeActorInput(
    {
      searchQueries: ["python", "react"],
      platforms: ["arbeitnow", "remotive"],
      eligibleFrom: ["Germany"],
      excludeHybrid: true,
      maxTotalJobs: 15,
      maxTotalChargeUsd: 0.25,
      monitorId: "daily-de-python",
      firstRunMode: "seedOnly",
    },
    { forceOnlyNew: true }
  );
  assert.deepEqual(payload.searchQueries, ["python", "react"]);
  assert.deepEqual(payload.platforms, ["arbeitnow", "remotive"]);
  assert.deepEqual(payload.eligibleFrom, ["Germany"]);
  assert.equal(payload.excludeHybrid, true);
  assert.equal(payload.onlyNew, true);
  assert.equal(payload.monitorId, "daily-de-python");
  assert.equal(payload.firstRunMode, "seedOnly");
  assert.equal(maxTotalChargeUsd, 0.25);

  assert.throws(() => normalizeActorInput({ platforms: ["invalid_board"] }), /Invalid platforms value/);
  assert.throws(() => normalizeActorInput({ maxTotalJobs: 5000 }), /maxTotalJobs must be an integer/);
});

test("filterJobRows and summarizeJobRows work on unmodified live sample output", () => {
  assert.equal(SAMPLE_ROWS.length, 6);
  const worldwide = filterJobRows(SAMPLE_ROWS, { remoteScopeIn: ["worldwide"], requireSalary: true });
  assert.equal(worldwide.length, 1);
  assert.equal(worldwide[0].title, "Remote Office Assistant");

  const summary = summarizeJobRows(SAMPLE_ROWS);
  assert.equal(summary.totalJobs, 6);
  assert.equal(summary.uniqueCompanies, 6);
  assert.equal(summary.byRemoteScope.worldwide, 1);
  assert.equal(summary.byRemoteScope.restricted, 5);
  assert.equal(summary.byPlatform.arbeitnow, 3);
  assert.equal(summary.byPlatform.remotive, 2);
  assert.equal(summary.byPlatform.jobicy, 1);
  assert.equal(summary.visaSponsorshipMentioned.notSponsored, 1);
});

test("tools/call invokes Apify sync endpoint with bearer auth and maxTotalChargeUsd", async () => {
  let capturedUrl = "";
  let capturedHeaders = null;
  let capturedBody = null;

  const mockFetch = async (url, opts) => {
    capturedUrl = url;
    capturedHeaders = opts.headers;
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      json: async () => SAMPLE_ROWS,
      text: async () => JSON.stringify(SAMPLE_ROWS),
    };
  };

  const res = await handleRpcMessage(
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "search_remote_jobs",
        arguments: {
          eligibleFrom: ["Germany"],
          excludeHybrid: true,
          maxTotalJobs: 6,
          maxTotalChargeUsd: 0.2,
        },
      },
    },
    { token: "test_token_123", fetchImpl: mockFetch }
  );

  assert.equal(res.result.isError, false);
  assert.match(capturedUrl, /benthepythondev~remote-jobs-aggregator\/run-sync-get-dataset-items/);
  assert.match(capturedUrl, /maxTotalChargeUsd=0\.2/);
  assert.equal(capturedHeaders.Authorization, "Bearer test_token_123");
  assert.deepEqual(capturedBody.eligibleFrom, ["Germany"]);
  assert.equal(res.result.structuredContent.actor, ACTOR_URL);
  assert.equal(res.result.structuredContent.count, 6);
});
