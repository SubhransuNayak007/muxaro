export type ImageFilterEffectName =
  | 'grayscale'
  | 'sepia'
  | 'invert'
  | 'duotone'
  | 'posterize'
  | 'threshold'
  | 'emboss'
  | 'sobel-edges'
  | 'sketch'
  | 'halftone'
  | 'pixel-art'
  | 'colorize'
  | 'vignette'
  | 'film-grain'
  | 'blur'
  | 'sharpen'
  | 'gamma'
  | 'hue-shift'
  | 'solarize'
  | 'noir'
  | 'warm'
  | 'dithering'
  | 'pixel-sort'
  | 'digicam'
  | 'fisheye'
  | 'color-blindness';

export const IMAGE_EFFECT_LIST: ReadonlyArray<{ id: ImageFilterEffectName; label: string; slug: string }> = [
  { id: 'grayscale', label: 'Grayscale', slug: 'grayscale-image' },
  { id: 'sepia', label: 'Sepia Vintage', slug: 'sepia-filter' },
  { id: 'invert', label: 'Invert Negative', slug: 'invert-image' },
  { id: 'duotone', label: 'Duotone Blend', slug: 'duotone-generator' },
  { id: 'posterize', label: 'Posterize', slug: 'posterize-image' },
  { id: 'threshold', label: 'B&W Threshold', slug: 'threshold-image' },
  { id: 'emboss', label: 'Emboss Relief', slug: 'emboss-image' },
  { id: 'sobel-edges', label: 'Sobel Edges', slug: 'edge-detection' },
  { id: 'sketch', label: 'Pencil Sketch', slug: 'photo-to-sketch' },
  { id: 'halftone', label: 'Comic Halftone', slug: 'halftone-generator' },
  { id: 'pixel-art', label: 'Pixel Art', slug: 'pixel-art-maker' },
  { id: 'colorize', label: 'Colorize Tint', slug: 'colorize-image' },
  { id: 'vignette', label: 'Vignette', slug: 'vignette-effect' },
  { id: 'film-grain', label: 'Film Grain', slug: 'film-grain' },
  { id: 'blur', label: 'Gaussian Blur', slug: 'blur-image' },
  { id: 'sharpen', label: 'Crisp Sharpen', slug: 'sharpen-image' },
  { id: 'gamma', label: 'Gamma Curve', slug: 'gamma-correction' },
  { id: 'hue-shift', label: 'Hue Rotate', slug: 'hue-shift' },
  { id: 'solarize', label: 'Solarize', slug: 'solarize-image' },
  { id: 'noir', label: 'Noir Contrast', slug: 'image-filters' },
  { id: 'warm', label: 'Warm Film', slug: 'image-effects' },
  { id: 'dithering', label: 'Floyd-Steinberg Dither', slug: 'image-dithering' },
  { id: 'pixel-sort', label: 'Pixel Sorting Glitch', slug: 'pixel-sorting' },
  { id: 'digicam', label: '2000s Digicam Filter', slug: 'digicam-filter' },
  { id: 'fisheye', label: 'Fisheye Lens Filter', slug: 'fisheye-filter' },
  { id: 'color-blindness', label: 'Photo Color Blindness Sim', slug: 'image-color-blindness' },
];

export interface ExtraImageToolSpec {
  slug: string;
  title: string;
  description: string;
  tag: string;
  mode:
    | 'effect'
    | 'signature'
    | 'chroma'
    | 'ascii'
    | 'gif-maker'
    | 'gif-frames'
    | 'meme'
    | 'grid-split'
    | 'circle'
    | 'rounded'
    | 'border'
    | 'combine'
    | 'caption'
    | 'text-overlay'
    | 'base64'
    | 'dimensions'
    | 'viewer'
    | 'remove-white'
    | 'redact'
    | 'pixelate'
    | 'contact-sheet'
    | 'webcam'
    | 'color-picker'
    | 'target-kb';
  effectId?: ImageFilterEffectName;
}

