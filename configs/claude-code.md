# Claude Code Setup

## Hosted Apify MCP (Streamable HTTP)

```bash
claude mcp add --transport http remote-jobs-aggregator \
  "https://mcp.apify.com/?actors=benthepythondev/remote-jobs-aggregator" \
  --header "Authorization: Bearer $APIFY_TOKEN"
```

## Local MIT stdio wrapper (Node.js)

```bash
claude mcp add --transport stdio remote-jobs-aggregator \
  -e APIFY_TOKEN="$APIFY_TOKEN" \
  -- node /ABSOLUTE/PATH/TO/remote-jobs-aggregator-mcp/src/server.mjs
```
