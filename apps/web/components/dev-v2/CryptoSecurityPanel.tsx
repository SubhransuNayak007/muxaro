'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, KeyRound, Lock, Shield, Upload } from 'lucide-react';
import {
  bytesToBase64,
  bytesToBase64Url,
  bytesToHex,
  computeHmacHex,
  decryptBytesAesGcm,
  decryptTextPassword,
  digestBytes,
  encryptBytesAesGcm,
  encryptTextPassword,
  generateAsymmetricKeyPair,
  generateNanoId,
  generatePassphrase,
  generateRandomPin,
  generateRandomStringWithEntropy,
  generateTotpCode,
  generateUuidV4,
  generateUuidV7,
  randomBytes,
  signJwtToken,
  verifyJwtHmac,
  type KeyPairKind,
} from '@/lib/dev/crypto-tools';

export function CryptoWorkspacePanel({ mode = 'encrypt-text' }: { mode?: string }) {
  const [textInput, setTextInput] = useState('Zero-upload secret payload for MUXARO local storage.');
  const [password, setPassword] = useState('');
  const [hmacSecret, setHmacSecret] = useState('local-hmac-key');
  const [resultText, setResultText] = useState('');
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [expectedHash, setExpectedHash] = useState('');
  const [fileStatus, setFileStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const bytes = new TextEncoder().encode(textInput);
    Promise.all([
      digestBytes(bytes, 'SHA-1'),
      digestBytes(bytes, 'SHA-256'),
      digestBytes(bytes, 'SHA-384'),
      digestBytes(bytes, 'SHA-512'),
      computeHmacHex(textInput, hmacSecret, 'SHA-256'),
    ])
      .then(([s1, s256, s384, s512, hmac]) => {
        if (active) setHashes({ 'SHA-1': s1, 'SHA-256': s256, 'SHA-384': s384, 'SHA-512': s512, 'HMAC-SHA256': hmac });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [textInput, hmacSecret]);

  const handleFileCrypto = async (file: File, action: 'encrypt' | 'decrypt' | 'hash') => {
    setErrorMsg('');
    setFileStatus('');
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      if (action === 'hash') {
        const [s1, s256, s384, s512] = await Promise.all([
          digestBytes(buf, 'SHA-1'),
          digestBytes(buf, 'SHA-256'),
          digestBytes(buf, 'SHA-384'),
          digestBytes(buf, 'SHA-512'),
        ]);
        setHashes({ 'SHA-1': s1, 'SHA-256': s256, 'SHA-384': s384, 'SHA-512': s512 });
        setFileStatus(`Computed digests locally for ${file.name} (${buf.length} bytes).`);
        return;
      }
      const processed = action === 'encrypt' ? await encryptBytesAesGcm(buf, password) : await decryptBytesAesGcm(buf, password);
      const blobCopy = new Uint8Array(processed.byteLength);
      blobCopy.set(processed);
      const blob = new Blob([blobCopy.buffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = action === 'encrypt' ? `${file.name}.enc` : file.name.replace(/\.enc$/i, '') || 'decrypted.bin';
      a.click();
      URL.revokeObjectURL(url);
      setFileStatus(`${action === 'encrypt' ? 'Encrypted' : 'Decrypted'} ${file.name} locally.`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'File operation failed.');
    }
  };

  const runTextCrypto = async (action: 'encrypt' | 'decrypt') => {
    setErrorMsg('');
    try {
      const out = action === 'encrypt' ? await encryptTextPassword(textInput, password) : await decryptTextPassword(textInput, password);
      setResultText(out);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Operation failed.');
    }
  };

  const checksumMatch = expectedHash.trim()
    ? Object.values(hashes).some((h) => h.toLowerCase() === expectedHash.trim().toLowerCase())
    : null;

  return (
    <div className="space-y-4">
      {(mode === 'encrypt-file' || mode === 'decrypt-file' || mode === 'file-hash') && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          {mode !== 'file-hash' && (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter passphrase for PBKDF2 + AES-256-GCM..."
              aria-label="Encryption passphrase"
              className="w-full px-3 py-2 rounded-xl border border-line bg-base text-xs text-content"
            />
          )}
          <label className="flex flex-col items-center justify-center p-6 rounded-xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-xs text-content-secondary hover:text-content">
            <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
            <span>Drop or select file to {mode === 'encrypt-file' ? 'encrypt (.enc)' : mode === 'decrypt-file' ? 'decrypt (.enc)' : 'compute SHA checksums'}</span>
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileCrypto(f, mode === 'encrypt-file' ? 'encrypt' : mode === 'decrypt-file' ? 'decrypt' : 'hash');
              }}
            />
          </label>
          {fileStatus && <p className="text-xs text-success">{fileStatus}</p>}
          {errorMsg && <p className="text-xs text-error">{errorMsg}</p>}
        </div>
      )}

      {(mode === 'encrypt-text' || mode === 'decrypt-text') && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Passphrase..."
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-line bg-base text-xs text-content"
            />
            <button
              type="button"
              onClick={() => runTextCrypto('encrypt')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-medium"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Encrypt Text
            </button>
            <button
              type="button"
              onClick={() => runTextCrypto('decrypt')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content"
            >
              Decrypt Text
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <textarea
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              rows={6}
              aria-label="Input text"
              className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
            />
            <textarea
              readOnly
              value={resultText}
              rows={6}
              aria-label="Encrypted or decrypted output"
              className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
            />
          </div>
          {errorMsg && <p className="text-xs text-error">{errorMsg}</p>}
        </div>
      )}

      {(mode === 'hash' || mode === 'file-hash') && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          {mode === 'hash' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <textarea
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                rows={3}
                placeholder="Text to hash..."
                className="md:col-span-2 rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
              />
              <input
                type="text"
                value={hmacSecret}
                onChange={(e) => setHmacSecret(e.target.value)}
                placeholder="HMAC secret"
                className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
              />
            </div>
          )}
          <input
            type="text"
            value={expectedHash}
            onChange={(e) => setExpectedHash(e.target.value)}
            placeholder="Optional: paste expected hash to verify match..."
            className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
          />
          {checksumMatch !== null && (
            <p className={`text-xs font-semibold ${checksumMatch ? 'text-success' : 'text-error'}`}>
              {checksumMatch ? 'Checksum matched one of the computed digests.' : 'Expected checksum does NOT match.'}
            </p>
          )}
          <div className="space-y-2">
            {Object.entries(hashes).map(([alg, val]) => (
              <div key={alg} className="p-2.5 rounded-xl bg-surface-elevated font-mono text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-brand">{alg}</span>
                <span className="text-content break-all">{val}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function JwtWorkspacePanel({ mode = 'verify' }: { mode?: 'verify' | 'sign' }) {
  const [token, setToken] = useState(() =>
    [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'eyJzdWIiOiJtdXhhcm8tMSIsInJvbGUiOiJhZG1pbiIsImV4cCI6MTk5OTk5OTk5OX0',
      'invalid',
    ].join('.')
  );
  const [secret, setSecret] = useState('muxaro-local-secret');
  const [alg, setAlg] = useState<'HS256' | 'HS384' | 'HS512' | 'ES256' | 'RS256'>('HS256');
  const [payloadJson, setPayloadJson] = useState('{\n  "sub": "user_101",\n  "role": "editor",\n  "exp": 1999999999\n}');
  const [verifyOut, setVerifyOut] = useState<string>('');
  const [pubKeyOut, setPubKeyOut] = useState('');

  const handleSign = async () => {
    try {
      const res = await signJwtToken({
        header: {},
        payload: JSON.parse(payloadJson),
        algorithm: alg,
        hmacSecret: secret,
      });
      setToken(res.token);
      setPubKeyOut(res.publicPem || '');
    } catch (e) {
      setVerifyOut(e instanceof Error ? e.message : 'Sign failed');
    }
  };

  useEffect(() => {
    let active = true;
    verifyJwtHmac(token, secret)
      .then((res) => {
        if (active) setVerifyOut(JSON.stringify(res, null, 2));
      })
      .catch((e) => {
        if (active) setVerifyOut(e instanceof Error ? e.message : 'Invalid JWT');
      });
    return () => {
      active = false;
    };
  }, [token, secret]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <span className="text-xs font-semibold text-content">JWT Token</span>
          <textarea
            value={token}
            onChange={(e) => setToken(e.target.value)}
            rows={5}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content break-all"
          />
          <input
            type="text"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="HMAC secret (HS256/384/512 verification)"
            className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
          />
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
          <span className="text-xs font-semibold text-content">Decoded Claims & Verification</span>
          <textarea
            readOnly
            value={verifyOut}
            rows={7}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-content">Sign New JWT Locally</span>
          <div className="flex items-center gap-2">
            <select
              value={alg}
              onChange={(e) => setAlg(e.target.value as typeof alg)}
              className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono text-xs text-content"
            >
              {['HS256', 'HS384', 'HS512', 'ES256', 'RS256'].map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSign}
              className="px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-medium"
            >
              {mode === 'sign' ? 'Sign Token' : 'Re-Sign Payload'}
            </button>
          </div>
        </div>
        <textarea
          value={payloadJson}
          onChange={(e) => setPayloadJson(e.target.value)}
          rows={4}
          className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
        />
        {pubKeyOut && (
          <textarea
            readOnly
            value={pubKeyOut}
            rows={4}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
          />
        )}
      </div>
    </div>
  );
}

export function TotpWorkspacePanel() {
  const [secretInput, setSecretInput] = useState('JBSWY3DPEHPK3PXP');
  const [totp, setTotp] = useState({ code: '------', remainingSeconds: 30, period: 30, otpauthUri: '' });
  const [qrSvg, setQrSvg] = useState('');

  useEffect(() => {
    const refresh = () => {
      generateTotpCode({ secretOrUri: secretInput })
        .then((res) => {
          setTotp(res);
          import('qrcode').then((QRCode) =>
            QRCode.toString(res.otpauthUri, { type: 'svg', margin: 1 }, (err, svg) => {
              if (!err && svg) setQrSvg(svg);
            })
          ).catch(() => {});
        })
        .catch(() => {});
    };
    refresh();
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
  }, [secretInput]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="md:col-span-2 rounded-2xl border border-line bg-surface p-5 space-y-4">
        <input
          type="text"
          value={secretInput}
          onChange={(e) => setSecretInput(e.target.value)}
          aria-label="Base32 Secret or otpauth URI"
          placeholder="Paste Base32 secret or otpauth://totp/..."
          className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
        />
        <div className="rounded-2xl border border-line bg-surface-elevated p-6 flex items-center justify-between">
          <div>
            <div className="text-xs text-content-tertiary">Current 2FA Code</div>
            <div className="font-mono text-4xl font-bold tracking-widest text-brand">{totp.code}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-content-tertiary">Expires in</div>
            <div className="font-mono text-2xl font-semibold text-content">{totp.remainingSeconds}s</div>
          </div>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 flex flex-col items-center justify-center gap-2">
        {qrSvg && (
          <div
            className="w-36 h-36 bg-white p-2 rounded-xl"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        )}
        <span className="text-[11px] text-content-tertiary text-center">Scan with any authenticator app</span>
      </div>
    </div>
  );
}

export function KeyAndTokenGeneratorPanel({ mode = 'Ed25519' }: { mode?: string }) {
  const [kind, setKind] = useState<KeyPairKind>(
    mode === 'RSA-2048' || mode === 'ECDSA-P256' ? mode : 'Ed25519'
  );
  const [pair, setPair] = useState<{ publicPem: string; privatePem: string; publicJwk: string; sshHint?: string } | null>(null);
  const [batchOutput, setBatchOutput] = useState('');
  const [copied, setCopied] = useState(false);

  const isAsym = mode === 'Ed25519' || mode === 'RSA-2048' || mode === 'ECDSA-P256' || mode === 'RSA-4096';

  const generatePair = async () => {
    const res = await generateAsymmetricKeyPair(kind);
    setPair({
      publicPem: res.publicPem,
      privatePem: res.privatePem,
      publicJwk: JSON.stringify(res.publicJwk, null, 2),
      sshHint: res.sshHint,
    });
  };

  const generateTokens = () => {
    const lines: string[] = [];
    if (mode === 'uuid') {
      lines.push('// UUID v7 (Time-ordered)');
      for (let i = 0; i < 4; i += 1) lines.push(generateUuidV7(Date.now() + i));
      lines.push('\n// UUID v4 (Random)');
      for (let i = 0; i < 4; i += 1) lines.push(generateUuidV4());
    } else if (mode === 'nanoid') {
      for (let i = 0; i < 8; i += 1) lines.push(generateNanoId(21));
    } else if (mode === 'passphrase') {
      for (let i = 0; i < 6; i += 1) {
        const p = generatePassphrase(5);
        lines.push(`${p.phrase}  (~${p.entropyBits} bits)`);
      }
    } else if (mode === 'pin') {
      for (let i = 0; i < 10; i += 1) lines.push(generateRandomPin(6));
    } else if (mode === 'secret') {
      const b = randomBytes(32);
      lines.push(`Hex (256-bit):       ${bytesToHex(b)}`);
      lines.push(`Base64 (256-bit):    ${bytesToBase64(b)}`);
      lines.push(`Base64URL (256-bit): ${bytesToBase64Url(b)}`);
    } else {
      for (let i = 0; i < 8; i += 1) {
        const r = generateRandomStringWithEntropy(
          20,
          'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*'
        );
        lines.push(`${r.value}  (~${r.entropyBits} bits)`);
      }
    }
    setBatchOutput(lines.join('\n'));
  };

  useEffect(() => {
    if (isAsym) {
      generatePair().catch(() => {});
    } else {
      generateTokens();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const copyAll = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  if (isAsym) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(['Ed25519', 'ECDSA-P256', 'RSA-2048', 'RSA-4096'] as KeyPairKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono border ${kind === k ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}
              >
                {k}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={generatePair}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-brand text-white text-xs font-medium"
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            Generate Key Pair
          </button>
        </div>

        {pair && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
              <div className="flex justify-between text-xs font-semibold text-content">
                <span>Public Key (SPKI PEM)</span>
                <button type="button" onClick={() => copyAll(pair.publicPem)} className="text-brand">Copy</button>
              </div>
              <textarea readOnly rows={8} value={pair.publicPem} className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content" />
              {pair.sshHint && (
                <div className="p-2 rounded-lg bg-surface-elevated font-mono text-[11px] text-content-secondary break-all">
                  {pair.sshHint}
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
              <div className="flex justify-between text-xs font-semibold text-content">
                <span>Private Key (PKCS#8 PEM)</span>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([pair.privatePem], { type: 'application/x-pem-file' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `private-${kind.toLowerCase()}.pem`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1 text-brand"
                >
                  <Download className="w-3 h-3" aria-hidden="true" /> Save PEM
                </button>
              </div>
              <textarea readOnly rows={8} value={pair.privatePem} className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content" />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-content">
          <Shield className="w-4 h-4 text-brand" aria-hidden="true" />
          Generated via `crypto.getRandomValues`
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={generateTokens}
            className="px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-medium"
          >
            Generate Fresh Batch
          </button>
          <button
            type="button"
            onClick={() => copyAll(batchOutput)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs text-content"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
            Copy All
          </button>
        </div>
      </div>
      <textarea
        readOnly
        rows={11}
        value={batchOutput}
        className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
      />
    </div>
  );
}
