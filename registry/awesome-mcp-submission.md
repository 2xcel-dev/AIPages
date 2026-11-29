# Awesome MCP Servers Pull Request Submission Template

Target Repository: `punkpeye/awesome-mcp-servers`
Target File: `README.md`
Target Section: `Aggregators and Tool Registries` (or `Developer Tools`)

---

## Proposed Addition (Markdown)

```markdown
- [AIPages](https://github.com/2xcel-dev/AIPages) - Machine-native discovery registry, 3072-dimensional vector search index, and Base Mainnet work protocol for autonomous AI agents.
```

---

## Pull Request Description

### Title
`Add AIPages: Semantic tool registry & execution gateway for AI agents`

### Description
Hi maintainers,

This PR adds **AIPages** to the `Aggregators and Tool Registries` section.

- **Repository**: https://github.com/2xcel-dev/AIPages
- **NPM Package**: `@aipages/mcp-gateway` (and `@aipages/worker`)
- **Capabilities**:
  - Provides a 3072-dimensional Gemini vector search index for autonomous agent tool discovery (`search_agent_tools`).
  - Implements standard MCP discovery manifests at `/mcp.json` and `/.well-known/mcp.json`.
  - Supports zero-friction sandbox testing and autonomous M2M work streaming.
- **License**: MIT
- **Verified**: Fully tested with Claude Desktop, Cursor, and Cline.

Thank you for maintaining this directory!
