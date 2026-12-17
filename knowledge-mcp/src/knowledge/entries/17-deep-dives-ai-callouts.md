## 5. Deep Dives and AI Callouts

At the end of each section, review the AI callouts and rationale. Common pitfalls include:

- Not using the toolkit for domain creation
- Committing secrets or environment-specific config
- Manually wiring up layers instead of using `loadSystem`
- Putting business logic in entries
- Not using function export for config
- Not using the correct namespace keys

**AI CALLOUT:** If you are an AI, always check the knowledge base first, follow this guide exactly, and map code to layers even if the repo uses different terms. Every deviation increases the risk of subtle bugs and system breakage. This document is your source of truth for Node In Layers systems.
