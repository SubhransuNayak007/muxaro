# Contributing to MUXARO

Contributions to **MUXARO** are welcome across Web, Windows Desktop, Android Mobile, and the self-hostable API stack.

---

## Prerequisites

- **Node.js `24.x`** and **npm `>= 10`**
- **Optional (Desktop/Android native builds):** Android Studio JBR / JDK 21 + Android SDK (for `.apk` builds), `ffmpeg` / `yt-dlp`

---

## Local Setup

```bash
git clone https://github.com/SubhransuNayak007/muxaro.git
cd muxaro

# Install & run the Web Studio
npm --prefix apps/web ci
npm --prefix apps/web run dev
```

---

## Required Checks Before Opening a PR

```bash
# 1. Core shared & source-adapter suites
npm --prefix packages/shared test
npm --prefix packages/source-adapters test

# 2. Fastify API typecheck & integration/security suites
npm --prefix apps/api run typecheck
npm --prefix apps/api test

# 3. Web TypeScript check + Hallmark UI/portability lint
npm --prefix apps/web run lint

# 4. Web unit, Worker/Video/Security & AI Harness suites
node --test "apps/web/lib/__tests__/*.mjs" "apps/web/lib/ai/__tests__/*.mjs"

# 5. Desktop TypeScript check & static web export
npm --prefix apps/desktop run build:ts
STATIC_EXPORT=1 npm --prefix apps/web run build
```

---

## Coding, Security &amp; Apple-Grade UI Standards

- Keep designs aligned with semantic tokens (`apps/web/styles/tokens.css`, `apps/web/app/globals.css`), never use `transition: all` / `transition-all`, ensure zero horizontal overflow at `412x915` and `1280x800`, and verify both Dark and Light appearance states.
- Route all external fetches through `ssrfSafeFetch` / SSRF guards, validate upload paths with `validateSafePath`, and keep subprocess execution (`ffmpeg`, `ffprobe`, `yt-dlp`, `whisper-cli`, `piper`) strictly `shell: false`.
- Never commit `.env` secrets, user data, generated binaries (`.exe`, `.apk`), intermediate launch renders, or local model weights.

---

## License for Contributions

By submitting a pull request, you agree that your contributions are licensed under the [Apache License 2.0](./LICENSE).
