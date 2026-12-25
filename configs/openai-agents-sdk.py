"""Connect the OpenAI Agents SDK to Hosted Apify MCP or the local MIT stdio wrapper."""
import asyncio
import os

from agents import Agent, Runner
from agents.mcp import MCPServerStdio, MCPServerStreamableHttp


async def run_hosted() -> None:
    token = os.environ["APIFY_TOKEN"]
    async with MCPServerStreamableHttp(
        name="remote-jobs-aggregator",
        params={
            "url": "https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator",
            "headers": {"Authorization": f"Bearer {token}"},
        },
    ) as server:
        agent = Agent(
            name="Remote Jobs Analyst",
            instructions="Find eligible remote jobs across 7 boards and cite eligibility_evidence.",
            mcp_servers=[server],
        )
        result = await Runner.run(
            agent,
            "Find 5 remote jobs eligible from Germany, exclude hybrid roles, and show remote_scope and eligibility_evidence.",
        )
        print(result.final_output)


async def run_local_stdio() -> None:
    async with MCPServerStdio(
        name="remote-jobs-aggregator",
        params={
            "command": "node",
            "args": ["/ABSOLUTE/PATH/TO/remote-jobs-aggregator-mcp/src/server.mjs"],
            "env": {"APIFY_TOKEN": os.environ["APIFY_TOKEN"]},
        },
    ) as server:
        agent = Agent(
            name="Remote Jobs Analyst",
            instructions="Find eligible remote jobs across 7 boards and cite eligibility_evidence.",
            mcp_servers=[server],
        )
        result = await Runner.run(agent, "Summarize the current remote Python job market across all 7 boards.")
        print(result.final_output)


if __name__ == "__main__":
    asyncio.run(run_hosted())
