import React from 'react';
import { constructMetadata } from '@/lib/seo';
import ImageStudioWorkspace from '@/components/image/ImageStudioWorkspace';

export const metadata = constructMetadata({
  title: 'Image Optimizer & Visual Studio | MUXARO',
  description:
    'Compress, compare, convert, resize, crop, trace SVG, extract palettes, strip EXIF, and batch-process images locally.',
  path: '/tools/image',
});

export default function ImageToolsIndexPage() {
  return <ImageStudioWorkspace initialTool="compress" />;
}
