import json
import pathlib
import sys
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "python"))

import remote_jobs_mcp as mcp  # noqa: E402

SAMPLE_PATH = REPO_ROOT / "examples" / "live-sample-jobs.json"


class TestRemoteJobsMcpPython(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.sample_rows = json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))

    def test_initialize_and_tools_list(self) -> None:
        init = mcp.handle_rpc_message({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
        self.assertEqual(init["result"]["protocolVersion"], mcp.PROTOCOL_VERSION)
        tools = mcp.handle_rpc_message({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
        self.assertEqual(len(tools["result"]["tools"]), 4)

    def test_normalize_and_filter_and_summary(self) -> None:
        payload, max_charge = mcp.normalize_actor_input(
            {"eligibleFrom": ["Germany"], "excludeHybrid": True, "maxTotalChargeUsd": 0.3, "monitorId": "eu-daily"},
            force_only_new=True,
        )
        self.assertEqual(payload["onlyNew"], True)
        self.assertEqual(payload["monitorId"], "eu-daily")
        self.assertEqual(max_charge, 0.3)

        worldwide = mcp.filter_job_rows(self.sample_rows, {"remoteScopeIn": ["worldwide"], "requireSalary": True})
        self.assertEqual(len(worldwide), 1)
        self.assertEqual(worldwide[0]["title"], "Remote Office Assistant")

        summary = mcp.summarize_job_rows(self.sample_rows)
        self.assertEqual(summary["totalJobs"], 6)
        self.assertEqual(summary["uniqueCompanies"], 6)
        self.assertEqual(summary["byRemoteScope"]["worldwide"], 1)
        self.assertEqual(summary["byRemoteScope"]["restricted"], 5)

    def test_tools_call_with_mock_http(self) -> None:
        captured = {}

        def fake_post(url: str, headers: dict[str, str], body: bytes) -> tuple[int, bytes]:
            captured["url"] = url
            captured["headers"] = headers
            captured["body"] = json.loads(body.decode("utf-8"))
            return 200, json.dumps(self.sample_rows).encode("utf-8")

        resp = mcp.handle_rpc_message(
            {
                "jsonrpc": "2.0",
                "id": 9,
                "method": "tools/call",
                "params": {
                    "name": "summarize_remote_job_market",
                    "arguments": {"eligibleFrom": ["Germany"], "maxTotalJobs": 6, "maxTotalChargeUsd": 0.25},
                },
            },
            token="tok_xyz",
            http_post=fake_post,
        )
        self.assertFalse(resp["result"]["isError"])
        self.assertIn("maxTotalChargeUsd=0.25", captured["url"])
        self.assertEqual(captured["headers"]["Authorization"], "Bearer tok_xyz")
        self.assertEqual(resp["result"]["structuredContent"]["summary"]["totalJobs"], 6)

    def test_bundle_manifests_and_hygiene(self) -> None:
        server_json = json.loads((REPO_ROOT / "server.json").read_text(encoding="utf-8"))
        self.assertEqual(server_json["name"], "io.github.benthepythondev00/remote-jobs-aggregator")
        self.assertEqual(server_json["websiteUrl"], mcp.ACTOR_URL)

        schema = json.loads((REPO_ROOT / "schema.jsonld").read_text(encoding="utf-8"))
        self.assertEqual(schema["@context"], "https://schema.org")
        self.assertEqual(schema["@graph"][0]["@type"], "SoftwareSourceCode")

        for path in REPO_ROOT.rglob("*"):
            if not path.is_file() or "__pycache__" in path.parts or ".git" in path.parts:
                continue
            rel = path.relative_to(REPO_ROOT).as_posix()
            if rel.startswith(("examples/", "tests/")):
                continue
            text = path.read_text(encoding="utf-8", errors="ignore")
            self.assertNotIn("\u2014", text, f"em dash found in {rel}")
            self.assertNotIn("\u2013", text, f"en dash found in {rel}")


if __name__ == "__main__":
    unittest.main()