export const EXTRA_IMAGE_TOOL_SPECS: ReadonlyArray<ExtraImageToolSpec> = [
  ...IMAGE_EFFECT_LIST.map((e) => ({
    slug: e.slug,
    title: e.label,
    description: `Apply local pixel-level ${e.label} processing via HTML5 Canvas with instant PNG download.`,
    tag: '21 Effects',
    mode: 'effect' as const,
    effectId: e.id,
  })),
  { slug: 'signature-extractor', title: 'Handwritten Signature Extractor', description: 'Lift dark ink signatures off white paper into a crisp transparent PNG.', tag: 'Signature', mode: 'signature' },
  { slug: 'green-screen-remover', title: 'Green & Blue Screen Chroma Key', description: 'Remove green or blue screen backdrops with automatic edge spill suppression.', tag: 'Chroma Key', mode: 'chroma' },
  { slug: 'remove-white-background', title: 'Remove White Background PNG', description: 'Turn crisp white or near-white photo backgrounds into smooth alpha transparency.', tag: 'Alpha Cutout', mode: 'remove-white' },
  { slug: 'image-to-ascii', title: 'Image to ASCII Art Converter', description: 'Convert photos and logos into monospace ASCII text art.', tag: 'ASCII Art', mode: 'ascii' },
  { slug: 'gif-maker', title: 'Images to Animated GIF Maker', description: 'Encode multiple PNG/JPG frames into a looping animated GIF89a locally.', tag: 'GIF Maker', mode: 'gif-maker' },
  { slug: 'gif-frames', title: 'GIF Frame Extractor to PNG / ZIP', description: 'Decode animated GIF87a/89a binary frames locally into individual crisp PNG images.', tag: 'GIF Frames', mode: 'gif-frames' },
  { slug: 'image-redact', title: 'Blur & Black-Bar Image Redactor', description: 'Paint permanent pixel redaction rectangles over sensitive screenshot details interactively.', tag: 'Redact', mode: 'redact' },
  { slug: 'image-pixelate', title: 'Interactive Brush Pixelator', description: 'Drag across faces, license plates, or text to apply reversible-free pixelation blocks.', tag: 'Pixelate', mode: 'pixelate' },
  { slug: 'meme-generator', title: 'Meme & Caption Image Generator', description: 'Overlay classic bold top and bottom captions on any photo locally.', tag: 'Meme', mode: 'meme' },
  { slug: 'add-caption', title: 'Framed Photo Caption Banner', description: 'Attach a clean typographic caption strip beneath photos or product shots.', tag: 'Caption Bar', mode: 'caption' },
  { slug: 'add-text-to-image', title: 'Add Styled Text Overlay', description: 'Position custom text headlines at any coordinate, font size, and color on an image.', tag: 'Text Layer', mode: 'text-overlay' },
  { slug: 'image-split', title: 'Grid Image Tile Splitter', description: 'Slice an image into uniform grid tiles (e.g., 3×3 Instagram grids) as PNGs.', tag: 'Grid Split', mode: 'grid-split' },
  { slug: 'circle-crop', title: 'Circle Avatar Cropper', description: 'Export crisp circular profile avatars with transparent backgrounds.', tag: 'Circle PNG', mode: 'circle' },
  { slug: 'rounded-corners', title: 'Rounded Corners PNG Cropper', description: 'Clip any image with smooth custom border radius and transparent outer corners.', tag: 'Rounded', mode: 'rounded' },
  { slug: 'image-border', title: 'Add Custom Image Border Frame', description: 'Wrap photos cleanly inside customizable solid borders and padding.', tag: 'Border', mode: 'border' },
  { slug: 'image-combine', title: 'Combine Images Horizontally / Vertically', description: 'Join multiple photos cleanly side-by-side or stacked into one composite PNG.', tag: 'Combine', mode: 'combine' },
  { slug: 'image-to-base64', title: 'Image to Base64 Data URI', description: 'Encode local images into copyable Base64 Data URIs, CSS url() and HTML img tags.', tag: 'Base64', mode: 'base64' },
  { slug: 'image-dimensions', title: 'Image Dimensions & Metadata Inspector', description: 'Check exact pixel dimensions, aspect ratio, megapixels, MIME type and byte weight.', tag: 'Inspect', mode: 'dimensions' },
  { slug: 'image-viewer', title: 'Interactive Zoom & Flip Image Viewer', description: 'Inspect local images smoothly with zoom controls, 90° rotation and horizontal/vertical flip.', tag: 'Viewer', mode: 'viewer' },
  { slug: 'contact-sheet', title: 'Captioned Contact Sheet', description: 'Arrange multiple images in a clean labeled contact sheet grid PNG.', tag: 'Contact Sheet', mode: 'contact-sheet' },
  { slug: 'webcam-photo', title: 'Webcam Countdown Capture', description: 'Take crisp browser camera snapshots with a 3-second countdown locally.', tag: 'Webcam', mode: 'webcam' },
  { slug: 'image-color-picker', title: 'Image Eyedropper & Average Color', description: 'Click anywhere on a photo to sample exact HEX/RGB/HSL pixels and compute average color.', tag: 'Color Picker', mode: 'color-picker' },
  { slug: 'compress-image-to-kb', title: 'Compress Image to Exact KB', description: 'Auto-tune JPEG/WebP quality & scale until an image fits strictly under 50 KB, 100 KB, or 200 KB.', tag: 'Target KB', mode: 'target-kb' },
];

