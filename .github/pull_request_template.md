## Summary
Describe the changes introduced in this pull request, why they are needed, and any user-facing behavior updates.

## Related Issues
Closes #(issue)

## Type of Change
- [ ] Bug fix (non-breaking change that resolves an issue)
- [ ] New feature (non-breaking change that adds functionality)
- [ ] UI / UX polish (Apple-grade responsiveness, dark/light tokens, Hallmark invariants)
- [ ] Security hardening or vulnerability fix
- [ ] Breaking change (fix or feature causing existing behavior or API contracts to change)
- [ ] Documentation, workflows, or CI/CD improvement
- [ ] Refactoring or performance optimization

## Affected Areas
- [ ] `apps/web`
- [ ] `apps/api`
- [ ] `apps/media-worker`
- [ ] `apps/desktop` / `apps/mobile`
- [ ] `packages/shared`
- [ ] `packages/entitlements` / `packages/source-adapters`
- [ ] `security`
- [ ] `infra` / `.github`
- [ ] `docs`

## Verification & Testing
Confirm every applicable check passed locally after your final edit:
- [ ] `npm --prefix packages/shared test`
- [ ] `npm --prefix packages/source-adapters test`
- [ ] `npm --prefix apps/api run typecheck && npm --prefix apps/api test`
- [ ] `apps/media-worker` sanitizer & worker tests
- [ ] `npm --prefix apps/web run lint` (TypeScript + `transition: all` + path portability checks)
- [ ] `node --test "apps/web/lib/__tests__/*.mjs" "apps/web/lib/ai/__tests__/*.mjs"`
- [ ] Live browser verification across Desktop (`1280x800`) and Mobile (`412x915`) in Dark & Light modes (`0` console errors, `0` failed requests, `0` overflow)

```text
Paste exact verification summary or command exit status here
```

## Security, Privacy & UI Checklist
- [ ] No secrets, API keys, tokens, `.env` files, or personal data committed
- [ ] All user-supplied URLs and file paths enforce `ssrfSafeFetch`, `validateSafePath`, and `ProcessSanitizer` (`shell: false`)
- [ ] COOP/COEP (`credentialless`) and Web Worker boundaries remain intact
- [ ] Zero `transition: all`, zero dark-on-dark/light-on-light contrast gaps, and zero horizontal overflow
- [ ] Documentation (`README.md`, `SECURITY.md`, `CHANGELOG.md`, `.env.example`) updated where applicable

## Screenshots / Screen Recordings (Required for UI Changes)
Attach verified desktop (`1280x800`) and mobile (`412x915`) captures showing both light and dark states where relevant.
