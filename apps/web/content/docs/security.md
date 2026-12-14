---
title: "Privacy, Security & How Your Files Stay Safe"
slug: "security"
description: "How MUXARO keeps PDFs, images, audio, and data on your device, automatically deletes temporary media transfers within 60 minutes, and operates with zero ad trackers."
author: "MUXARO Team"
publishedAt: "2026-11-19"
updatedAt: "2026-12-14"
category: "Trust & Security"
keywords: ["Muxaro security", "private PDF tools", "zero upload privacy", "60-minute auto delete", "GDPR CCPA privacy"]
---

# How MUXARO Keeps Your Files Private

Most online file tools upload everything you pick to an unknown server, keep a copy, and show cluttered ads around fake download buttons.

**MUXARO works differently.** Every everyday file tool—PDF compression, merging, signing, image background removal, audio trimming, and spreadsheet extraction—runs directly inside your own browser tab. Your files stay on your computer or phone.

---

## 1. What stays on your device vs. what uses the network

- **Stays 100% on your device:** PDFs, photos, audio files, spreadsheets, developer formatters, and local AI notes never leave your device when using our local suites. Even if you disconnect from Wi-Fi after loading the page, they keep working.
- **Uses the network only when you ask:** Inspecting an online video link or chatting with a cloud AI model using your own API key sends only that specific request over an encrypted HTTPS connection.
- **No accounts, no ads, no tracking scripts:** MUXARO loads zero third-party ad networks, analytics pixels, or behavioral trackers.
- **No AI training on your files:** Your documents, photos, and prompts are never used to train models.

---

## 2. Automatic 60-minute cleanup for online links

When you inspect or process an online media link using a temporary server task:

1. Your request runs in an isolated, temporary folder with no permanent database storage.
2. You receive a private, time-limited download link.
3. Temporary files are automatically and permanently erased within **60 minutes**—or immediately once your session cleanup runs.

You can also clear your local browser history and saved preferences at any time in [Settings](/settings).

---

## 3. Clear human accountability

MUXARO is created and maintained by **Subhransu Nayak** ([@SubhransuNayak007](https://github.com/SubhransuNayak007)).

- **Transparent Code & Releases:** You can review public release builds and SHA-256 verification checksums via [GitHub Releases](https://github.com/SubhransuNayak007/muxaro/releases) or check downloaded installers on [Downloads](/downloads).
- **Responsible Security Reporting:** Report any concern privately through [GitHub Security Advisories](https://github.com/SubhransuNayak007/muxaro/security/advisories/new) (`24h` critical ack / `48h` standard ack / `5-day` triage SLA).

---

## 4. Honest browser limits & desktop apps

- **Very large videos (>500 MB):** Web browser tabs have strict memory limits on raw 4K/8K timelines. For massive files or long batch queues, use our native [Windows Desktop or Android app](/downloads).
- **First-time offline pack download:** Tools like studio audio editing or on-device voice transcription cache a compact processing pack (~12–55 MB) once in your browser storage so they can run offline afterward.

---

## 5. MUXARO compared to other options

| What matters | Typical web converters | Command-line tools | MUXARO |
| :--- | :--- | :--- | :--- |
| **Interface** | Pop-up ads and fake buttons | Terminal commands only | Calm, uncluttered workspace |
| **Where files run** | Uploaded to third-party servers | On your computer (manual setup) | Directly on your device by default |
| **Privacy & tracking** | Ad networks & tracking scripts | Private, requires terminal skill | Zero trackers, zero accounts required |
| **Verification** | Anonymous operators | Community maintained | Named creator & verifiable releases |

---

## Technical Appendix (For Security Reviewers)

For engineering teams and compliance reviewers verifying MUXARO's architecture:

- **Transport & Cross-Origin Isolation:** Strict HTTPS with HSTS, `object-src 'none'`, `COOP: same-origin` paired with `COEP: credentialless` for `SharedArrayBuffer` WASM acceleration, zero third-party telemetry SDKs, and explicit allowlisted external connections (remote URL inspection, `localhost` Ollama/LM Studio, or user-configured API keys: Google Gemini, OpenAI, Anthropic, OpenRouter, Groq).
- **SSRF, Upload & Subprocess Isolation:** `ssrfSafeFetch` pins resolved public IPv4/IPv6 addresses at connect time, validates redirect hops, and blocks private subnets, CGNAT, loopback ranges, and cloud metadata IPs. Upload sessions enforce `validateSafePath`, bounded parts (`10,000` max), and guest/user UUID separation. Server media subprocesses execute with `{ shell: false }`, `-protocol_whitelist file,crypto,data`, `fs.realpathSync()` directory containment, and non-root UID `10001` read-only worker containers.
- **Compliance & Cryptography:** GDPR (Articles 5, 17, 25, 32) and CCPA/CPRA aligned; signed temporary download tokens (HMAC-SHA256, 60-minute hard TTL); Argon2id password hashing and SHA-256 session tokens over `HttpOnly`, `SameSite=Lax`, `Secure` cookies for administrative routes.

---
*Published by the MUXARO Team. Also see our [Privacy Policy](/privacy) and [Terms of Service](/terms).*