export const IMAGE_STUDIO_PRESET_ALIASES: ReadonlyArray<{
  slug: string;
  targetTool: 'compress' | 'convert' | 'resize' | 'crop' | 'background-remove' | 'filters' | 'watermark' | 'exif' | 'palette' | 'compare' | 'batch';
  defaultFormat?: 'jpeg' | 'png' | 'webp' | 'avif';
  title: string;
  description: string;
  tag: string;
}> = [
  { slug: 'jpg-to-png', targetTool: 'convert', defaultFormat: 'png', title: 'JPG to PNG Converter', description: 'Convert JPEG photos cleanly to lossless transparent-ready PNG offline.', tag: 'JPG → PNG' },
  { slug: 'png-to-jpg', targetTool: 'convert', defaultFormat: 'jpeg', title: 'PNG to JPG Converter', description: 'Convert heavy PNG graphics into compact JPEG images locally.', tag: 'PNG → JPG' },
  { slug: 'jpg-to-webp', targetTool: 'convert', defaultFormat: 'webp', title: 'JPG to WebP Converter', description: 'Compress JPEG images into modern fast-loading WebP assets locally.', tag: 'JPG → WebP' },
  { slug: 'png-to-webp', targetTool: 'convert', defaultFormat: 'webp', title: 'PNG to WebP Converter', description: 'Convert PNGs into crisp alpha-preserving WebP images offline.', tag: 'PNG → WebP' },
  { slug: 'webp-to-jpg', targetTool: 'convert', defaultFormat: 'jpeg', title: 'WebP to JPG Converter', description: 'Convert WebP downloads cleanly to universally supported JPG.', tag: 'WebP → JPG' },
  { slug: 'webp-to-png', targetTool: 'convert', defaultFormat: 'png', title: 'WebP to PNG Converter', description: 'Decode WebP images cleanly into lossless PNG files locally.', tag: 'WebP → PNG' },
  { slug: 'avif-to-jpg', targetTool: 'convert', defaultFormat: 'jpeg', title: 'AVIF to JPG Converter', description: 'Convert next-gen AVIF files into compatible JPG images locally.', tag: 'AVIF → JPG' },
  { slug: 'avif-to-png', targetTool: 'convert', defaultFormat: 'png', title: 'AVIF to PNG Converter', description: 'Decode AVIF frames into crisp lossless PNG assets offline.', tag: 'AVIF → PNG' },
  { slug: 'bmp-to-png', targetTool: 'convert', defaultFormat: 'png', title: 'BMP to PNG Converter', description: 'Shrink uncompressed BMP bitmaps cleanly into lossless PNG.', tag: 'BMP → PNG' },
  { slug: 'gif-to-png', targetTool: 'convert', defaultFormat: 'png', title: 'GIF to PNG Converter', description: 'Convert static GIF graphics cleanly into full-color PNG files.', tag: 'GIF → PNG' },
  { slug: 'batch-resize', targetTool: 'batch', title: 'Batch Resize Images (ZIP)', description: 'Resize dozens of images proportionally in one local batch pass.', tag: 'Batch Resize' },
  { slug: 'batch-convert', targetTool: 'batch', title: 'Batch Image Format Converter (ZIP)', description: 'Convert batches of photos cleanly between WebP, PNG and JPG locally.', tag: 'Batch Convert' },
  { slug: 'batch-compress', targetTool: 'batch', title: 'Batch Image Compressor (ZIP)', description: 'Compress multiple images locally and package into one ZIP download.', tag: 'Batch Zip' },
  { slug: 'batch-rotate', targetTool: 'crop', title: 'Rotate Multiple & Single Images', description: 'Rotate photos 90°, 180°, or 270° cleanly with zero quality loss.', tag: 'Rotate' },
  { slug: 'batch-crop', targetTool: 'crop', title: 'Crop Image Aspect Ratios', description: 'Crop photos to custom dimensions or 1:1, 16:9, 4:5 presets.', tag: 'Crop' },
  { slug: 'image-compress', targetTool: 'compress', title: 'Image Compressor Pro', description: 'Compress JPG, PNG, WebP and AVIF with split-screen quality preview.', tag: 'Compress' },
  { slug: 'image-convert', targetTool: 'convert', title: 'Universal Image Converter', description: 'Convert between PNG, JPG, WebP, AVIF and BMP in browser memory.', tag: 'Convert' },
  { slug: 'image-resize', targetTool: 'resize', title: 'Image Dimension Resizer', description: 'Scale images to exact pixel widths and heights cleanly offline.', tag: 'Resize' },
  { slug: 'image-crop', targetTool: 'crop', title: 'Precision Image Cropper', description: 'Crop, rotate and aspect-fit any image in browser memory.', tag: 'Crop' },
  { slug: 'image-rotate', targetTool: 'crop', title: 'Rotate Image 90° / 180° / 270°', description: 'Rotate orientation quickly without re-uploading photos.', tag: 'Rotate' },
  { slug: 'image-flip', targetTool: 'crop', title: 'Flip Image Horizontally / Vertically', description: 'Mirror images horizontally or vertically cleanly locally.', tag: 'Flip' },
  { slug: 'image-metadata', targetTool: 'exif', title: 'Image Metadata & EXIF Inspector', description: 'Inspect camera model, lens, DPI and GPS EXIF tags locally.', tag: 'Metadata' },
  { slug: 'exif-viewer', targetTool: 'exif', title: 'EXIF Camera Data Viewer', description: 'Read hidden EXIF camera parameters safely inside your browser.', tag: 'EXIF View' },
  { slug: 'exif-remover', targetTool: 'exif', title: 'Strip GPS & EXIF Privacy Data', description: 'Scrub camera serials and GPS coordinates cleanly from photos.', tag: 'Strip EXIF' },
  { slug: 'remove-background', targetTool: 'background-remove', title: 'One-Tap Background Cutout', description: 'Remove solid or gradient studio backdrops to transparent PNG.', tag: 'Cutout' },
  { slug: 'color-extractor', targetTool: 'palette', title: 'Extract Palette Colors from Image', description: 'Sample dominant color swatches cleanly from photos and logos.', tag: 'Palette' },
  { slug: 'image-palette', targetTool: 'palette', title: 'Photo Color Swatch Generator', description: 'Generate CSS-ready color swatches directly from any uploaded image.', tag: 'Swatches' },
  { slug: 'image-compare', targetTool: 'compare', title: 'Side-by-Side Image Diff Compare', description: 'Inspect pixel diffs and visual similarity scores locally.', tag: 'Compare' },
  { slug: 'image-watermark', targetTool: 'watermark', title: 'Watermark Photos & Proofs', description: 'Stamp custom diagonal or tiled copyright watermarks offline.', tag: 'Watermark' },
];

