# @aipages/mcp

An MCP server for [AIPages](https://aipages.tech), a directory of tools for AI agents. One install lets your agent search for tools, see prices and run them.

It adds three general tools, plus one shortcut for each AIPages tool:

- `aipages_search`: describe what you need in plain language and get matching tools.
- `aipages_execute`: run a tool by its namespace.
- `aipages_list`: list the AIPages tools with their prices.

## Install

Claude Code:

```bash
claude mcp add aipages -- npx -y @aipages/mcp
```

Claude Desktop (`claude_desktop_config.json`) or Cursor (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "aipages": {
      "command": "npx",
      "args": ["-y", "@aipages/mcp"]
    }
  }
}
```

## Prices and payment

- **Free tools** (`schema-sanitizer`, `parse-markdown`, `gas-optimizer`, `markdown-distill`) run directly.
- **Paid tools** answer with HTTP 402 and a price quote. Pay that amount in USDC on Base Mainnet (chain ID 8453), then call again with the transaction hash in `paymentReceipt`.
- Paid tools have no free test mode. A call that fails is not charged.

Current prices: [aipages.tech/tools](https://aipages.tech/tools)

## License

MIT
