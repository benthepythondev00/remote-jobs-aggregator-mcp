# Remote Jobs Scraper MCP Server (MIT, Zero-Dependency Node.js + Python)

**Last updated:** 2026-12-25 | **Author:** [benthepythondev00](https://github.com/benthepythondev00) | **License:** MIT

Remote Jobs Scraper MCP is an open-source Model Context Protocol (MCP) wrapper for **[Remote Jobs Scraper: Worldwide vs US-only Filter, 7 Boards](https://apify.com/benthepythondev/remote-jobs-aggregator)** on Apify (`benthepythondev/remote-jobs-aggregator`, Actor ID `63S1FAqiY3UDqVEvb`). It lets AI assistants such as Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Codex CLI, and OpenAI Agents query seven keyless remote job boards (Arbeitnow, Jobicy, Himalayas, RemoteOK, Remotive, Working Nomads, and We Work Remotely) with employer-text eligibility proof (`remote_scope`, `eligible_locations`, `eligibility_evidence`), hybrid detection (`work_arrangement`), visa sponsorship signals, normalized yearly USD salary conversion, cross-board deduplication, and stateful `onlyNew` monitoring.

## Quick start: how do I connect this MCP server?

You can connect either through the **Hosted Apify MCP** endpoint (Streamable HTTP, zero local install) or by running this **MIT stdio wrapper** locally with Node.js >= 18 or Python >= 3.10. Both paths use an Apify API token from [console.apify.com/settings/integrations](https://console.apify.com/settings/integrations).

### Option 1: Hosted Apify MCP (Streamable HTTP)

Point any MCP client that supports Streamable HTTP at:

```text
https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator
```

For Claude Code:

```bash
claude mcp add --transport http remote-jobs-aggregator \
  "https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator" \
  --header "Authorization: Bearer $APIFY_TOKEN"
```

### Option 2: Local MIT stdio wrapper (Node.js or Python, zero npm/pip packages)

```bash
git clone https://github.com/benthepythondev00/remote-jobs-aggregator-mcp.git
cd remote-jobs-aggregator-mcp
export APIFY_TOKEN="your_apify_token_here"

# Verify offline tests (Node.js + Python)
node --test tests/test_wrapper.mjs
python3 -m unittest discover -s tests -p "test_*.py" -v
```

Add to **Claude Desktop** (`claude_desktop_config.json`), **Cursor** (`.cursor/mcp.json`), or **Windsurf**:

```json
{
  "mcpServers": {
    "remote-jobs-aggregator": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/remote-jobs-aggregator-mcp/src/server.mjs"],
      "env": {
        "APIFY_TOKEN": "YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

Ready-to-paste client configs are included in [`configs/`](./configs/):
- [`configs/claude-desktop.json`](./configs/claude-desktop.json)
- [`configs/claude-code.md`](./configs/claude-code.md)
- [`configs/cursor.mcp.json`](./configs/cursor.mcp.json)
- [`configs/vscode.mcp.json`](./configs/vscode.mcp.json)
- [`configs/windsurf.mcp.json`](./configs/windsurf.mcp.json)
- [`configs/codex-cli.toml`](./configs/codex-cli.toml)
- [`configs/chatgpt-responses-api.json`](./configs/chatgpt-responses-api.json)
- [`configs/openai-agents-sdk.py`](./configs/openai-agents-sdk.py)

## What MCP tools are included?

Every tool is annotated read-only (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: true`) and calls `POST https://api.apify.com/v2/acts/benthepythondev~remote-jobs-aggregator/run-sync-get-dataset-items`.

| Tool | Purpose | Key Parameters |
|---|---|---|
| `search_remote_jobs` | Search 7 remote job boards with country eligibility (`eligibleFrom`), `usOnly`, hybrid exclusion, salary floor, and visa sponsorship filters | `searchQueries`, `platforms`, `eligibleFrom`, `usOnly`, `excludeHybrid`, `minSalaryUsd`, `salaryOnly`, `visaSponsorshipOnly`, `postedWithinDays`, `maxTotalJobs`, `maxTotalChargeUsd` |
| `monitor_new_remote_jobs` | Run stateful `onlyNew: true` monitoring across 7 boards so recurring agent checks return only unseen jobs | `monitorId`, `firstRunMode`, `resetState`, `searchQueries`, `eligibleFrom`, `usOnly`, `excludeHybrid`, `maxTotalJobs`, `maxTotalChargeUsd` |
| `filter_eligible_remote_jobs` | Search and post-filter returned rows by `remote_scope` (`worldwide`, `restricted`, `unknown`), required eligibility evidence, salary, company, or board | `remoteScopeIn`, `requireEligibilityEvidence`, `requireSalary`, `companyContains`, `platformIn`, plus all search parameters |
| `summarize_remote_job_market` | Aggregate unique companies, board counts (`platform`), `remote_scope` split, hybrid count, visa sponsorship mentions, salary disclosure rate, and top eligible locations | `searchQueries`, `platforms`, `eligibleFrom`, `usOnly`, `excludeHybrid`, `postedWithinDays`, `maxTotalJobs` |

## Why does employer-text eligibility proof matter?

Many remote job boards tag postings as "Remote" or "Worldwide" even when the employer's description restricts hiring to one country or timezone. This Actor extracts the employer's own sentence into `eligibility_evidence`, sets `remote_scope` (`worldwide`, `restricted`, or `unknown`), and normalizes `eligible_locations` so AI agents can verify whether a candidate can actually apply before recommending a role.

## What does live sample output look like?

The file [`examples/live-sample-jobs.json`](./examples/live-sample-jobs.json) contains 6 unmodified rows returned by Apify run `J3NLkbDq6VMlJhEp1` (executed `2026-12-25T08:28:23.382Z`, dataset `kBZb889h2zemvxs1n`, `eligibleFrom: ["Germany"]`, `excludeHybrid: true`):

```json
[
  {
    "title": "Senior Product Engineer (m/f/x)",
    "company": "Makersite GmbH",
    "platform": "arbeitnow",
    "remote_scope": "restricted",
    "eligible_locations": ["European Union", "United Kingdom"],
    "work_arrangement": "remote",
    "eligibility_evidence": "…ve solutions through to completion. Residing in and legally permitted to work in the EU/UK.",
    "url": "https://www.arbeitnow.com/jobs/companies/makersite-gmbh/senior-product-engineer-m-f-x-remote-berlin-479100"
  },
  {
    "title": "Remote Office Assistant",
    "company": "Coalition Technologies ",
    "platform": "remotive",
    "remote_scope": "worldwide",
    "eligible_locations": [],
    "work_arrangement": "remote",
    "salary": "$35,3k- $52k",
    "salary_usd_yearly_min": 35300,
    "salary_usd_yearly_max": 52000,
    "eligibility_evidence": "Location: Worldwide",
    "url": "https://remotive.com/remote-jobs/all-others/remote-office-assistant-2085680"
  }
]
```

## How is Remote Jobs Scraper priced on Apify?

Verified `2026-12-25` via the Apify API (`benthepythondev/remote-jobs-aggregator`, Pay per Event):

| Apify Plan Tier | Result (`apify-default-dataset-item`) | Cost per 1,000 Jobs | Actor Start (`apify-actor-start`) | Salary Extracted (`salary-extracted`) |
|---|---|---|---|---|
| Free | `$0.0045` | `$4.50` | `$0.005` / GB | `$0.003` |
| Bronze / Starter | `$0.00405` | `$4.05` | `$0.0045` / GB | `$0.0027` |
| Silver / Scale | `$0.003825` | `$3.825` | `$0.00425` / GB | `$0.00255` |
| Gold / Business | `$0.0036` | `$3.60` | `$0.004` / GB | `$0.0024` |

Pass `maxTotalChargeUsd` (for example `0.25`) to enforce a hard per-call spend cap.

## Frequently asked questions

### Which seven remote job boards are aggregated?
Arbeitnow (`arbeitnow`), Jobicy (`jobicy`), Himalayas (`himalayas`), RemoteOK (`remoteok`), Remotive (`remotive`), Working Nomads (`workingnomads`), and We Work Remotely (`weworkremotely`). None of them require a board API key or login.

### How does `eligibleFrom` work?
Pass one or more country names or ISO-2 codes (for example `["Germany"]` or `["DE", "NL"]`). Worldwide jobs always pass, regional jobs matching your country (such as `European Union`, `Europe`, or `EMEA` for Germany) pass, and US-only or other country-locked postings are dropped.

### Can I run this without Node.js?
Yes. Use `python/remote_jobs_mcp.py` with Python >= 3.10 (zero third-party pip packages) or connect directly to the Hosted Apify MCP endpoint over Streamable HTTP.

## Companion resources

- **Apify Actor:** [https://apify.com/benthepythondev/remote-jobs-aggregator](https://apify.com/benthepythondev/remote-jobs-aggregator)
- **Hosted Apify MCP:** [https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator](https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator)
- **n8n and Make.com Workflow Templates (MIT):** [https://github.com/benthepythondev00/remote-jobs-aggregator-n8n-make-templates](https://github.com/benthepythondev00/remote-jobs-aggregator-n8n-make-templates)
- **Copy-paste agent prompts:** [`prompts.md`](./prompts.md)