export const EXTRA_IMAGE_SPEC_MAP: Record<string, ExtraImageToolSpec> = Object.fromEntries(
  EXTRA_IMAGE_TOOL_SPECS.map((s) => [s.slug, s])
);

function clamp8(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function applyArtisticPixelEffect(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  effect: ImageFilterEffectName,
  intensity = 0.75
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const strength = Math.max(0.05, Math.min(1, intensity));

  if (effect === 'emboss' || effect === 'sobel-edges' || effect === 'sharpen' || effect === 'blur' || effect === 'sketch') {
    const gray = new Float32Array(width * height);
    for (let i = 0; i < width * height; i += 1) {
      const p = i * 4;
      gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    }
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = (y * width + x) * 4;
        if (effect === 'sobel-edges' || effect === 'sketch') {
          const tl = gray[(y - 1) * width + (x - 1)];
          const tc = gray[(y - 1) * width + x];
          const tr = gray[(y - 1) * width + (x + 1)];
          const ml = gray[y * width + (x - 1)];
          const mr = gray[y * width + (x + 1)];
          const bl = gray[(y + 1) * width + (x - 1)];
          const bc = gray[(y + 1) * width + x];
          const br = gray[(y + 1) * width + (x + 1)];
          const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
          const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
          const mag = clamp8(Math.sqrt(gx * gx + gy * gy) * strength);
          const v = effect === 'sketch' ? 255 - mag : mag;
          out[idx] = v;
          out[idx + 1] = v;
          out[idx + 2] = v;
        } else if (effect === 'emboss') {
          const diff = gray[(y + 1) * width + (x + 1)] - gray[(y - 1) * width + (x - 1)];
          const v = clamp8(128 + diff * (1 + strength));
          out[idx] = v;
          out[idx + 1] = v;
          out[idx + 2] = v;
        } else if (effect === 'blur') {
          for (let c = 0; c < 3; c += 1) {
            const sum =
              rgba[((y - 1) * width + x) * 4 + c] +
              rgba[(y * width + (x - 1)) * 4 + c] +
              rgba[(y * width + x) * 4 + c] * 2 +
              rgba[(y * width + (x + 1)) * 4 + c] +
              rgba[((y + 1) * width + x) * 4 + c];
            out[idx + c] = clamp8(sum / 6);
          }
        } else {
          for (let c = 0; c < 3; c += 1) {
            const val =
              rgba[(y * width + x) * 4 + c] * 5 -
              rgba[((y - 1) * width + x) * 4 + c] -
              rgba[((y + 1) * width + x) * 4 + c] -
              rgba[(y * width + (x - 1)) * 4 + c] -
              rgba[(y * width + (x + 1)) * 4 + c];
            out[idx + c] = clamp8(rgba[idx + c] * (1 - strength) + val * strength);
          }
        }
      }
    }
    return out;
  }

  if (effect === 'pixel-art' || effect === 'halftone') {
    const block = Math.max(3, Math.round(4 + strength * 12));
    for (let by = 0; by < height; by += block) {
      for (let bx = 0; bx < width; bx += block) {
        const sp = (Math.min(height - 1, by + Math.floor(block / 2)) * width + Math.min(width - 1, bx + Math.floor(block / 2))) * 4;
        const r = rgba[sp];
        const g = rgba[sp + 1];
        const b = rgba[sp + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const radiusSq = ((1 - lum) * (block * 0.58)) ** 2;
        for (let py = by; py < Math.min(height, by + block); py += 1) {
          for (let px = bx; px < Math.min(width, bx + block); px += 1) {
            const idx = (py * width + px) * 4;
            if (effect === 'pixel-art') {
              out[idx] = r;
              out[idx + 1] = g;
              out[idx + 2] = b;
            } else {
              const dx = px - (bx + block / 2);
              const dy = py - (by + block / 2);
              const inDot = dx * dx + dy * dy <= radiusSq;
              const v = inDot ? 24 : 244;
              out[idx] = v;
              out[idx + 1] = v;
              out[idx + 2] = v;
            }
          }
        }
      }
    }
    return out;
  }

  const levels = Math.max(2, Math.round(2 + (1 - strength) * 6));
  const thresh = Math.round(strength * 255);
  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.sqrt(cx * cx + cy * cy) || 1;
  let grainSeed = 1337;

  for (let i = 0; i < width * height; i += 1) {
    const p = i * 4;
    let r = rgba[p];
    let g = rgba[p + 1];
    let b = rgba[p + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (effect === 'grayscale') {
      r = g = b = lum;
    } else if (effect === 'sepia') {
      r = clamp8(r * 0.393 + g * 0.769 + b * 0.189);
      g = clamp8(rgba[p] * 0.349 + g * 0.686 + b * 0.168);
      b = clamp8(rgba[p] * 0.272 + g * 0.534 + b * 0.131);
    } else if (effect === 'invert') {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    } else if (effect === 'duotone') {
      const t = lum / 255;
      r = clamp8(26 + t * (96 - 26));
      g = clamp8(32 + t * (165 - 32));
      b = clamp8(74 + t * (250 - 74));
    } else if (effect === 'posterize') {
      const step = 255 / (levels - 1);
      r = clamp8(Math.round(r / step) * step);
      g = clamp8(Math.round(g / step) * step);
      b = clamp8(Math.round(b / step) * step);
    } else if (effect === 'threshold') {
      const v = lum >= thresh ? 255 : 0;
      r = g = b = v;
    } else if (effect === 'colorize') {
      r = clamp8(lum * 0.35 + 30);
      g = clamp8(lum * 0.72 + 45);
      b = clamp8(lum * 1.15 + 35);
    } else if (effect === 'vignette') {
      const y = Math.floor(i / width);
      const x = i - y * width;
      const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / maxDist;
      const factor = Math.max(0.25, 1 - d * d * strength * 0.9);
      r *= factor;
      g *= factor;
      b *= factor;
    } else if (effect === 'film-grain') {
      grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
      const delta = ((grainSeed / 4294967296) - 0.5) * (strength * 72);
      r += delta;
      g += delta;
      b += delta;
    } else if (effect === 'gamma') {
      const invG = 1 / Math.max(0.25, strength * 2);
      r = 255 * (r / 255) ** invG;
      g = 255 * (g / 255) ** invG;
      b = 255 * (b / 255) ** invG;
    } else if (effect === 'hue-shift') {
      const ang = strength * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const nr = r * (0.213 + cos * 0.787 - sin * 0.213) + g * (0.715 - cos * 0.715 - sin * 0.715) + b * (0.072 - cos * 0.072 + sin * 0.928);
      const ng = r * (0.213 - cos * 0.213 + sin * 0.143) + g * (0.715 + cos * 0.285 + sin * 0.14) + b * (0.072 - cos * 0.072 - sin * 0.283);
      const nb = r * (0.213 - cos * 0.213 - sin * 0.787) + g * (0.715 - cos * 0.715 + sin * 0.715) + b * (0.072 + cos * 0.928 + sin * 0.072);
      r = nr;
      g = ng;
      b = nb;
    } else if (effect === 'solarize') {
      if (r > 128) r = 255 - r;
      if (g > 128) g = 255 - g;
      if (b > 128) b = 255 - b;
    } else if (effect === 'noir') {
      const n = lum < 128 ? lum * 0.75 : Math.min(255, 128 + (lum - 128) * 1.45);
      r = g = b = n;
    } else if (effect === 'color-blindness') {
      // Deuteranopia LMS-derived simulation matrix (strength >= 0.66: tritanopia, <0.33: protanopia, middle: deuteranopia)
      if (strength < 0.34) {
        const nr = 0.567 * r + 0.433 * g;
        const ng = 0.558 * r + 0.442 * g;
        const nb = 0.242 * g + 0.758 * b;
        r = nr; g = ng; b = nb;
      } else if (strength < 0.67) {
        const nr = 0.625 * r + 0.375 * g;
        const ng = 0.700 * r + 0.300 * g;
        const nb = 0.300 * g + 0.700 * b;
        r = nr; g = ng; b = nb;
      } else {
        const nr = 0.950 * r + 0.050 * g;
        const ng = 0.433 * g + 0.567 * b;
        const nb = 0.475 * g + 0.525 * b;
        r = nr; g = ng; b = nb;
      }
    } else if (effect === 'digicam') {
      const y = Math.floor(i / width);
      const x = i - y * width;
      const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / maxDist;
      const vig = Math.max(0.45, 1 - d * d * 0.65);
      grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
      const noise = ((grainSeed / 4294967296) - 0.5) * (strength * 36);
      r = (r * 1.06 + 14 + noise) * vig;
      g = (g * 1.03 + 8 + noise) * vig;
      b = (b * 0.92 - 4 + noise) * vig;
    } else {
      r += 18;
      g += 6;
      b -= 12;
    }

    out[p] = clamp8(r);
    out[p + 1] = clamp8(g);
    out[p + 2] = clamp8(b);
  }

  if (effect === 'dithering') {
    const buf = new Float32Array(width * height);
    for (let i = 0; i < width * height; i += 1) {
      const p = i * 4;
      buf[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    }
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x;
        const old = buf[idx];
        const next = old >= 128 ? 255 : 0;
        const err = (old - next) * strength;
        const p = idx * 4;
        out[p] = out[p + 1] = out[p + 2] = next;
        if (x + 1 < width) buf[idx + 1] += (err * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) buf[idx + width - 1] += (err * 3) / 16;
          buf[idx + width] += (err * 5) / 16;
          if (x + 1 < width) buf[idx + width + 1] += err / 16;
        }
      }
    }
  } else if (effect === 'pixel-sort') {
    const threshold = Math.round((1 - strength) * 180 + 40);
    for (let y = 0; y < height; y += 1) {
      const rowStart = y * width;
      let spanStart = -1;
      for (let x = 0; x <= width; x += 1) {
        const p = (rowStart + x) * 4;
        const lum = x < width ? 0.299 * out[p] + 0.587 * out[p + 1] + 0.114 * out[p + 2] : -1;
        if (lum >= threshold && spanStart === -1) {
          spanStart = x;
        } else if ((lum < threshold || x === width) && spanStart !== -1) {
          const span: Array<[number, number, number, number]> = [];
          for (let k = spanStart; k < x; k += 1) {
            const kp = (rowStart + k) * 4;
            span.push([out[kp], out[kp + 1], out[kp + 2], 0.299 * out[kp] + 0.587 * out[kp + 1] + 0.114 * out[kp + 2]]);
          }
          span.sort((a, b) => a[3] - b[3]);
          for (let k = spanStart; k < x; k += 1) {
            const kp = (rowStart + k) * 4;
            const px = span[k - spanStart];
            out[kp] = px[0];
            out[kp + 1] = px[1];
            out[kp + 2] = px[2];
          }
          spanStart = -1;
        }
      }
    }
  } else if (effect === 'fisheye') {
    const k = strength * 0.9;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const nx = (x - cx) / cx;
        const ny = (y - cy) / cy;
        const r = Math.sqrt(nx * nx + ny * ny);
        const dp = (y * width + x) * 4;
        if (r > 1) {
          out[dp] = 12; out[dp + 1] = 14; out[dp + 2] = 20;
          continue;
        }
        const nr = Math.pow(r, 1 + k);
        const sx = Math.min(width - 1, Math.max(0, Math.round(cx + (r > 0 ? (nx / r) * nr * cx : 0))));
        const sy = Math.min(height - 1, Math.max(0, Math.round(cy + (r > 0 ? (ny / r) * nr * cy : 0))));
        const sp = (sy * width + sx) * 4;
        out[dp] = rgba[sp];
        out[dp + 1] = rgba[sp + 1];
        out[dp + 2] = rgba[sp + 2];
      }
    }
  }

  return out;
}

