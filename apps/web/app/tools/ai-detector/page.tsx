import type { Metadata } from 'next';
import AiDetectorStudio from '@/components/forensics/AiDetectorStudio';
import ClientModuleBoundary from '@/components/shared/ClientModuleBoundary';
import {
  buildToolSoftwareAppJsonLd,
  constructMetadata,
} from '@/lib/seo';

export const metadata: Metadata = constructMetadata({
  title: 'AI Detector (Text, Images & OCR) — Free Offline Checker | MUXARO',
  description:
    'Check text sentence-by-sentence with low false-positive calibration, audit JPG/PNG/WebP images for C2PA/EXIF/residual traces, and scan text inside images with local OCR.',
  path: '/tools/ai-detector',
  keywords: [
    'ai detector',
    'ai image detector',
    'ai text detector',
    'c2pa checker',
    'image ocr detector',
    'sentence ai checker',
    'offline ai detector',
  ],
});

const SIBLINGS = [
  { href: '/tools/image/exif', title: 'EXIF & Metadata Viewer', tag: 'Metadata' },
  { href: '/tools/pdf/ocr', title: 'Make Searchable PDF (OCR)', tag: 'OCR' },
  { href: '/tools/pdf/extra/pdf-dark-mode', title: 'PDF to Dark Mode', tag: 'Dark Mode' },
  { href: '/tools/ats-checker', title: 'Multi-ATS Resume Checker', tag: 'ATS Audit' },
];

export default function AiDetectorPage() {
  const jsonLd = buildToolSoftwareAppJsonLd({
    name: 'MUXARO AI Detector (Text, Images & OCR)',
    description:
      'Browser-local AI text stylometry with sentence-by-sentence breakdown, image provenance & Laplacian/FFT residual forensics, and built-in Tesseract OCR.',
    path: '/tools/ai-detector',
    category: 'UtilitiesApplication',
    features: [
      'Sentence-by-sentence AI probability highlighting',
      'Low false-positive statistical burstiness & template calibration',
      'C2PA, Stable Diffusion, ComfyUI & camera EXIF binary inspection',
      'Laplacian residual noise floor & 1D FFT spectral analysis with heatmap',
      'Built-in offline Tesseract OCR for screenshots and documents',
    ],
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ClientModuleBoundary moduleName="AI Detector">
        <AiDetectorStudio siblings={SIBLINGS} />
      </ClientModuleBoundary>
    </>
  );
}
