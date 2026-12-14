import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { constructMetadata } from '@/lib/seo';
import ImageStudioWorkspace, { type ImageToolSlug } from '@/components/image/ImageStudioWorkspace';
import ClientModuleBoundary from '@/components/shared/ClientModuleBoundary';
import { IMAGE_STUDIO_PRESET_ALIASES } from '@/lib/image/image-effects-extra';

const IMAGE_TOOL_META: Record<ImageToolSlug, { title: string; description: string }> = {
  compress: { title: 'Compress Image & Split Compare', description: 'Compress JPEG, WebP, PNG, and AVIF images locally with side-by-side quality comparison.' },
  convert: { title: 'Convert Image Format', description: 'Convert PNG, JPEG, WebP, AVIF, and BMP cleanly offline.' },
  resize: { title: 'Resize Image', description: 'Scale images cleanly to exact pixel dimensions.' },
  crop: { title: 'Crop & Rotate Image', description: 'Crop aspect ratios, rotate 90/180/270 degrees, and flip images.' },
  'background-remove': { title: 'Background Cutout Tool', description: 'Remove solid or gradient image backdrops into transparent PNG.' },
  filters: { title: 'Adjust, Sharpen & Blur Image', description: 'Tune brightness, contrast, blur, sharpen kernel, and grayscale.' },
  watermark: { title: 'Image Watermark Tool', description: 'Add custom single or tiled text watermarks across photos.' },
  exif: { title: 'EXIF Inspector & Privacy Stripper', description: 'Inspect camera/location tags and scrub EXIF metadata locally.' },
  palette: { title: 'Color Palette Extractor', description: 'Extract dominant HEX, RGB, and HSL swatches from any image.' },
  'image-to-svg': { title: 'Image to SVG Vector & Optimizer', description: 'Vectorize icons/logos to SVG and minify SVG markup locally.' },
  compare: { title: 'Compare Images Visually', description: 'Inspect pixel-level heatmap diffs and similarity scores.' },
  collage: { title: 'Image Collage & Grid Maker', description: 'Combine multiple photos into clean grid collages.' },
  'social-passport': { title: 'Passport & Social Photo Resizer', description: 'Crop and size photos to passport, Instagram, and YouTube presets.' },
  batch: { title: 'Batch Image Optimizer (ZIP)', description: 'Convert, resize, and compress multiple images locally into a ZIP.' },
};

const ALIAS_MAP = Object.fromEntries(IMAGE_STUDIO_PRESET_ALIASES.map((a) => [a.slug, a]));
const SLUGS = [...(Object.keys(IMAGE_TOOL_META) as string[]), ...IMAGE_STUDIO_PRESET_ALIASES.map((a) => a.slug)];

export function generateStaticParams() {
  return SLUGS.map((tool) => ({ tool }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tool: string }>;
}): Promise<Metadata> {
  const { tool } = await params;
  const alias = ALIAS_MAP[tool];
  const meta = alias ? { title: alias.title, description: alias.description } : IMAGE_TOOL_META[tool as ImageToolSlug];
  return constructMetadata({
    title: `${meta?.title || 'Image Tool'} | MUXARO`,
    description: meta?.description || 'Client-native local image processing tool.',
    path: `/tools/image/${tool}`,
  });
}

export default async function ImageToolDynamicPage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool } = await params;
  const alias = ALIAS_MAP[tool];
  if (!IMAGE_TOOL_META[tool as ImageToolSlug] && !alias) notFound();
  return (
    <ClientModuleBoundary moduleName={alias ? alias.title : IMAGE_TOOL_META[tool as ImageToolSlug]?.title || 'Image studio'}>
      <ImageStudioWorkspace
        initialTool={(alias ? alias.targetTool : tool) as ImageToolSlug}
        initialFormat={alias?.defaultFormat}
      />
    </ClientModuleBoundary>
  );
}