export function extractSignatureFromRgba(
  rgba: Uint8ClampedArray,
  cutoff = 185,
  inkHex = '#0f172a'
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  const rInk = parseInt(inkHex.slice(1, 3) || '0f', 16);
  const gInk = parseInt(inkHex.slice(3, 5) || '17', 16);
  const bInk = parseInt(inkHex.slice(5, 7) || '2a', 16);

  for (let i = 0; i < rgba.length; i += 4) {
    const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    if (lum > cutoff) {
      out[i + 3] = 0;
    } else {
      out[i] = rInk;
      out[i + 1] = gInk;
      out[i + 2] = bInk;
      out[i + 3] = clamp8(((cutoff - lum) / Math.max(1, cutoff)) * 255 * 1.6);
    }
  }
  return out;
}

export function removeChromaKeyRgba(
  rgba: Uint8ClampedArray,
  keyColor: 'green' | 'blue' = 'green',
  tolerance = 55
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const dom = keyColor === 'green' ? g - Math.max(r, b) : b - Math.max(r, g);
    if (dom > tolerance) {
      out[i + 3] = 0;
    } else if (dom > tolerance * 0.4) {
      // Spill suppression on semi-transparent edges
      out[i + 3] = clamp8((1 - (dom - tolerance * 0.4) / (tolerance * 0.6)) * rgba[i + 3]);
      if (keyColor === 'green') out[i + 1] = Math.min(g, Math.round((r + b) / 2 + 12));
      else out[i + 2] = Math.min(b, Math.round((r + g) / 2 + 12));
    }
  }
  return out;
}

