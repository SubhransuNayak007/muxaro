# Muxaro defensive security review

Date: 2026-12-12

## Scope

This review covered the checked-out API and web source, dependency lockfiles, and focused local regression checks. It did not send traffic to the deployed site, attempt account or administrator access, run a load test, or inspect hosting secrets and edge configuration. Those boundaries avoid risking service availability and production data.

## Findings addressed

- **Critical — caller-controlled identity:** the API accepted `x-user-id` and UUID bearer values as authenticated identities. Authentication now requires a validated server-side session; guest identity is derived from the server-issued guest cookie. Added regression coverage for upload quota bypass attempts.
- **High — SSRF and response exhaustion:** the AI fetch path used a separate URL check followed by an ordinary fetch, leaving a DNS rebinding window and no actual response-size limit. It now uses the shared DNS-pinned SSRF-safe fetcher with response caps.
- **High — MCP credential forwarding:** MCP relay requests no longer follow redirects, preventing authorization headers from reaching a redirect target. Relay responses are capped at 1 MiB.
- **High — research data disclosure:** removed the unauthenticated endpoint that listed all research jobs and their prompts/results. New job identifiers use 256 bits of randomness.
- **High — trusted proxy spoofing:** rate limiting now uses Fastify's resolved client IP and the API trusts forwarding headers only from `TRUST_PROXY_ALLOWLIST` entries.
- **High — origin/host poisoning:** upload URL generation ignores untrusted forwarded-host and custom public-origin headers; it uses configured or explicitly known origins.
- **Medium — permissive production CORS:** production origins are restricted to explicit configured or first-party origins; broad wildcard and arbitrary preview-domain matching were removed.
- **Medium — legacy identity tokens:** synthetic `usr_*` and `session_*` identity tokens are accepted only outside production.
- **Dependency advisories:** upgraded jsPDF and patched lockfile dependencies. Full `npm audit --audit-level=moderate` reports zero vulnerabilities for both `apps/api` and `apps/web`.
- **Previously disclosed local API key:** rotated `MUXARO_API_KEY` in the ignored local `apps/web/.env.local` without printing its replacement. The hosting provider's environment variable must also be updated if it uses this key.

## Production items that remain unverified

- `SESSION_SECRET` and `SIGNED_TOKEN_SECRET` must be set to independent, random values of at least 32 characters in the production API environment. The code now logs validation errors without printing secret values or refusing startup, to avoid causing an unplanned outage. Until the hosting environment is checked, weak fallback secrets remain a possible production risk.
- Configure `TRUST_PROXY_ALLOWLIST` with only the actual API ingress proxy addresses/CIDRs. The source defaults to trusting no proxy headers; the deployment's actual value was unavailable for inspection.
- Confirm the deployed `MUXARO_API_KEY` was rotated, and check that database, storage, AI provider, and administrator bootstrap secrets are stored only in the hosting secret manager and are not shared with browser code.
- Confirm administrator access uses a unique account, verified MFA, and CSRF protection in the deployed environment. The source protects admin routes with role, MFA, CSRF, and rate-limit checks; live credentials and access were not tested.
- Confirm the deployed API is not using ephemeral local storage for user data. Production config validation warns when R2 is absent, but the hosting configuration was not available to inspect.

## Verification

- API and web TypeScript checks passed.
- 5 targeted API identity, upload-origin, and SSRF route regressions passed.
- 7 SSRF guard tests passed, including DNS rebinding coverage.
- Full npm audit reported zero known vulnerabilities for both workspaces.

## Assessment

Several serious source-level issues were fixed and covered with local regressions. This is not a certification that the deployed service is secure: production secrets, proxy trust, administrator setup, storage, network exposure, and runtime behavior still require environment access and a separately authorized, availability-safe production assessment.
