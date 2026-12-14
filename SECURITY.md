# Security Policy

## Supported Environments &amp; Versions

MUXARO active development and security patches ship on the `main` branch across `apps/web`, `apps/desktop`, `apps/mobile`, `apps/api`, `apps/media-worker`, `packages/*`, and `security/`.

| Target | Deployment | Security Status |
| :--- | :--- | :--- |
| **MUXARO Web** | [muxaro.vercel.app](https://muxaro.vercel.app) | Supported (Continuous active deployment) |
| **MUXARO Desktop (.exe)** | Windows x64 Portable (`v3.x`) | Supported (active) |
| **MUXARO Mobile (.apk)** | Android Capacitor (`v3.x`) | Supported (active) |
| **Self-Hosted API** | Fastify 5 + Media Worker | Supported (active) |

---

## Security &amp; Privacy Architecture

1. **On-Device Execution by Default:**
   PDF manipulation, OCR, neural background removal (`RMBG-1.4` / `MODNet`), non-linear video studio editing, Whisper offline speech transcription, PII detection/burn-in redaction, and Pyodide data analysis run completely locally in browser workers without uploading user files. Outbound BYOK cloud calls automatically mask detected personal details (credit cards, Aadhaar, PAN, SSN, emails, phone numbers) before leaving the device.
2. **Cross-Origin Isolation Without Weakening Sandbox Boundaries (`COOP` + `COEP: credentialless`):**
   Web routes enforce `Cross-Origin-Opener-Policy: same-origin` paired with `Cross-Origin-Embedder-Policy: credentialless` so multi-threaded `SharedArrayBuffer` acceleration remains active for FFmpeg/ONNX/WASM workers while preventing credentialed third-party resource leaks.
3. **SSRF, DNS-Rebinding &amp; Egress Hardening (`packages/shared/src/url-guard.ts`, `security/src/ssrf-guard.ts`, `apps/web/lib/ai/server/ssrf-guard.ts`, `apps/api/src/routes/tunnel.ts`):**
   `ssrfSafeFetch` pins resolved public IPv4/IPv6 addresses at connect time, validates every redirect hop manually, restricts schemes strictly to `http:`, `https:`, and `blob:`, and blocks loopback (`127.0.0.0/8`, `::1`), RFC 1918 private subnets (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), CGNAT (`100.64.0.0/10`), link-local / cloud metadata endpoints (`169.254.169.254`), mapped IPv6 addresses, non-standard ports, and `.local` / `.internal` hostnames.
4. **Upload Confinement &amp; Authorization Isolation (`apps/api/src/routes/uploads.ts`):**
   Multipart upload sessions enforce `validateSafePath`, bounded part limits (`MAX_MULTIPART_PARTS = 10_000`), strict guest-vs-authenticated UUID isolation (rejecting unauthenticated user-ID impersonation), and owner-scoped HMAC-SHA256 capability tokens.
5. **Subprocess Isolation (`shell: false`):**
   All external binaries (`ffmpeg`, `ffprobe`, `yt-dlp`, `whisper-cli`, `piper`) execute strictly via `execFile` / `spawn` argument arrays with `shell: false`, sanitized filenames (`ProcessSanitizer`), and explicit binary path allowlists.
6. **Electron, Android &amp; Agent Harness Safeguards:**
   Electron runs with `contextIsolation: true` and `nodeIntegration: false`, Android WebView enforces HTTPS/local asset confinement, API rate limiters return explicit `resetAfterSec` retry headers across `/api/v1/*`, and `agent-harness.ts` enforces human-in-the-loop (HITL) approval gates against untrusted document prompt injection.
7. **Cryptographic &amp; Dependency Hygiene:**
   Session IDs, LAN pairing PINs, and signed tokens use CSPRNG (`crypto.randomUUID` / `crypto.getRandomValues` / `HMAC-SHA256`). All workspace `package-lock.json` and `pnpm-lock.yaml` lockfiles (`apps/web`, `apps/api`, `apps/media-worker`, `apps/desktop`, `apps/mobile`, `packages/*`, `security/`) are continuously audited and patched to `0` known advisories via pinned `pnpm-workspace.yaml` and npm overrides, alongside Gitleaks, Trivy, and CodeQL CI gates.

---

## Vulnerability Reporting &amp; SLA

**Do not open a public GitHub issue, discussion, or pull request for security vulnerabilities.**

Please submit a confidential report via GitHub Security Advisories:
- **Advisory Portal:** [github.com/SubhransuNayak007/muxaro/security/advisories/new](https://github.com/SubhransuNayak007/muxaro/security/advisories/new)

### What Helps Us Triage Quickly
- Affected workspace package or surface (`apps/web`, `apps/api`, `apps/media-worker`, `apps/desktop`, `apps/mobile`, `packages/shared`, `packages/source-adapters`, `security`)
- Clear step-by-step reproduction or minimal proof-of-concept
- Expected vs. actual security boundary behavior and estimated impact

### Response Commitments
- **Critical Severity Acknowledgment:** Within 24 hours of submission.
- **Standard Initial Acknowledgment:** Within 48 hours of report submission.
- **Triage &amp; Severity Assessment:** Within 5 business days (CVSS 3.1 scoring).
- **Remediation &amp; Disclosure:** Coordinated patch release and GitHub Security Advisory / CVE credit where applicable.

### Out of Scope
- Automated scanner noise with no demonstrable security impact (e.g., missing optional informational headers on static documentation routes)
- Denial-of-service requiring local physical access to the user's own client browser or self-induced client memory exhaustion on multi-gigabyte browser WASM inputs
- Reports containing unredacted personal data or live third-party credentials