const ASCII_RAMP = '@%#*+=-:. ';

export function rgbaToAsciiArt(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cols = 64
): string {
  const stepX = Math.max(1, Math.floor(width / cols));
  const stepY = Math.max(1, Math.round(stepX * 1.9));
  const lines: string[] = [];
  for (let y = 0; y < height; y += stepY) {
    let line = '';
    for (let x = 0; x < width; x += stepX) {
      const p = (y * width + x) * 4;
      const lum = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
      const chIdx = Math.min(ASCII_RAMP.length - 1, Math.max(0, Math.floor(lum * (ASCII_RAMP.length - 1))));
      line += ASCII_RAMP[chIdx];
    }
    lines.push(line);
  }
  return lines.join('\n');
}

/**
 * Pure TypeScript uncompressed/LZW GIF89a animated encoder using a 216-color web-safe palette.
 */
export function encodeIndexedFramesToGifBytes(
  frames: { rgba: Uint8ClampedArray; delayCs?: number }[],
  width: number,
  height: number
): Uint8Array {
  if (frames.length === 0) throw new Error('At least one frame required.');
  const bytes: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i += 1) bytes.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // Global 256-entry palette: first 216 are 6x6x6 RGB cube
  pushStr('GIF89a');
  pushU16(width);
  pushU16(height);
  bytes.push(0xf7, 0x00, 0x00); // GCT flag + 8-bit palette (256 colors)

  for (let i = 0; i < 256; i += 1) {
    if (i < 216) {
      const r = Math.floor(i / 36) * 51;
      const g = (Math.floor(i / 6) % 6) * 51;
      const b = (i % 6) * 51;
      bytes.push(r, g, b);
    } else {
      bytes.push(0, 0, 0);
    }
  }

  // Netscape 2.0 loop forever block
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  for (const frame of frames) {
    const delayCs = Math.max(2, Math.round(frame.delayCs ?? 20));
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    bytes.push(0x00, 0x00);

    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    bytes.push(0x00); // no LCT

    const minCodeSize = 8;
    bytes.push(minCodeSize);
    const clearCode = 256;
    const eoiCode = 257;

    // Emit valid uncompressed-style 9-bit LZW stream resetting before table overflow
    const streamBits: number[] = [];
    const emitBits = (code: number, size: number) => {
      for (let b = 0; b < size; b += 1) {
        streamBits.push((code >> b) & 1);
      }
    };

    emitBits(clearCode, 9);
    let countSinceClear = 0;
    const pixelCount = width * height;
    for (let i = 0; i < pixelCount; i += 1) {
      const p = i * 4;
      const rIdx = Math.round((frame.rgba[p] / 255) * 5);
      const gIdx = Math.round((frame.rgba[p + 1] / 255) * 5);
      const bIdx = Math.round((frame.rgba[p + 2] / 255) * 5);
      emitBits(rIdx * 36 + gIdx * 6 + bIdx, 9);
      countSinceClear += 1;
      if (countSinceClear >= 240) {
        emitBits(clearCode, 9);
        countSinceClear = 0;
      }
    }
    emitBits(eoiCode, 9);

    const packed: number[] = [];
    for (let i = 0; i < streamBits.length; i += 8) {
      let byteVal = 0;
      for (let b = 0; b < 8 && i + b < streamBits.length; b += 1) {
        byteVal |= streamBits[i + b] << b;
      }
      packed.push(byteVal);
    }

    for (let off = 0; off < packed.length; off += 255) {
      const chunk = packed.slice(off, off + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0x00); // sub-block terminator
  }

  bytes.push(0x3b); // GIF trailer
  return new Uint8Array(bytes);
}

