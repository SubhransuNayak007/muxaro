'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { Copy, Download, RefreshCw, Upload, X } from 'lucide-react';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import {
  BARCODE_QR_SPEC_MAP,
  BARCODE_QR_TOOL_SPECS,
  buildVCardQrPayload,
  buildWifiQrPayload,
  generateCode39Svg,
  generateEan13Svg,
  generateEan8Svg,
  generateUpcaSvg,
} from '@/lib/utilities/barcode-qr';
import { convertColorFormats } from '@/lib/design/css-design-math';

function downloadText(content: string, filename: string, mime = 'image/svg+xml') {
  const blob = new Blob([content], { type: mime });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(u);
}

export default function BarcodeQrPanel({ slug }: { slug: string }) {
  const spec = BARCODE_QR_SPEC_MAP[slug] ?? BARCODE_QR_TOOL_SPECS[0];
  const [digits, setDigits] = useState('590123412345');
  const [qrTextInput, setQrTextInput] = useState('https://muxaro.app');
  const [code39Input, setCode39Input] = useState('MUXARO-2026');

  // Wi-Fi QR
  const [ssid, setSsid] = useState('MUXARO-Studio');
  const [wifiPass, setWifiPass] = useState('local-first-2026');
  const [wifiAuth, setWifiAuth] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);

  // vCard QR
  const [vcName, setVcName] = useState('Alex Mercer');
  const [vcOrg, setVcOrg] = useState('MUXARO Studio');
  const [vcPhone, setVcPhone] = useState('+1-555-0192');
  const [vcEmail, setVcEmail] = useState('alex@muxaro.app');
  const [vcUrl, setVcUrl] = useState('https://muxaro.app');

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrSvgMarkup, setQrSvgMarkup] = useState('');
  const [qrFg, setQrFg] = useState('#0b0c0f');
  const [qrBg, setQrBg] = useState('#ffffff');
  const [qrEcc, setQrEcc] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [qrSize, setQrSize] = useState<256 | 512 | 1024>(512);
  const [qrLogoImg, setQrLogoImg] = useState<HTMLImageElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [decodedQr, setDecodedQr] = useState('');
  const [colors, setColors] = useState<string[]>(() => ['#2563eb', '#059669', '#d97706', '#dc2626']);
  const [status, setStatus] = useState('');

  const barcodeOut = useMemo(() => {
    if (spec.mode === 'ean13') return generateEan13Svg(digits);
    if (spec.mode === 'upca') return generateUpcaSvg(digits);
    if (spec.mode === 'ean8') return generateEan8Svg(digits);
    return generateCode39Svg(code39Input);
  }, [spec.mode, digits, code39Input]);

  const qrPayload = useMemo(() => {
    if (spec.mode === 'qr-generator') return qrTextInput || 'https://muxaro.app';
    if (spec.mode === 'wifi-qr') return buildWifiQrPayload(ssid, wifiPass, wifiAuth, wifiHidden);
    return buildVCardQrPayload({ fullName: vcName, phone: vcPhone, email: vcEmail, org: vcOrg, url: vcUrl });
  }, [spec.mode, qrTextInput, ssid, wifiPass, wifiAuth, wifiHidden, vcName, vcPhone, vcEmail, vcOrg, vcUrl]);

  useEffect(() => {
    if (spec.mode !== 'qr-generator' && spec.mode !== 'wifi-qr' && spec.mode !== 'vcard-qr') return;
    const effectiveEcc = qrLogoImg ? 'H' : qrEcc;
    const canvas = qrCanvasRef.current;
    if (canvas) {
      canvas.width = qrSize;
      canvas.height = qrSize;
      QRCode.toCanvas(canvas, qrPayload, {
        width: qrSize,
        margin: 2,
        errorCorrectionLevel: effectiveEcc,
        color: { dark: qrFg, light: qrBg },
      })
        .then(() => {
          if (qrLogoImg) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              const badge = Math.round(qrSize * 0.22);
              const bx = Math.round((qrSize - badge) / 2);
              const by = Math.round((qrSize - badge) / 2);
              ctx.fillStyle = qrBg;
              ctx.beginPath();
              ctx.roundRect(bx - 6, by - 6, badge + 12, badge + 12, 12);
              ctx.fill();
              ctx.save();
              ctx.beginPath();
              ctx.roundRect(bx, by, badge, badge, 8);
              ctx.clip();
              ctx.drawImage(qrLogoImg, bx, by, badge, badge);
              ctx.restore();
            }
          }
          setQrDataUrl(canvas.toDataURL('image/png'));
        })
        .catch(() => {});
    }
    QRCode.toString(qrPayload, {
      type: 'svg',
      margin: 2,
      errorCorrectionLevel: effectiveEcc,
      color: { dark: qrFg, light: qrBg },
    })
      .then(setQrSvgMarkup)
      .catch(() => {});
  }, [qrPayload, spec.mode, qrFg, qrBg, qrEcc, qrSize, qrLogoImg]);

  const siblings = useMemo(
    () =>
      BARCODE_QR_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
        .slice(0, 4)
        .map((s) => ({
          href: `/tools/utilities/extras/${s.slug}`,
          title: s.title,
          tag: s.tag,
        })),
    [spec.slug]
  );

  const rollRandomColors = () => {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    const next: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const hex = `#${Array.from(arr.subarray(i * 3, i * 3 + 3), (b) => b.toString(16).padStart(2, '0')).join('')}`;
      next.push(hex);
    }
    setColors(next);
  };

  return (
    <StudioToolFrame
      categoryLabel="Barcodes & Structured QR"
      categoryHref="/tools?section=utilities"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/utilities/extras/${spec.slug}`}
      badges={[spec.tag, 'Browser Local']}
      siblings={siblings}
      steps={[
        'Enter digits, serial ID, Wi-Fi credentials, or contact fields above.',
        'Barcodes calculate GS1 check digits automatically; QR codes render locally.',
        'Download clean vector SVG, PNG, or copy raw structured payloads.',
      ]}
    >
      {(spec.mode === 'ean13' || spec.mode === 'upca' || spec.mode === 'ean8' || spec.mode === 'code39') && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {spec.mode === 'code39' ? (
              <input value={code39Input} onChange={(e) => setCode39Input(e.target.value)} aria-label="Barcode text" className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            ) : (
              <input value={digits} onChange={(e) => setDigits(e.target.value)} aria-label="Numeric barcode digits" className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            )}
            <button type="button" onClick={() => downloadText(barcodeOut.svg, `${spec.slug}-${barcodeOut.code}.svg`)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download SVG ({barcodeOut.code})
            </button>
            <button
              type="button"
              onClick={() => {
                const img = new Image();
                img.onload = () => {
                  const c = document.createElement('canvas');
                  c.width = 1200;
                  c.height = 420;
                  const ctx = c.getContext('2d');
                  if (!ctx) return;
                  ctx.fillStyle = '#ffffff';
                  ctx.fillRect(0, 0, c.width, c.height);
                  ctx.drawImage(img, 40, 20, c.width - 80, c.height - 40);
                  c.toBlob((blob) => {
                    if (!blob) return;
                    const u = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = u;
                    a.download = `${spec.slug}-${barcodeOut.code}.png`;
                    a.click();
                    URL.revokeObjectURL(u);
                  }, 'image/png');
                };
                img.src = `data:image/svg+xml;utf8,${encodeURIComponent(barcodeOut.svg)}`;
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line bg-surface-elevated text-content font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download PNG
            </button>
          </div>
          <div className="p-6 rounded-xl bg-white border border-line flex justify-center overflow-x-auto">
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(barcodeOut.svg)}`} alt={`${spec.tag} preview ${barcodeOut.code}`} className="max-h-40 w-auto" />
          </div>
        </div>
      )}

      {(spec.mode === 'qr-generator' || spec.mode === 'wifi-qr' || spec.mode === 'vcard-qr') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
            {spec.mode === 'qr-generator' ? (
              <label className="block space-y-1 text-content-secondary">URL or Text Content
                <textarea rows={4} value={qrTextInput} onChange={(e) => setQrTextInput(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              </label>
            ) : spec.mode === 'wifi-qr' ? (
              <>
                <label className="block space-y-1 text-content-secondary">Network SSID <input value={ssid} onChange={(e) => setSsid(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
                <label className="block space-y-1 text-content-secondary">Password <input value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} disabled={wifiAuth === 'nopass'} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
                <div className="flex items-center gap-3">
                  <select value={wifiAuth} onChange={(e) => setWifiAuth(e.target.value as 'WPA' | 'WEP' | 'nopass')} className="px-3 py-2 rounded-xl border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">Open (No Password)</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-content-secondary cursor-pointer">
                    <input type="checkbox" checked={wifiHidden} onChange={(e) => setWifiHidden(e.target.checked)} /> Hidden SSID
                  </label>
                </div>
              </>
            ) : (
              <>
                <label className="block space-y-1 text-content-secondary">Full Name <input value={vcName} onChange={(e) => setVcName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content" /></label>
                <label className="block space-y-1 text-content-secondary">Organization <input value={vcOrg} onChange={(e) => setVcOrg(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content" /></label>
                <label className="block space-y-1 text-content-secondary">Phone <input value={vcPhone} onChange={(e) => setVcPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content" /></label>
                <label className="block space-y-1 text-content-secondary">Email <input value={vcEmail} onChange={(e) => setVcEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content" /></label>
                <label className="block space-y-1 text-content-secondary">Website <input value={vcUrl} onChange={(e) => setVcUrl(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content" /></label>
              </>
            )}

            <div className="pt-2 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line bg-base text-content-secondary">
                FG <input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} className="w-5 h-5" />
              </label>
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line bg-base text-content-secondary">
                BG <input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} className="w-5 h-5" />
              </label>
              <select value={qrEcc} onChange={(e) => setQrEcc(e.target.value as 'L' | 'M' | 'Q' | 'H')} aria-label="Error Correction" className="px-2 py-1.5 rounded-lg border border-line bg-base text-content">
                <option value="L">ECC L (7%)</option>
                <option value="M">ECC M (15%)</option>
                <option value="Q">ECC Q (25%)</option>
                <option value="H">ECC H (30%)</option>
              </select>
              <select value={qrSize} onChange={(e) => setQrSize(Number(e.target.value) as 256 | 512 | 1024)} aria-label="Export Resolution" className="px-2 py-1.5 rounded-lg border border-line bg-base text-content">
                <option value={256}>256 px</option>
                <option value={512}>512 px</option>
                <option value={1024}>1024 px</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {qrLogoImg ? 'Change Center Logo' : 'Add Center Logo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const u = URL.createObjectURL(f);
                    const im = new Image();
                    im.onload = () => setQrLogoImg(im);
                    im.src = u;
                  }}
                />
              </label>
              {qrLogoImg && (
                <button type="button" onClick={() => setQrLogoImg(null)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line text-content-secondary hover:text-content">
                  <X className="w-3 h-3" aria-hidden="true" /> Remove Logo
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 flex flex-col items-center justify-center gap-3">
            <canvas ref={qrCanvasRef} className="w-56 h-56 rounded-xl border border-line bg-white p-2 object-contain" aria-label={`${spec.tag} QR code preview`} />
            <div className="flex flex-wrap justify-center gap-2">
              {qrDataUrl && (
                <a href={qrDataUrl} download={`${spec.slug}-${qrSize}px.png`} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download PNG ({qrSize}px)
                </a>
              )}
              {qrSvgMarkup && (
                <button type="button" onClick={() => downloadText(qrSvgMarkup, `${spec.slug}.svg`)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line bg-surface-elevated text-content font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" /> Vector SVG
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {spec.mode === 'qr-scanner' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-content-secondary hover:text-content focus-within:ring-2 focus-within:ring-focus">
            <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
            <span>Select a PNG / JPG / screenshot containing a QR code</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const url = URL.createObjectURL(file);
                try {
                  const im = new Image();
                  await new Promise<void>((res, rej) => { im.onload = () => res(); im.onerror = () => rej(); im.src = url; });
                  const c = document.createElement('canvas');
                  c.width = im.naturalWidth;
                  c.height = im.naturalHeight;
                  const ctx = c.getContext('2d');
                  if (!ctx) return;
                  ctx.drawImage(im, 0, 0);
                  const id = ctx.getImageData(0, 0, c.width, c.height);
                  const found = jsQR(id.data, c.width, c.height);
                  setDecodedQr(found ? found.data : 'No QR code detected inside this image.');
                } finally {
                  URL.revokeObjectURL(url);
                }
              }}
            />
          </label>
          {decodedQr && (
            <div className="p-4 rounded-xl bg-surface-elevated space-y-2">
              <div className="font-mono text-sm text-brand break-all">{decodedQr}</div>
              <button type="button" onClick={() => { navigator.clipboard.writeText(decodedQr).catch(() => {}); setStatus('Copied QR payload'); }} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                <Copy className="w-3 h-3" aria-hidden="true" /> Copy Payload
              </button>
            </div>
          )}
        </div>
      )}

      {spec.mode === 'random-color' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          <button type="button" onClick={rollRandomColors} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Roll 4 Random Colors
          </button>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {colors.map((hex) => {
              const info = convertColorFormats(hex);
              return (
                <div key={hex} className="rounded-xl border border-line bg-surface-elevated overflow-hidden">
                  <div className="h-24" style={{ backgroundColor: hex }} />
                  <div className="p-3 space-y-1 font-mono text-[11px] text-content">
                    <div className="font-bold text-sm">{info.hex}</div>
                    <div className="text-content-secondary">{info.rgb}</div>
                    <div className="text-content-secondary">{info.hsl}</div>
                    <div className="text-content-tertiary">{info.oklch}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {status && <p className="text-xs text-success">{status}</p>}
    </StudioToolFrame>
  );
}
