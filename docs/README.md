# MUXARO Engineering & Documentation Index

This index organizes all architecture specs, Copilot harness documents, redesign plans, security models, and QA/SEO reports in [`docs/`](./).

---

## Core Architecture & Agentic Copilot
- [architecture.md](architecture.md) — Monorepo system architecture across Web, Desktop, Android, and Fastify API
- [CURRENT_ARCHITECTURE.md](CURRENT_ARCHITECTURE.md) — Active runtime component boundaries and deployment layout
- [PROCESSING_ARCHITECTURE.md](PROCESSING_ARCHITECTURE.md) — Zero-upload WASM/WebGPU and native FFmpeg pipeline design
- [AI_WORKSPACE_ARCHITECTURE.md](AI_WORKSPACE_ARCHITECTURE.md) — Multi-turn ReAct Copilot, Tool RAG, and Pyodide sandboxing
- [AGENT_HARNESS_SPEC.md](AGENT_HARNESS_SPEC.md) — Plan/Verify/Reflexion agent harness and safety approval gates
- [CONTEXT_ENGINE.md](CONTEXT_ENGINE.md) — Token-budgeted context compaction and hybrid RAG retrieval
- [COPILOT_ARCHITECTURE.md](COPILOT_ARCHITECTURE.md) · [COPILOT_EVALUATION.md](COPILOT_EVALUATION.md) — Copilot runtime & deterministic eval suite
- [MEMORY_SPECIFICATION.md](MEMORY_SPECIFICATION.md) — Workspace memory, file ordinals, and persistent conversation state
- [WORKFLOW_ENGINE.md](WORKFLOW_ENGINE.md) — Typed DAG workflow builder and multi-step tool chaining
- [UNIFIED_FILE_SYSTEM.md](UNIFIED_FILE_SYSTEM.md) — Smart-drop routing and local asset lifecycle
- [MUXARO_COPILOT_ARCHITECTURE_REPORT.pdf](MUXARO_COPILOT_ARCHITECTURE_REPORT.pdf) — Full PDF architecture dossier

## Product Inventory, Design & Roadmaps
- [PRODUCT_INVENTORY.md](PRODUCT_INVENTORY.md) — Complete 634-tool suite inventory
- [EXISTING_TOOL_MATRIX.md](EXISTING_TOOL_MATRIX.md) — Parity matrix across PDF, Media, Image, Data, Dev, Design, Text, and Calc engines
- [FEATURE_DEPENDENCY_MAP.md](FEATURE_DEPENDENCY_MAP.md) & [FEATURE_ROADMAP.md](FEATURE_ROADMAP.md) — Dependency graph & milestone roadmap
- [COMPETITIVE_INTELLIGENCE.md](COMPETITIVE_INTELLIGENCE.md) & [COMPETITIVE_GAP_ANALYSIS.md](COMPETITIVE_GAP_ANALYSIS.md) — Feature & privacy positioning benchmarks
- [plans/2026-12-04-muxaro-from-scratch-redesign-plan.md](plans/2026-12-04-muxaro-from-scratch-redesign-plan.md) — Studio UI & Adaptive Glass redesign specification
- [plans/2026-12-04-muxaro-jellykit-parity-executive-plan.md](plans/2026-12-04-muxaro-jellykit-parity-executive-plan.md) — Expanded 600+ tool parity execution blueprint
- [design/](design/) · [frontend/](frontend/) · [branding/](branding/) — Design system tokens, UI component guides, and brand assets

## Security, Deployment & Quality Verification
- [SECURITY_ASSESSMENT.md](SECURITY_ASSESSMENT.md) & [SECURITY_THREAT_MODEL.md](SECURITY_THREAT_MODEL.md) — SSRF guards, argument sanitization, and zero-egress boundary checks
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) — Vercel web deployment, Electron packaging, Capacitor Android APK, and self-hosted API setup
- [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) & [TOOL_QA_REPORT.md](TOOL_QA_REPORT.md) — Core Web Vitals, Eco Glass vs WebGL metrics, and tool verification logs
- [KNOWN_DEFECTS.md](KNOWN_DEFECTS.md) & [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) — Tracked edge cases and browser memory constraints
- [seo/](seo/) · [audit/](audit/) · [improvements/](improvements/) · [verification/](verification/) — Structured JSON-LD schemas, SEO/GEO specs, and QA logs
