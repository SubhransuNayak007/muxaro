---
name: Security Vulnerability Report (Do NOT Post Publicly)
description: Instructions for privately reporting security vulnerabilities in MUXARO
title: "[DO NOT SUBMIT PUBLICLY] Use Private Security Advisories"
labels: ["security"]
---

> **STOP — DO NOT SUBMIT THIS FORM AS A PUBLIC ISSUE OR PULL REQUEST.**
>
> Publicly disclosing an unpatched vulnerability puts users and self-hosted deployments at risk. Please use GitHub Private Security Advisories below.

## How to Report a Security Vulnerability Privately

1. **GitHub Private Vulnerability Reporting (Preferred):**
   Submit a confidential report directly via:
   https://github.com/SubhransuNayak007/muxaro/security/advisories/new

2. **Security Policy &amp; Disclosure SLA:**
   Review full response commitments (`24h` critical ack / `48h` standard ack / `5-day` triage), scope, and safe-harbor guidelines in [`SECURITY.md`](../../SECURITY.md).

## What to Include in Your Private Advisory
- **Affected component:** `apps/web`, `apps/api`, `apps/media-worker`, `apps/desktop`, `apps/mobile`, `packages/shared`, `packages/source-adapters`, `packages/entitlements`, `security`, or `infra`
- **Vulnerability class:** e.g. SSRF / DNS rebinding, command injection (`ProcessSanitizer`), path traversal (`validateSafePath`), auth / user-ID impersonation, rate-limit bypass, XSS, COOP/COEP boundary issue, or secret exposure
- **Reproduction steps:** Clear instructions or minimal non-destructive proof-of-concept
- **Impact &amp; suggested remediation:** Affected threat model and optional fix notes

Thank you for helping keep MUXARO and its users safe.
