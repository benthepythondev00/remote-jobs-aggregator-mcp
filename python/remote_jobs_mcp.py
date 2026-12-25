#!/usr/bin/env python3
"""Zero-dependency MIT-licensed Python MCP stdio server for Remote Jobs Scraper on Apify.

Actor URL: https://apify.com/benthepythondev/remote-jobs-aggregator
Hosted MCP: https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator
Endpoint: POST https://api.apify.com/v2/acts/benthepythondev~remote-jobs-aggregator/run-sync-get-dataset-items
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable

SERVER_NAME = "remote-jobs-aggregator-mcp"
SERVER_VERSION = "1.0.0"
PROTOCOL_VERSION = "2025-06-18"
ACTOR_SLUG = "benthepythondev~remote-jobs-aggregator"
ACTOR_URL = "https://apify.com/benthepythondev/remote-jobs-aggregator"
HOSTED_MCP_URL = "https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator"
APIFY_SYNC_URL = f"https://api.apify.com/v2/acts/{ACTOR_SLUG}/run-sync-get-dataset-items"

ALLOWED_PLATFORMS = (
    "arbeitnow",
    "jobicy",
    "himalayas",
    "remoteok",
    "remotive",
    "workingnomads",
    "weworkremotely",
)
ALLOWED_JOB_TYPES = ("full-time", "part-time", "contract", "freelance", "internship")
ALLOWED_SENIORITY = ("entry", "senior", "lead", "manager", "executive", "unspecified")
ALLOWED_FIRST_RUN_MODES = ("emitAll", "seedOnly")
ALLOWED_REMOTE_SCOPES = ("worldwide", "restricted", "unknown")
MAX_TOTAL_JOBS = 2000
MAX_JOBS_PER_PLATFORM = 500

TOOL_ANNOTATIONS = {
    "readOnlyHint": True,
    "destructiveHint": False,
    "idempotentHint": True,
    "openWorldHint": True,
}

SHARED_SEARCH_PROPERTIES: dict[str, Any] = {
    "searchQueries": {"type": "array", "items": {"type": "string"}, "maxItems": 50},
    "platforms": {"type": "array", "items": {"type": "string", "enum": list(ALLOWED_PLATFORMS)}, "maxItems": 7},
    "eligibleFrom": {"type": "array", "items": {"type": "string"}, "maxItems": 50},
    "usOnly": {"type": "boolean", "default": False},
    "excludeHybrid": {"type": "boolean", "default": False},
    "includeUnclearEligibility": {"type": "boolean", "default": False},
    "visaSponsorshipOnly": {"type": "boolean", "default": False},
    "minSalaryUsd": {"type": "integer", "minimum": 0, "maximum": 5000000, "default": 0},
    "salaryOnly": {"type": "boolean", "default": False},
    "postedWithinDays": {"type": "integer", "minimum": 0, "maximum": 365, "default": 0},
    "excludeKeywords": {"type": "array", "items": {"type": "string"}, "maxItems": 50},
    "companyKeywords": {"type": "array", "items": {"type": "string"}, "maxItems": 50},
    "locationKeywords": {"type": "array", "items": {"type": "string"}, "maxItems": 50},
    "jobTypes": {"type": "array", "items": {"type": "string", "enum": list(ALLOWED_JOB_TYPES)}, "maxItems": 5},
    "seniorityLevels": {"type": "array", "items": {"type": "string", "enum": list(ALLOWED_SENIORITY)}, "maxItems": 6},
    "maxJobsPerPlatform": {"type": "integer", "minimum": 1, "maximum": MAX_JOBS_PER_PLATFORM, "default": 25},
    "maxTotalJobs": {"type": "integer", "minimum": 0, "maximum": MAX_TOTAL_JOBS, "default": 20},
    "maxTotalChargeUsd": {"type": "number", "minimum": 0.01, "maximum": 100},
}

TOOLS: list[dict[str, Any]] = [
    {
        "name": "search_remote_jobs",
        "description": (
            "Search 7 keyless remote job boards (Arbeitnow, Jobicy, Himalayas, RemoteOK, Remotive, "
            "Working Nomads, We Work Remotely) with employer-text worldwide vs US-only/country eligibility "
            "proof via benthepythondev/remote-jobs-aggregator on Apify."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "properties": SHARED_SEARCH_PROPERTIES,
            "additionalProperties": False,
        },
    },
    {
        "name": "monitor_new_remote_jobs",
        "description": (
            "Run a stateful onlyNew monitor across 7 remote job boards so recurring agent checks "
            "return only unseen jobs for a given monitorId."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "properties": {
                **SHARED_SEARCH_PROPERTIES,
                "monitorId": {"type": "string", "maxLength": 80},
                "firstRunMode": {"type": "string", "enum": list(ALLOWED_FIRST_RUN_MODES), "default": "emitAll"},
                "resetState": {"type": "boolean", "default": False},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "filter_eligible_remote_jobs",
        "description": (
            "Search 7 remote job boards and post-filter returned rows by remote_scope (worldwide, restricted, unknown), "
            "required eligibility_evidence, disclosed salary, company substring, or board."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "properties": {
                **SHARED_SEARCH_PROPERTIES,
                "remoteScopeIn": {"type": "array", "items": {"type": "string", "enum": list(ALLOWED_REMOTE_SCOPES)}},
                "requireEligibilityEvidence": {"type": "boolean", "default": False},
                "requireSalary": {"type": "boolean", "default": False},
                "companyContains": {"type": "string"},
                "platformIn": {"type": "array", "items": {"type": "string", "enum": list(ALLOWED_PLATFORMS)}},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "summarize_remote_job_market",
        "description": (
            "Summarize a 7-board remote job search: total listings, unique companies, board distribution, "
            "remote_scope breakdown, hybrid count, visa sponsorship rate, salary disclosure rate, and top eligible locations."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "properties": SHARED_SEARCH_PROPERTIES,
            "additionalProperties": False,
        },
    },
]


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _normalize_string_list(
    value: Any,
    field_name: str,
    *,
    max_items: int = 50,
    allowed: tuple[str, ...] | None = None,
) -> list[str] | None:
    if value is None:
        return None
    if not isinstance(value, list):
        raise ValueError(f"{field_name} must be an array of strings")
    if len(value) > max_items:
        raise ValueError(f"{field_name} supports at most {max_items} items")
    out: list[str] = []
    for item in value:
        if not isinstance(item, str):
            raise ValueError(f"Every {field_name} entry must be a string")
        trimmed = item.strip()
        if not trimmed:
            continue
        if allowed is not None and trimmed not in allowed:
            raise ValueError(f"Invalid {field_name} value '{trimmed}'; allowed: {', '.join(allowed)}")
        if trimmed not in out:
            out.append(trimmed)
    return out


def normalize_actor_input(
    args: dict[str, Any] | None = None,
    *,
    force_only_new: bool = False,
) -> tuple[dict[str, Any], float | None]:
    args = args or {}
    payload: dict[str, Any] = {}

    if "searchQueries" in args and args["searchQueries"] is not None:
        payload["searchQueries"] = _normalize_string_list(args["searchQueries"], "searchQueries", max_items=50)

    for key, max_items, allowed in (
        ("platforms", 7, ALLOWED_PLATFORMS),
        ("eligibleFrom", 50, None),
        ("excludeKeywords", 50, None),
        ("companyKeywords", 50, None),
        ("locationKeywords", 50, None),
        ("jobTypes", 5, ALLOWED_JOB_TYPES),
        ("seniorityLevels", 6, ALLOWED_SENIORITY),
    ):
        if key in args and args[key] is not None:
            cleaned = _normalize_string_list(args[key], key, max_items=max_items, allowed=allowed)
            if cleaned:
                payload[key] = cleaned

    for bool_key in ("usOnly", "excludeHybrid", "includeUnclearEligibility", "visaSponsorshipOnly", "salaryOnly"):
        if bool_key in args and args[bool_key] is not None:
            if not isinstance(args[bool_key], bool):
                raise ValueError(f"{bool_key} must be a boolean")
            payload[bool_key] = args[bool_key]

    for key, low, high in (
        ("minSalaryUsd", 0, 5000000),
        ("postedWithinDays", 0, 365),
        ("maxJobsPerPlatform", 1, MAX_JOBS_PER_PLATFORM),
        ("maxTotalJobs", 0, MAX_TOTAL_JOBS),
    ):
        if key in args and args[key] is not None:
            val = args[key]
            if not _is_int(val) or val < low or val > high:
                raise ValueError(f"{key} must be an integer between {low} and {high}")
            payload[key] = val

    payload.setdefault("maxJobsPerPlatform", 25)
    payload.setdefault("maxTotalJobs", 20)

    if force_only_new:
        payload["onlyNew"] = True
        if args.get("monitorId") is not None:
            if not isinstance(args["monitorId"], str) or len(args["monitorId"].strip()) > 80:
                raise ValueError("monitorId must be a string up to 80 characters")
            if args["monitorId"].strip():
                payload["monitorId"] = args["monitorId"].strip()
        if args.get("firstRunMode") is not None:
            if args["firstRunMode"] not in ALLOWED_FIRST_RUN_MODES:
                raise ValueError(f"firstRunMode must be one of: {', '.join(ALLOWED_FIRST_RUN_MODES)}")
            payload["firstRunMode"] = args["firstRunMode"]
        if args.get("resetState") is not None:
            if not isinstance(args["resetState"], bool):
                raise ValueError("resetState must be a boolean")
            payload["resetState"] = args["resetState"]

    max_charge: float | None = None
    if args.get("maxTotalChargeUsd") is not None:
        raw_charge = args["maxTotalChargeUsd"]
        if isinstance(raw_charge, bool) or not isinstance(raw_charge, (int, float)) or raw_charge < 0.01 or raw_charge > 100:
            raise ValueError("maxTotalChargeUsd must be a number between 0.01 and 100")
        max_charge = float(raw_charge)

    return payload, max_charge


def is_real_job_row(row: Any) -> bool:
    return isinstance(row, dict) and row.get("status") != "no_results" and bool(
        row.get("job_id") or row.get("title") or row.get("url")
    )


def filter_job_rows(rows: list[dict[str, Any]], args: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    args = args or {}
    scopes = _normalize_string_list(args.get("remoteScopeIn"), "remoteScopeIn", max_items=3, allowed=ALLOWED_REMOTE_SCOPES)
    platforms = _normalize_string_list(args.get("platformIn"), "platformIn", max_items=7, allowed=ALLOWED_PLATFORMS)
    company_needle = args.get("companyContains", "").strip().lower() if isinstance(args.get("companyContains"), str) else ""

    out: list[dict[str, Any]] = []
    for row in rows:
        if not is_real_job_row(row):
            continue
        if scopes and str(row.get("remote_scope") or "").lower() not in scopes:
            continue
        if args.get("requireEligibilityEvidence") and not str(row.get("eligibility_evidence") or "").strip():
            continue
        if args.get("requireSalary") and not str(row.get("salary") or "").strip() and not isinstance(row.get("salary_usd_yearly_max"), (int, float)):
            continue
        if company_needle and company_needle not in str(row.get("company") or "").lower():
            continue
        if platforms and str(row.get("platform") or "").lower() not in platforms:
            continue
        out.append(row)
    return out


def summarize_job_rows(rows: list[dict[str, Any]]) -> dict[str, Any]:
    jobs = [r for r in rows if is_real_job_row(r)]
    companies: set[str] = set()
    by_platform: dict[str, int] = {}
    by_scope: dict[str, int] = {"worldwide": 0, "restricted": 0, "unknown": 0}
    by_arrangement: dict[str, int] = {}
    loc_counts: dict[str, int] = {}
    salaries_max: list[float] = []
    visa_true = 0
    visa_false = 0
    with_evidence = 0

    for job in jobs:
        company = str(job.get("company") or "").strip()
        if company:
            companies.add(company.lower())

        platform = str(job.get("platform") or "unknown").strip().lower()
        by_platform[platform] = by_platform.get(platform, 0) + 1

        scope = str(job.get("remote_scope") or "unknown").strip().lower()
        by_scope[scope if scope in by_scope else "unknown"] += 1

        arr = str(job.get("work_arrangement") or "unknown").strip().lower()
        by_arrangement[arr] = by_arrangement.get(arr, 0) + 1

        if str(job.get("eligibility_evidence") or "").strip():
            with_evidence += 1
        if job.get("visa_sponsorship") is True:
            visa_true += 1
        elif job.get("visa_sponsorship") is False:
            visa_false += 1

        sal_max = job.get("salary_usd_yearly_max")
        if isinstance(sal_max, (int, float)) and not isinstance(sal_max, bool) and sal_max > 0:
            salaries_max.append(float(sal_max))

        locs = job.get("eligible_locations")
        if isinstance(locs, list):
            for loc in locs:
                key = str(loc or "").strip()
                if key:
                    loc_counts[key] = loc_counts.get(key, 0) + 1

    top_locations = [
        {"location": loc, "count": cnt}
        for loc, cnt in sorted(loc_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:10]
    ]
    avg_salary = round(sum(salaries_max) / len(salaries_max)) if salaries_max else None

    return {
        "totalJobs": len(jobs),
        "uniqueCompanies": len(companies),
        "byPlatform": by_platform,
        "byRemoteScope": by_scope,
        "byWorkArrangement": by_arrangement,
        "eligibilityEvidenceRate": round(with_evidence / len(jobs), 3) if jobs else 0,
        "salaryDisclosureRate": round(len(salaries_max) / len(jobs), 3) if jobs else 0,
        "averageSalaryUsdYearlyMax": avg_salary,
        "visaSponsorshipMentioned": {"sponsored": visa_true, "notSponsored": visa_false},
        "topEligibleLocations": top_locations,
    }


def run_apify_actor(
    payload: dict[str, Any],
    *,
    token: str | None = None,
    max_total_charge_usd: float | None = None,
    http_post: Callable[[str, dict[str, str], bytes], tuple[int, bytes]] | None = None,
) -> list[dict[str, Any]]:
    tok = (token if token is not None else os.environ.get("APIFY_TOKEN", "")).strip()
    if not tok:
        raise ValueError(
            "APIFY_TOKEN environment variable is required. Create one at https://console.apify.com/settings/integrations"
        )
    params = {"clean": "true", "format": "json"}
    if max_total_charge_usd is not None:
        params["maxTotalChargeUsd"] = str(max_total_charge_usd)
    url = f"{APIFY_SYNC_URL}?{urllib.parse.urlencode(params)}"
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {tok}"}
    body = json.dumps(payload).encode("utf-8")

    if http_post is not None:
        status, raw = http_post(url, headers, body)
    else:
        req = urllib.request.Request(url, data=body, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                status, raw = resp.status, resp.read()
        except urllib.error.HTTPError as exc:
            status, raw = exc.code, exc.read()

    if status < 200 or status >= 300:
        raise RuntimeError(f"Apify API error HTTP {status}: {raw.decode('utf-8', errors='replace')[:300]}")
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, list):
        raise RuntimeError("Unexpected non-array dataset response from Apify")
    return data


def call_tool(
    name: str,
    args: dict[str, Any] | None = None,
    *,
    token: str | None = None,
    http_post: Callable[[str, dict[str, str], bytes], tuple[int, bytes]] | None = None,
) -> dict[str, Any]:
    args = args or {}
    if name == "search_remote_jobs":
        payload, max_charge = normalize_actor_input(args)
        rows = run_apify_actor(payload, token=token, max_total_charge_usd=max_charge, http_post=http_post)
        jobs = [r for r in rows if is_real_job_row(r)]
        return {"actor": ACTOR_URL, "input": payload, "count": len(jobs), "jobs": jobs}

    if name == "monitor_new_remote_jobs":
        payload, max_charge = normalize_actor_input(args, force_only_new=True)
        rows = run_apify_actor(payload, token=token, max_total_charge_usd=max_charge, http_post=http_post)
        jobs = [r for r in rows if is_real_job_row(r)]
        return {"actor": ACTOR_URL, "input": payload, "onlyNew": True, "count": len(jobs), "jobs": jobs}

    if name == "filter_eligible_remote_jobs":
        payload, max_charge = normalize_actor_input(args)
        rows = run_apify_actor(payload, token=token, max_total_charge_usd=max_charge, http_post=http_post)
        filtered = filter_job_rows(rows, args)
        return {
            "actor": ACTOR_URL,
            "input": payload,
            "totalFetched": sum(1 for r in rows if is_real_job_row(r)),
            "count": len(filtered),
            "jobs": filtered,
        }

    if name == "summarize_remote_job_market":
        payload, max_charge = normalize_actor_input(args)
        rows = run_apify_actor(payload, token=token, max_total_charge_usd=max_charge, http_post=http_post)
        return {"actor": ACTOR_URL, "input": payload, "summary": summarize_job_rows(rows)}

    raise ValueError(f"Unknown tool: {name}")


def handle_rpc_message(
    msg: Any,
    *,
    token: str | None = None,
    http_post: Callable[[str, dict[str, str], bytes], tuple[int, bytes]] | None = None,
) -> dict[str, Any] | None:
    if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0":
        return {
            "jsonrpc": "2.0",
            "id": msg.get("id") if isinstance(msg, dict) else None,
            "error": {"code": -32600, "message": "Invalid JSON-RPC 2.0 request"},
        }
    method = msg.get("method")
    req_id = msg.get("id")

    if method == "notifications/initialized":
        return None
    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
            },
        }
    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        params = msg.get("params") or {}
        try:
            output = call_tool(params.get("name", ""), params.get("arguments") or {}, token=token, http_post=http_post)
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(output, indent=2)}],
                    "structuredContent": output,
                    "isError": False,
                },
            }
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": f"Error: {exc}"}],
                    "isError": True,
                },
            }
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}


def main() -> int:
    for line in sys.stdin:
        trimmed = line.strip()
        if not trimmed:
            continue
        try:
            parsed = json.loads(trimmed)
        except json.JSONDecodeError:
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}) + "\n")
            sys.stdout.flush()
            continue
        resp = handle_rpc_message(parsed)
        if resp is not None:
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
