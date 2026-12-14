'use client';

import React, { useMemo, useState } from 'react';
import { Copy, Download, FileSearch, Fingerprint } from 'lucide-react';
import { inspectFileHeader, sha256Hex } from '@/lib/tools/file-inspector-core';

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let amount = value;
  let unit = -1;
  do { amount /= 1024; unit += 1; } while (amount >= 1024 && unit < units.length - 1);
  return `${amount.toFixed(amount >= 100 ? 0 : amount >= 10 ? 1 : 2)} ${units[unit]}`;
}

export default function FileInspectorPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [head, setHead] = useState<Uint8Array | null>(null);
  const [hash, setHash] = useState('');
  const [hashing, setHashing] = useState(false);
  const [status, setStatus] = useState('');

  const inspected = useMemo(() => {
    if (!file || !head) return null;
    return {
      ...inspectFileHeader(file.name, file.type, head),
      preview: head.subarray(0, 512),
    };
  }, [file, head]);

  const openFile = async (next: File | undefined) => {
    setHash('');
    setStatus('');
    if (!next) return;
    setFile(next);
    setHead(new Uint8Array(await next.slice(0, 4096).arrayBuffer()));
  };

  const calculateHash = async () => {
    if (!file || !globalThis.crypto?.subtle) {
      setStatus('SHA-256 is unavailable in this browser context.');
      return;
    }
    if (file.size > 256 * 1024 * 1024) {
      setStatus('SHA-256 is limited to 256 MB to protect memory on mobile devices. The file itself is still inspected locally.');
      return;
    }
    setHashing(true);
    setStatus('');
    try {
      setHash(await sha256Hex(new Uint8Array(await file.arrayBuffer())));
      setStatus('SHA-256 computed locally.');
    } catch {
      setStatus('Could not calculate SHA-256 for this file.');
    } finally {
      setHashing(false);
    }
  };

  const downloadReport = () => {
    if (!file || !inspected) return;
    const report = {
      file: { name: file.name, sizeBytes: file.size, reportedMime: file.type || 'not provided by browser', lastModified: new Date(file.lastModified).toISOString() },
      detected: { format: inspected.format, mime: inspected.detectedMime, extension: inspected.extension, mismatch: inspected.extensionMismatch },
      signatureHex: inspected.signatureHex,
      ...(hash ? { sha256: hash } : {}),
      processing: 'This report was generated in the browser. File contents were not uploaded.',
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${file.name}.inspection.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const copyHash = async () => {
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
      setStatus('SHA-256 copied.');
    } catch {
      setStatus('Clipboard access is unavailable.');
    }
  };

  return (
    <div className="space-y-4">
      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); void openFile(event.dataTransfer.files[0]); }}
        className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line bg-surface p-6 text-center transition-colors hover:border-brand/50 hover:bg-surface-elevated focus-within:ring-2 focus-within:ring-focus"
      >
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface-elevated text-brand"><FileSearch className="h-5 w-5" aria-hidden="true" /></span>
        <span>
          <span className="block text-sm font-semibold text-content">{file ? 'Choose a different file' : 'Drop a file or browse'}</span>
          <span className="mt-1 block text-xs text-content-secondary">Only the first 4 KB are read for identification. Nothing is uploaded.</span>
        </span>
        <input type="file" className="sr-only" onChange={(event) => void openFile(event.target.files?.[0])} />
      </label>

      {file && inspected && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-3 rounded-2xl border border-line bg-surface p-4" aria-labelledby="file-inspector-details">
            <div className="flex items-center justify-between gap-3">
              <h2 id="file-inspector-details" className="text-sm font-semibold text-content">File report</h2>
              <button type="button" onClick={downloadReport} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-content hover:bg-surface-elevated"><Download className="h-3.5 w-3.5" aria-hidden="true" /> Export JSON</button>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
              <dt className="text-content-secondary">Name</dt><dd className="min-w-0 break-all font-medium text-content">{file.name}</dd>
              <dt className="text-content-secondary">Actual type</dt><dd className="font-medium text-content">{inspected.format}</dd>
              <dt className="text-content-secondary">Detected MIME</dt><dd className="break-all font-mono text-content">{inspected.detectedMime}</dd>
              <dt className="text-content-secondary">Browser MIME</dt><dd className="break-all font-mono text-content">{file.type || 'not provided'}</dd>
              <dt className="text-content-secondary">Extension</dt><dd className="font-mono text-content">{inspected.extension || 'none'}</dd>
              <dt className="text-content-secondary">Size</dt><dd className="font-mono text-content">{formatBytes(file.size)} ({file.size.toLocaleString()} bytes)</dd>
              <dt className="text-content-secondary">Modified</dt><dd className="text-content">{file.lastModified ? new Date(file.lastModified).toLocaleString() : 'Unknown'}</dd>
              <dt className="text-content-secondary">Signature</dt><dd className="break-all font-mono text-content">{inspected.signatureHex || 'empty file'}</dd>
            </dl>
            {inspected.extensionMismatch && <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-content">The extension “.{inspected.extension}” does not match the detected {inspected.format} signature. Renaming alone does not convert a file.</p>}
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <button type="button" onClick={() => void calculateHash()} disabled={hashing} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"><Fingerprint className="h-3.5 w-3.5" aria-hidden="true" />{hashing ? 'Hashing…' : 'Calculate SHA-256'}</button>
              {hash && <button type="button" onClick={() => void copyHash()} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-medium text-content hover:bg-surface-elevated"><Copy className="h-3.5 w-3.5" aria-hidden="true" />Copy hash</button>}
            </div>
            {hash && <p className="break-all rounded-lg bg-surface-elevated p-2 font-mono text-[11px] text-content">{hash}</p>}
            {status && <p role="status" className="text-xs text-content-secondary">{status}</p>}
          </section>

          <section className="min-w-0 space-y-3 rounded-2xl border border-line bg-surface p-4" aria-labelledby="file-inspector-hex">
            <div className="flex items-center justify-between gap-3"><h2 id="file-inspector-hex" className="text-sm font-semibold text-content">Hex preview</h2><span className="text-[11px] text-content-secondary">First {inspected.preview.length} bytes</span></div>
            <div className="overflow-x-auto rounded-xl bg-base p-3">
              <table className="w-full border-collapse font-mono text-[10px] leading-5" aria-label="File bytes in hexadecimal and ASCII">
                <tbody>
                  {Array.from({ length: Math.ceil(inspected.preview.length / 16) }, (_, row) => {
                    const bytes = inspected.preview.subarray(row * 16, (row + 1) * 16);
                    const asciiPreview = Array.from(bytes, (value) => value >= 32 && value <= 126 ? String.fromCharCode(value) : '.').join('');
                    return <tr key={row}>
                      <th scope="row" className="pr-3 text-right font-normal text-content-secondary">{(row * 16).toString(16).padStart(8, '0')}</th>
                      <td className="whitespace-nowrap pr-4 text-content">{inspected.hexPreview.split(' ').slice(row * 16, (row + 1) * 16).join(' ')}</td>
                      <td className="whitespace-nowrap text-content-secondary">{asciiPreview}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
