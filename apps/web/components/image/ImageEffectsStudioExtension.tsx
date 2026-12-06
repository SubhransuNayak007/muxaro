'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Copy, Download, RotateCw, Upload } from 'lucide-react';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import {
  applyArtisticPixelEffect,
  encodeIndexedFramesToGifBytes,
  EXTRA_IMAGE_SPEC_MAP,
  EXTRA_IMAGE_TOOL_SPECS,
  extractGifFramesFromBytes,
  extractSignatureFromRgba,
  IMAGE_EFFECT_LIST,
  removeChromaKeyRgba,
  rgbaToAsciiArt,
  type ImageFilterEffectName,
} from '@/lib/image/image-effects-extra';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function decodeImg(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Image decode failed'));
      im.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ImageEffectsStudioExtension({ slug }: { slug: string }) {
  const spec = EXTRA_IMAGE_SPEC_MAP[slug] ?? EXTRA_IMAGE_TOOL_SPECS[0];
  const [selectedEffect, setSelectedEffect] = useState<ImageFilterEffectName>(spec.effectId || 'duotone');
  const [intensity, setIntensity] = useState(0.75);
  const [topText, setTopText] = useState('LOCAL FIRST');
  const [bottomText, setBottomText] = useState('ZERO UPLOADS');
  const [gridCols, setGridCols] = useState(3);
  const [chromaKey, setChromaKey] = useState<'green' | 'blue'>('green');
  const [asciiOut, setAsciiOut] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Extended interactive image tool states
  const [radiusPx, setRadiusPx] = useState(32);
  const [borderPx, setBorderPx] = useState(24);
  const [borderColor, setBorderColor] = useState('#ffffff');
  const [combineDir, setCombineDir] = useState<'horizontal' | 'vertical'>('horizontal');
  const [captionText, setCaptionText] = useState('Captured locally with MUXARO Studio');
  const [textXPct, setTextXPct] = useState(50);
  const [textYPct, setTextYPct] = useState(50);
  const [textSizePx, setTextSizePx] = useState(42);
  const [brushSize, setBrushSize] = useState(28);
  const [gifFrames, setGifFrames] = useState<{ index: number; delayCs: number; url: string; blob: Blob }[]>([]);
  const [base64DataUri, setBase64DataUri] = useState('');
  const [dimStats, setDimStats] = useState<{ name: string; width: number; height: number; ratio: string; megapixels: string; bytes: number; type: string } | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [rotDeg, setRotDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);

  const brushCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedBrushImgRef = useRef<HTMLImageElement | null>(null);
  const brushDownRef = useRef(false);
  const [targetKb, setTargetKb] = useState(100);
  const [pickedColor, setPickedColor] = useState<{ hex: string; rgb: string; avgHex: string } | null>(null);
  const pickerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const drawInteractiveBrushAt = (clientX: number, clientY: number) => {
    const c = brushCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const rect = c.getBoundingClientRect();
    const x = ((clientX - rect.left) * c.width) / Math.max(1, rect.width);
    const y = ((clientY - rect.top) * c.height) / Math.max(1, rect.height);
    const r = Math.max(8, brushSize);
    if (spec.mode === 'redact') {
      ctx.fillStyle = '#0b0c0f';
      ctx.fillRect(x - r, y - r * 0.65, r * 2, r * 1.3);
    } else {
      const rx = Math.max(0, Math.floor(x - r));
      const ry = Math.max(0, Math.floor(y - r));
      const rw = Math.min(c.width - rx, r * 2);
      const rh = Math.min(c.height - ry, r * 2);
      if (rw <= 2 || rh <= 2) return;
      const block = Math.max(8, Math.round(r / 2.2));
      const id = ctx.getImageData(rx, ry, rw, rh);
      for (let by = 0; by < rh; by += block) {
        for (let bx = 0; bx < rw; bx += block) {
          const sx = Math.min(rw - 1, bx + Math.floor(block / 2));
          const sy = Math.min(rh - 1, by + Math.floor(block / 2));
          const off = (sy * rw + sx) * 4;
          ctx.fillStyle = `rgb(${id.data[off]}, ${id.data[off + 1]}, ${id.data[off + 2]})`;
          ctx.fillRect(rx + bx, ry + by, block, block);
        }
      }
    }
  };

  useEffect(() => {
    if (spec.mode !== 'viewer' || !loadedBrushImgRef.current || !brushCanvasRef.current) return;
    const im = loadedBrushImgRef.current;
    const c = brushCanvasRef.current;
    const swap = rotDeg % 180 !== 0;
    c.width = swap ? im.naturalHeight : im.naturalWidth;
    c.height = swap ? im.naturalWidth : im.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight / 2);
    ctx.restore();
  }, [rotDeg, flipH, flipV, spec.mode]);

  const siblings = useMemo(
    () =>
      EXTRA_IMAGE_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
        .slice(0, 4)
        .map((s) => ({
          href: `/tools/image/effects/${s.slug}`,
          title: s.title,
          tag: s.tag,
        })),
    [spec.slug]
  );

  const processFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;

    if (spec.mode === 'gif-frames') {
      const buf = new Uint8Array(await fileList[0].arrayBuffer());
      const decoded = extractGifFramesFromBytes(buf);
      const c = document.createElement('canvas');
      c.width = decoded.width;
      c.height = decoded.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const outFrames: { index: number; delayCs: number; url: string; blob: Blob }[] = [];
      for (let i = 0; i < decoded.frames.length; i += 1) {
        const fr = decoded.frames[i];
        ctx.putImageData(new ImageData(new Uint8ClampedArray(fr.rgba), decoded.width, decoded.height), 0, 0);
        const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
        if (blob) {
          outFrames.push({ index: i + 1, delayCs: fr.delayCs, url: URL.createObjectURL(blob), blob });
        }
      }
      setGifFrames(outFrames);
      setStatus(`Decoded ${outFrames.length} frame(s) (${decoded.width}×${decoded.height}) from ${fileList[0].name}.`);
      return;
    }

    if (spec.mode === 'combine') {
      const imgs = await Promise.all(fileList.map(decodeImg));
      const pad = 8;
      const totalW = combineDir === 'horizontal'
        ? imgs.reduce((s, m) => s + m.naturalWidth, 0) + pad * Math.max(0, imgs.length - 1)
        : Math.max(...imgs.map((m) => m.naturalWidth));
      const totalH = combineDir === 'vertical'
        ? imgs.reduce((s, m) => s + m.naturalHeight, 0) + pad * Math.max(0, imgs.length - 1)
        : Math.max(...imgs.map((m) => m.naturalHeight));
      const c = document.createElement('canvas');
      c.width = totalW;
      c.height = totalH;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      let cursor = 0;
      imgs.forEach((im) => {
        if (combineDir === 'horizontal') {
          ctx.drawImage(im, cursor, 0);
          cursor += im.naturalWidth + pad;
        } else {
          ctx.drawImage(im, 0, cursor);
          cursor += im.naturalHeight + pad;
        }
      });
      c.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'combined.png');
        }
      }, 'image/png');
      setStatus(`Combined ${imgs.length} images (${totalW}×${totalH} PNG).`);
      return;
    }

    if (spec.mode === 'base64') {
      const f = fileList[0];
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.onerror = () => reject(new Error('Read failed'));
        r.readAsDataURL(f);
      });
      setBase64DataUri(dataUrl);
      setStatus(`Encoded ${f.name} (${dataUrl.length.toLocaleString()} Base64 chars).`);
      return;
    }

    if (spec.mode === 'gif-maker') {
      const imgs = await Promise.all(fileList.map(decodeImg));
      const w = Math.min(480, imgs[0].naturalWidth || 320);
      const h = Math.round((w * (imgs[0].naturalHeight || 240)) / (imgs[0].naturalWidth || 320));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const frames = imgs.map((im) => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(im, 0, 0, w, h);
        return { rgba: ctx.getImageData(0, 0, w, h).data, delayCs: 35 };
      });
      const gifBytes = encodeIndexedFramesToGifBytes(frames, w, h);
      const copy = new Uint8Array(gifBytes.byteLength);
      copy.set(gifBytes);
      const blob = new Blob([copy.buffer], { type: 'image/gif' });
      setPreviewUrl(URL.createObjectURL(blob));
      downloadBlob(blob, 'muxaro-animated.gif');
      setStatus(`Encoded ${imgs.length} frames to GIF89a (${w}×${h}).`);
      return;
    }

    if (spec.mode === 'contact-sheet') {
      const imgs = await Promise.all(fileList.map(decodeImg));
      const cols = Math.min(4, Math.max(1, gridCols));
      const tileW = 240;
      const tileH = 180;
      const rows = Math.ceil(imgs.length / cols);
      const c = document.createElement('canvas');
      c.width = cols * (tileW + 16) + 16;
      c.height = rows * (tileH + 40) + 16;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, c.width, c.height);
      imgs.forEach((im, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = 16 + col * (tileW + 16);
        const y = 16 + row * (tileH + 40);
        ctx.drawImage(im, x, y, tileW, tileH);
        ctx.fillStyle = '#e5e7eb';
        ctx.font = '12px ui-monospace, monospace';
        ctx.fillText(fileList[idx].name.slice(0, 26), x, y + tileH + 18);
      });
      c.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'contact-sheet.png');
        }
      }, 'image/png');
      setStatus(`Rendered contact sheet for ${imgs.length} images.`);
      return;
    }

    const img = await decodeImg(fileList[0]);
    if (spec.mode === 'dimensions') {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      const g = Math.max(1, gcd(w, h));
      setDimStats({
        name: fileList[0].name,
        width: w,
        height: h,
        ratio: `${w / g}:${h / g}`,
        megapixels: ((w * h) / 1_000_000).toFixed(2),
        bytes: fileList[0].size,
        type: fileList[0].type || 'image/*',
      });
      setStatus(`Inspected ${fileList[0].name} (${w}×${h}).`);
      return;
    }

    if (spec.mode === 'redact' || spec.mode === 'pixelate' || spec.mode === 'viewer') {
      loadedBrushImgRef.current = img;
      const c = brushCanvasRef.current;
      if (c) {
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d')?.drawImage(img, 0, 0);
      }
      setStatus(spec.mode === 'viewer' ? `Opened ${fileList[0].name} (${img.naturalWidth}×${img.naturalHeight}).` : `Loaded ${fileList[0].name}. Drag across areas to ${spec.mode === 'redact' ? 'black out' : 'pixelate'}.`);
      return;
    }

    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);

    if (spec.mode === 'rounded') {
      const outC = document.createElement('canvas');
      outC.width = c.width;
      outC.height = c.height;
      const octx = outC.getContext('2d');
      if (!octx) return;
      const r = Math.min(radiusPx, Math.min(c.width, c.height) / 2);
      octx.beginPath();
      octx.moveTo(r, 0);
      octx.arcTo(c.width, 0, c.width, c.height, r);
      octx.arcTo(c.width, c.height, 0, c.height, r);
      octx.arcTo(0, c.height, 0, 0, r);
      octx.arcTo(0, 0, c.width, 0, r);
      octx.closePath();
      octx.clip();
      octx.drawImage(c, 0, 0);
      outC.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'rounded-corners.png');
        }
      }, 'image/png');
      setStatus(`Exported rounded (${radiusPx}px) transparent PNG.`);
      return;
    }

    if (spec.mode === 'border') {
      const pad = Math.max(2, borderPx);
      const outC = document.createElement('canvas');
      outC.width = c.width + pad * 2;
      outC.height = c.height + pad * 2;
      const octx = outC.getContext('2d');
      if (!octx) return;
      octx.fillStyle = borderColor;
      octx.fillRect(0, 0, outC.width, outC.height);
      octx.drawImage(c, pad, pad);
      outC.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'bordered-image.png');
        }
      }, 'image/png');
      setStatus(`Applied ${pad}px border locally.`);
      return;
    }

    if (spec.mode === 'caption') {
      const barH = Math.max(54, Math.round(c.height * 0.14));
      const outC = document.createElement('canvas');
      outC.width = c.width;
      outC.height = c.height + barH;
      const octx = outC.getContext('2d');
      if (!octx) return;
      octx.fillStyle = '#0b0c0f';
      octx.fillRect(0, 0, outC.width, outC.height);
      octx.drawImage(c, 0, 0);
      octx.fillStyle = '#f8fafc';
      const fs = Math.max(18, Math.round(barH * 0.36));
      octx.font = `600 ${fs}px system-ui, sans-serif`;
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillText(captionText, outC.width / 2, c.height + barH / 2, outC.width - 32);
      outC.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'captioned-image.png');
        }
      }, 'image/png');
      setStatus('Exported captioned banner PNG.');
      return;
    }

    if (spec.mode === 'text-overlay') {
      ctx.font = `700 ${Math.max(12, textSizePx)}px system-ui, sans-serif`;
      ctx.fillStyle = borderColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 8;
      ctx.fillText(captionText, (c.width * textXPct) / 100, (c.height * textYPct) / 100);
      c.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'text-overlay.png');
        }
      }, 'image/png');
      setStatus('Exported PNG with text overlay.');
      return;
    }

    if (spec.mode === 'remove-white') {
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const out = id.data;
      const cutoff = 255 - Math.round(intensity * 90);
      for (let i = 0; i < out.length; i += 4) {
        const r = out[i], g = out[i + 1], b = out[i + 2];
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        if (minC >= cutoff && (maxC - minC) < 28) {
          out[i + 3] = 0;
        }
      }
      ctx.putImageData(id, 0, 0);
      c.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'no-white-bg.png');
        }
      }, 'image/png');
      setStatus('Removed white background cleanly.');
      return;
    }

    if (spec.mode === 'ascii') {
      const id = ctx.getImageData(0, 0, c.width, c.height);
      setAsciiOut(rgbaToAsciiArt(id.data, c.width, c.height, 72));
      setStatus(`Converted ${fileList[0].name} to ASCII art.`);
      return;
    }

    if (spec.mode === 'grid-split') {
      const cols = Math.max(2, gridCols);
      const tw = Math.floor(c.width / cols);
      const th = Math.floor(c.height / cols);
      for (let r = 0; r < cols; r += 1) {
        for (let col = 0; col < cols; col += 1) {
          const tile = document.createElement('canvas');
          tile.width = tw;
          tile.height = th;
          tile.getContext('2d')?.drawImage(c, col * tw, r * th, tw, th, 0, 0, tw, th);
          tile.toBlob((b) => b && downloadBlob(b, `tile-r${r + 1}-c${col + 1}.png`), 'image/png');
        }
      }
      setStatus(`Exported ${cols * cols} grid PNG tiles.`);
      return;
    }

    if (spec.mode === 'circle') {
      const size = Math.min(c.width, c.height);
      const outC = document.createElement('canvas');
      outC.width = size;
      outC.height = size;
      const octx = outC.getContext('2d');
      if (!octx) return;
      octx.beginPath();
      octx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      octx.clip();
      octx.drawImage(c, (c.width - size) / 2, (c.height - size) / 2, size, size, 0, 0, size, size);
      outC.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'circle-crop.png');
        }
      }, 'image/png');
      setStatus('Exported circular transparent PNG.');
      return;
    }

    if (spec.mode === 'target-kb') {
      const maxBytes = Math.max(8, targetKb) * 1024;
      let scale = 1;
      let bestBlob: Blob | null = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const w = Math.max(32, Math.round(c.width * scale));
        const h = Math.max(32, Math.round(c.height * scale));
        const sc = document.createElement('canvas');
        sc.width = w;
        sc.height = h;
        sc.getContext('2d')?.drawImage(c, 0, 0, w, h);
        let lo = 0.08;
        let hi = 0.96;
        for (let iter = 0; iter < 7; iter += 1) {
          const mid = (lo + hi) / 2;
          const b = await new Promise<Blob | null>((res) => sc.toBlob(res, 'image/jpeg', mid));
          if (!b) break;
          if (b.size <= maxBytes) {
            bestBlob = b;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        if (bestBlob && bestBlob.size <= maxBytes) break;
        scale *= 0.72;
      }
      if (!bestBlob) {
        bestBlob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.1));
      }
      if (bestBlob) {
        setPreviewUrl(URL.createObjectURL(bestBlob));
        downloadBlob(bestBlob, `${fileList[0].name.replace(/\.[^.]+$/, '')}-${targetKb}kb.jpg`);
        setStatus(`Compressed to ${(bestBlob.size / 1024).toFixed(1)} KB (target <= ${targetKb} KB).`);
      }
      return;
    }

    if (spec.mode === 'color-picker') {
      const pc = pickerCanvasRef.current;
      if (pc) {
        pc.width = c.width;
        pc.height = c.height;
        const pctx = pc.getContext('2d');
        pctx?.drawImage(c, 0, 0);
        const data = pctx?.getImageData(0, 0, c.width, c.height).data;
        if (data) {
          let sr = 0, sg = 0, sb = 0;
          const n = data.length / 4;
          for (let i = 0; i < data.length; i += 4) {
            sr += data[i]; sg += data[i + 1]; sb += data[i + 2];
          }
          const toH = (v: number) => Math.round(v / Math.max(1, n)).toString(16).padStart(2, '0');
          const avgHex = `#${toH(sr)}${toH(sg)}${toH(sb)}`;
          setPickedColor({ hex: avgHex, rgb: `rgb(${Math.round(sr / n)}, ${Math.round(sg / n)}, ${Math.round(sb / n)})`, avgHex });
          setStatus('Click anywhere on the image below to sample pixel HEX & RGB.');
        }
      }
      return;
    }

    if (spec.mode === 'meme') {
      const fs = Math.max(24, Math.round(c.height * 0.085));
      ctx.font = `900 ${fs}px Impact, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = Math.max(4, Math.round(fs * 0.14));
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      if (topText) {
        ctx.strokeText(topText.toUpperCase(), c.width / 2, fs + 18);
        ctx.fillText(topText.toUpperCase(), c.width / 2, fs + 18);
      }
      if (bottomText) {
        ctx.strokeText(bottomText.toUpperCase(), c.width / 2, c.height - 24);
        ctx.fillText(bottomText.toUpperCase(), c.width / 2, c.height - 24);
      }
      c.toBlob((b) => {
        if (b) {
          setPreviewUrl(URL.createObjectURL(b));
          downloadBlob(b, 'meme.png');
        }
      }, 'image/png');
      setStatus('Generated meme PNG locally.');
      return;
    }

    const id = ctx.getImageData(0, 0, c.width, c.height);
    let nextPixels: Uint8ClampedArray;
    if (spec.mode === 'signature') {
      nextPixels = extractSignatureFromRgba(id.data, Math.round(intensity * 240));
    } else if (spec.mode === 'chroma') {
      nextPixels = removeChromaKeyRgba(id.data, chromaKey, Math.round(intensity * 100));
    } else {
      nextPixels = applyArtisticPixelEffect(id.data, c.width, c.height, selectedEffect, intensity);
    }
    const nextImageData = new ImageData(new Uint8ClampedArray(nextPixels), c.width, c.height);
    ctx.putImageData(nextImageData, 0, 0);
    c.toBlob((b) => {
      if (b) {
        setPreviewUrl(URL.createObjectURL(b));
        downloadBlob(b, `${spec.slug}.png`);
      }
    }, 'image/png');
    setStatus(`Processed ${fileList[0].name} locally.`);
  };

  const captureWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setTimeout(() => {
          const v = videoRef.current;
          if (!v) return;
          const c = document.createElement('canvas');
          c.width = v.videoWidth || 640;
          c.height = v.videoHeight || 480;
          c.getContext('2d')?.drawImage(v, 0, 0);
          c.toBlob((b) => b && downloadBlob(b, 'webcam-capture.png'), 'image/png');
          stream.getTracks().forEach((t) => t.stop());
          setStatus('Captured webcam snapshot locally.');
        }, 3000);
      }
    } catch {
      setStatus('Camera permission denied or unavailable.');
    }
  };

  return (
    <StudioToolFrame
      categoryLabel="Images & Effects"
      categoryHref="/tools?section=image"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/image/effects/${spec.slug}`}
      badges={[spec.tag, 'Pixel Engine']}
      siblings={siblings}
      steps={[
        'Drop one or more PNG/JPG/WebP images directly into the browser canvas.',
        'Adjust filter strength, chroma tolerance, captions, or grid splits live.',
        'Export transparent PNGs, animated GIF89a, tiles, or ASCII text locally.',
      ]}
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          {spec.mode === 'effect' && (
            <div className="flex flex-wrap gap-1.5">
              {IMAGE_EFFECT_LIST.map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  onClick={() => setSelectedEffect(ef.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    selectedEffect === ef.id
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface-elevated border-line text-content-secondary'
                  }`}
                >
                  {ef.label}
                </button>
              ))}
            </div>
          )}

          {(spec.mode === 'effect' || spec.mode === 'signature' || spec.mode === 'chroma' || spec.mode === 'remove-white') && (
            <label className="flex items-center gap-3 text-xs text-content-secondary">
              Intensity / Cutoff ({Math.round(intensity * 100)}%)
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="flex-1"
              />
              {spec.mode === 'chroma' && (
                <select value={chromaKey} onChange={(e) => setChromaKey(e.target.value as 'green' | 'blue')} className="px-2 py-1 rounded-lg border border-line bg-base text-content">
                  <option value="green">Green Screen</option>
                  <option value="blue">Blue Screen</option>
                </select>
              )}
            </label>
          )}

          {spec.mode === 'target-kb' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-content-secondary">Target max size:</span>
              {[50, 100, 200, 500].map((kb) => (
                <button key={kb} type="button" onClick={() => setTargetKb(kb)} className={`px-3 py-1.5 rounded-lg border font-mono ${targetKb === kb ? 'border-brand text-brand font-bold' : 'border-line text-content-secondary'}`}>
                  {kb} KB
                </button>
              ))}
              <input type="number" min={10} max={5000} value={targetKb} onChange={(e) => setTargetKb(Number(e.target.value) || 100)} className="w-24 px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono" />
            </div>
          )}

          {spec.mode === 'color-picker' && (
            <div className="space-y-3 text-xs">
              {pickedColor && (
                <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl border border-line bg-surface-elevated font-mono">
                  <div className="flex items-center gap-2"><span className="w-6 h-6 rounded border border-line" style={{ background: pickedColor.hex }} /> Sampled: <strong>{pickedColor.hex}</strong> ({pickedColor.rgb})</div>
                  <div className="flex items-center gap-2"><span className="w-6 h-6 rounded border border-line" style={{ background: pickedColor.avgHex }} /> Average: <strong>{pickedColor.avgHex}</strong></div>
                </div>
              )}
              <canvas
                ref={pickerCanvasRef}
                onClick={(e) => {
                  const pc = pickerCanvasRef.current;
                  if (!pc) return;
                  const rect = pc.getBoundingClientRect();
                  const x = Math.min(pc.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) * pc.width) / Math.max(1, rect.width))));
                  const y = Math.min(pc.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) * pc.height) / Math.max(1, rect.height))));
                  const px = pc.getContext('2d')?.getImageData(x, y, 1, 1).data;
                  if (px) {
                    const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
                    setPickedColor((prev) => ({ hex, rgb: `rgb(${px[0]}, ${px[1]}, ${px[2]})`, avgHex: prev?.avgHex || hex }));
                  }
                }}
                className="max-w-full max-h-80 rounded-xl border border-line cursor-crosshair"
              />
            </div>
          )}

          {spec.mode === 'meme' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input value={topText} onChange={(e) => setTopText(e.target.value)} placeholder="Top meme caption" className="px-3 py-2 rounded-xl border border-line bg-base text-content" />
              <input value={bottomText} onChange={(e) => setBottomText(e.target.value)} placeholder="Bottom meme caption" className="px-3 py-2 rounded-xl border border-line bg-base text-content" />
            </div>
          )}

          {(spec.mode === 'grid-split' || spec.mode === 'contact-sheet') && (
            <label className="flex items-center gap-2 text-xs text-content-secondary">
              Grid columns:
              <input type="number" min={2} max={6} value={gridCols} onChange={(e) => setGridCols(Number(e.target.value) || 3)} className="w-20 px-2.5 py-1 rounded-lg border border-line bg-base text-content" />
            </label>
          )}

          {spec.mode === 'rounded' && (
            <label className="flex items-center gap-3 text-xs text-content-secondary">
              Corner Radius ({radiusPx}px)
              <input type="range" min={8} max={200} value={radiusPx} onChange={(e) => setRadiusPx(Number(e.target.value))} className="flex-1" />
            </label>
          )}

          {spec.mode === 'border' && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-content-secondary">
              <label className="flex items-center gap-2">Border ({borderPx}px)<input type="range" min={4} max={120} value={borderPx} onChange={(e) => setBorderPx(Number(e.target.value))} /></label>
              <label className="flex items-center gap-2">Color <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} className="w-10 h-8 rounded border border-line" /></label>
            </div>
          )}

          {spec.mode === 'combine' && (
            <div className="flex gap-2 text-xs">
              <button type="button" onClick={() => setCombineDir('horizontal')} className={`px-3 py-1.5 rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${combineDir === 'horizontal' ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>Side by Side</button>
              <button type="button" onClick={() => setCombineDir('vertical')} className={`px-3 py-1.5 rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${combineDir === 'vertical' ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>Stacked Vertical</button>
            </div>
          )}

          {(spec.mode === 'caption' || spec.mode === 'text-overlay') && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input value={captionText} onChange={(e) => setCaptionText(e.target.value)} placeholder="Caption or overlay text" className="sm:col-span-2 px-3 py-2 rounded-xl border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              {spec.mode === 'text-overlay' && (
                <>
                  <label className="flex items-center gap-2 text-content-secondary">Size ({textSizePx}px)<input type="range" min={14} max={120} value={textSizePx} onChange={(e) => setTextSizePx(Number(e.target.value))} /></label>
                  <label className="flex items-center gap-2 text-content-secondary">Color <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} className="w-10 h-8 rounded border border-line" /></label>
                  <label className="flex items-center gap-2 text-content-secondary sm:col-span-2">X ({textXPct}%)<input type="range" min={5} max={95} value={textXPct} onChange={(e) => setTextXPct(Number(e.target.value))} className="flex-1" /></label>
                  <label className="flex items-center gap-2 text-content-secondary sm:col-span-2">Y ({textYPct}%)<input type="range" min={5} max={95} value={textYPct} onChange={(e) => setTextYPct(Number(e.target.value))} className="flex-1" /></label>
                </>
              )}
            </div>
          )}

          {(spec.mode === 'redact' || spec.mode === 'pixelate') && (
            <label className="flex items-center gap-3 text-xs text-content-secondary">
              Brush Size ({brushSize}px)
              <input type="range" min={10} max={72} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} className="flex-1" />
            </label>
          )}

          {spec.mode === 'webcam' ? (
            <div className="space-y-3 text-center">
              <video ref={videoRef} className="mx-auto rounded-xl border border-line max-h-64" muted playsInline />
              <button
                type="button"
                onClick={() => captureWebcam().catch(() => {})}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Camera className="w-4 h-4" aria-hidden="true" /> Start 3s Countdown Snapshot
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-xs text-content-secondary hover:text-content">
              <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
              <span>
                {spec.mode === 'gif-maker' || spec.mode === 'contact-sheet' || spec.mode === 'combine'
                  ? 'Select multiple images to combine and export'
                  : 'Select an image file to process and download locally'}
              </span>
              <input
                type="file"
                accept={spec.mode === 'gif-frames' ? 'image/gif,.gif' : 'image/*'}
                multiple={spec.mode === 'gif-maker' || spec.mode === 'contact-sheet' || spec.mode === 'combine'}
                className="hidden"
                onChange={(e) => {
                  processFiles(Array.from(e.target.files ?? [])).catch(() => setStatus('Image processing error.'));
                }}
              />
            </label>
          )}

          {status && (
            <div className="flex items-center gap-2 text-xs text-success">
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{status}</span>
            </div>
          )}
        </div>

        {(spec.mode === 'redact' || spec.mode === 'pixelate' || spec.mode === 'viewer') && (
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {spec.mode === 'viewer' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setZoomScale((z) => Math.max(0.25, z - 0.25))} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">-</button>
                  <span className="font-mono text-content">{Math.round(zoomScale * 100)}%</span>
                  <button type="button" onClick={() => setZoomScale((z) => Math.min(4, z + 0.25))} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">+</button>
                  <button type="button" onClick={() => setRotDeg((r) => (r + 90) % 360)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"><RotateCw className="w-3.5 h-3.5" aria-hidden="true" /> 90°</button>
                  <button type="button" onClick={() => setFlipH((f) => !f)} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Flip H</button>
                  <button type="button" onClick={() => setFlipV((f) => !f)} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Flip V</button>
                </div>
              ) : (
                <span className="text-content-secondary">Click or touch-drag directly across the image to paint permanent {spec.mode}.</span>
              )}
              <button
                type="button"
                onClick={() => brushCanvasRef.current?.toBlob((b) => b && downloadBlob(b, `${spec.slug}.png`), 'image/png')}
                className="px-3.5 py-1.5 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Export PNG
              </button>
            </div>
            <div className="overflow-auto max-h-[540px] rounded-xl border border-line bg-base flex justify-center p-2">
              <canvas
                ref={brushCanvasRef}
                aria-label="Interactive image canvas"
                style={{ transform: spec.mode === 'viewer' ? `scale(${zoomScale})` : undefined, transformOrigin: 'top center' }}
                className={`max-w-full h-auto block touch-none ${spec.mode !== 'viewer' ? 'cursor-crosshair' : ''}`}
                onPointerDown={(e) => { if (spec.mode === 'redact' || spec.mode === 'pixelate') { brushDownRef.current = true; drawInteractiveBrushAt(e.clientX, e.clientY); } }}
                onPointerMove={(e) => { if (brushDownRef.current && (spec.mode === 'redact' || spec.mode === 'pixelate')) drawInteractiveBrushAt(e.clientX, e.clientY); }}
                onPointerUp={() => { brushDownRef.current = false; }}
                onPointerLeave={() => { brushDownRef.current = false; }}
              />
            </div>
          </div>
        )}

        {spec.mode === 'gif-frames' && gifFrames.length > 0 && (
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-content">Extracted GIF Frames ({gifFrames.length})</span>
              <button
                type="button"
                onClick={async () => {
                  const { default: JSZip } = await import('jszip');
                  const zip = new JSZip();
                  for (const fr of gifFrames) zip.file(`frame-${String(fr.index).padStart(3, '0')}.png`, await fr.blob.arrayBuffer());
                  downloadBlob(await zip.generateAsync({ type: 'blob' }), 'gif-frames.zip');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Download All PNGs (.ZIP)
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {gifFrames.slice(0, 24).map((fr) => (
                <div key={fr.index} className="rounded-xl border border-line bg-surface-elevated p-2 space-y-1.5">
                  <img src={fr.url} alt={`Frame ${fr.index}`} className="w-full h-24 object-contain rounded bg-base" />
                  <div className="flex items-center justify-between font-mono text-[11px] text-content-secondary">
                    <span>#{fr.index} ({fr.delayCs * 10}ms)</span>
                    <button type="button" onClick={() => downloadBlob(fr.blob, `frame-${fr.index}.png`)} className="text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">Save</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {base64DataUri && (
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 text-xs">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { navigator.clipboard.writeText(base64DataUri).catch(() => {}); setStatus('Copied Data URI'); }} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"><Copy className="w-3.5 h-3.5" aria-hidden="true" /> Copy Data URI</button>
              <button type="button" onClick={() => { navigator.clipboard.writeText(`<img src="${base64DataUri}" alt="image" />`).catch(() => {}); setStatus('Copied <img> HTML'); }} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Copy &lt;img&gt; Tag</button>
            </div>
            <textarea readOnly rows={6} value={base64DataUri} aria-label="Base64 Data URI" className="w-full rounded-xl border border-line bg-base p-3 font-mono text-content" />
          </div>
        )}

        {dimStats && (
          <div className="rounded-2xl border border-line bg-surface p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-xs">
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Width × Height</div><div className="text-brand font-bold">{dimStats.width} × {dimStats.height} px</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Aspect Ratio</div><div className="text-content font-bold">{dimStats.ratio}</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Megapixels</div><div className="text-content font-bold">{dimStats.megapixels} MP</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">File Size</div><div className="text-content">{(dimStats.bytes / 1024).toFixed(1)} KB</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated col-span-2"><div className="text-content-tertiary">MIME Type</div><div className="text-content">{dimStats.type}</div></div>
          </div>
        )}

        {asciiOut && (
          <pre className="rounded-2xl border border-line bg-surface p-4 font-mono text-[10px] leading-tight text-content overflow-auto max-h-80">
            {asciiOut}
          </pre>
        )}

        {previewUrl && (
          <div className="rounded-2xl border border-line bg-surface p-4 flex justify-center">
            <img src={previewUrl} alt="Processed result preview" className="max-h-72 rounded-xl border border-line" />
          </div>
        )}
      </div>
    </StudioToolFrame>
  );
}
