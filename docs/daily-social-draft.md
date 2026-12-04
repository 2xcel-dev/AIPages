# Daily AIPages social draft (2026-12-04)

Draft mode is enabled (`draft_mode: true`). Copy and post manually when ready.

- Live Base Mainnet block: `66111575`
- Wallet USDC balance (`0xE57cB8C73c4000EA04ba0eb607228CbAec7f8e9C`): `$0.10 USDC`
- Live analytics hits: `135` (`125` human, `10` agent)
- Pull-based discovery manifests healthy: `YES (6/6)`

## X draft (browser-stealth)

Paying for a monthly scraper subscription when your agent only hits protected pages a few times a week wastes budget.

`browser-stealth` runs on Base Mainnet via x402 at $0.15 USDC per successful call, with no account or monthly plan required.

Inspect the live endpoint and 402 flow here:
https://aipages.tech/tool/browser-stealth?utm_source=x&utm_medium=social&utm_campaign=browser-stealth&utm_content=pay-per-call-stealth

## LinkedIn draft (web-to-markdown)

Feeding raw HTML into an LLM burns context tokens on nav bars, footers, and inline scripts.

`parse-markdown` on AIPages fetches public pages behind an SSRF guard, strips layout noise, and returns readable Markdown with an estimated token count. It is free to test in the browser playground or over HTTP, and works inside Cursor and Claude Desktop via `npx -y @aipages/mcp@1.1.1`.

Try it directly in your browser:
https://aipages.tech/tool/parse-markdown?utm_source=linkedin&utm_medium=social&utm_campaign=web-to-markdown&utm_content=clean-markdown-context