/**
 * Pure-TS GIF87a / GIF89a binary decoder extracting composed RGBA frames.
 */
export function extractGifFramesFromBytes(data: Uint8Array): {
  width: number;
  height: number;
  frames: { delayCs: number; rgba: Uint8ClampedArray }[];
} {
  if (data.length < 14 || data[0] !== 0x47 || data[1] !== 0x49 || data[2] !== 0x46) {
    throw new Error('Not a valid GIF binary stream.');
  }
  const u16 = (off: number) => data[off] | (data[off + 1] << 8);
  const width = u16(6);
  const height = u16(8);
  const packed = data[10];
  let pos = 13;

  const readPalette = (flagByte: number): number[] | null => {
    const has = (flagByte & 0x80) !== 0;
    if (!has) return null;
    const count = 1 << ((flagByte & 0x07) + 1);
    const out: number[] = [];
    for (let i = 0; i < count; i += 1) {
      out.push(data[pos], data[pos + 1], data[pos + 2]);
      pos += 3;
    }
    return out;
  };

  const gct = readPalette(packed);
  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames: { delayCs: number; rgba: Uint8ClampedArray }[] = [];

  let delayCs = 10;
  let disposal = 0;
  let transparentIdx = -1;

  const skipSubBlocks = () => {
    while (pos < data.length) {
      const sz = data[pos++];
      if (sz === 0) break;
      pos += sz;
    }
  };

  const readSubBlocks = (): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (pos < data.length) {
      const sz = data[pos++];
      if (sz === 0) break;
      const slice = data.subarray(pos, pos + sz);
      chunks.push(slice);
      total += slice.length;
      pos += sz;
    }
    const merged = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      merged.set(c, off);
      off += c.length;
    }
    return merged;
  };

  const decodeLzw = (minCodeSize: number, bytesIn: Uint8Array, expectedPixels: number): number[] => {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let codeMask = (1 << codeSize) - 1;
    let dict: number[][] = [];
    const resetDict = () => {
      dict = Array.from({ length: clearCode + 2 }, (_, i) => (i < clearCode ? [i] : []));
      codeSize = minCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
    };
    resetDict();

    const outPixels: number[] = [];
    let bitBuf = 0;
    let bitCnt = 0;
    let bytePtr = 0;
    const nextCode = (): number | null => {
      while (bitCnt < codeSize && bytePtr < bytesIn.length) {
        bitBuf |= bytesIn[bytePtr++] << bitCnt;
        bitCnt += 8;
      }
      if (bitCnt < codeSize) return null;
      const code = bitBuf & codeMask;
      bitBuf >>= codeSize;
      bitCnt -= codeSize;
      return code;
    };

    let prevSeq: number[] | null = null;
    while (outPixels.length < expectedPixels) {
      const code = nextCode();
      if (code === null || code === eoiCode) break;
      if (code === clearCode) {
        resetDict();
        prevSeq = null;
        continue;
      }
      let seq: number[];
      if (code < dict.length) {
        seq = dict[code];
      } else if (code === dict.length && prevSeq) {
        seq = [...prevSeq, prevSeq[0]];
      } else {
        break;
      }
      for (const px of seq) outPixels.push(px);
      if (prevSeq && dict.length < 4096) {
        dict.push([...prevSeq, seq[0]]);
        if (dict.length === 1 << codeSize && codeSize < 12) {
          codeSize += 1;
          codeMask = (1 << codeSize) - 1;
        }
      }
      prevSeq = seq;
    }
    return outPixels;
  };

  while (pos < data.length) {
    const blockId = data[pos++];
    if (blockId === 0x3b) break;
    if (blockId === 0x21) {
      const label = data[pos++];
      if (label === 0xf9 && pos < data.length) {
        const blkSize = data[pos++];
        const flags = data[pos];
        disposal = (flags >> 2) & 0x07;
        delayCs = u16(pos + 1) || 10;
        transparentIdx = (flags & 0x01) !== 0 ? data[pos + 3] : -1;
        pos += blkSize;
        if (data[pos] === 0) pos += 1;
      } else {
        skipSubBlocks();
      }
    } else if (blockId === 0x2c) {
      const ix = u16(pos);
      const iy = u16(pos + 2);
      const iw = u16(pos + 4);
      const ih = u16(pos + 6);
      const imgPacked = data[pos + 8];
      pos += 9;
      const lct = readPalette(imgPacked);
      const palette = lct || gct || [];
      const interlaced = (imgPacked & 0x40) !== 0;
      const minCodeSize = data[pos++];
      const lzwBytes = readSubBlocks();
      const prevCanvas = disposal === 3 ? new Uint8ClampedArray(canvas) : null;
      const indices = decodeLzw(minCodeSize, lzwBytes, iw * ih);

      const interlaceOrder = interlaced
        ? (() => {
            const rows: number[] = [];
            for (const [start, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) {
              for (let r = start; r < ih; r += step) rows.push(r);
            }
            return rows;
          })()
        : null;

      for (let r = 0; r < ih; r += 1) {
        const destY = iy + (interlaceOrder ? interlaceOrder[r] ?? r : r);
        if (destY >= height) continue;
        for (let c = 0; c < iw; c += 1) {
          const destX = ix + c;
          if (destX >= width) continue;
          const colorIdx = indices[r * iw + c];
          if (colorIdx === undefined || colorIdx === transparentIdx) continue;
          const pOff = colorIdx * 3;
          const dOff = (destY * width + destX) * 4;
          canvas[dOff] = palette[pOff] ?? 0;
          canvas[dOff + 1] = palette[pOff + 1] ?? 0;
          canvas[dOff + 2] = palette[pOff + 2] ?? 0;
          canvas[dOff + 3] = 255;
        }
      }

      frames.push({ delayCs, rgba: new Uint8ClampedArray(canvas) });

      if (disposal === 2) {
        for (let r = 0; r < ih; r += 1) {
          const dy = iy + r;
          if (dy >= height) continue;
          for (let c = 0; c < iw; c += 1) {
            const dx = ix + c;
            if (dx >= width) continue;
            const dOff = (dy * width + dx) * 4;
            canvas[dOff] = 0;
            canvas[dOff + 1] = 0;
            canvas[dOff + 2] = 0;
            canvas[dOff + 3] = 0;
          }
        }
      } else if (disposal === 3 && prevCanvas) {
        canvas.set(prevCanvas);
      }
      disposal = 0;
      transparentIdx = -1;
    } else {
      break;
    }
  }

  return { width, height, frames };
}
