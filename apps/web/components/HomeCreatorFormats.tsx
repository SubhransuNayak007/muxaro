import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { PlatformIcon, type SupportedPlatform } from '@/components/HeroOmnibox';

const FORMATS: ReadonlyArray<{
  channel: string;
  platform: NonNullable<SupportedPlatform>;
  output: string;
  description: string;
  href: string;
}> = [
  {
    channel: 'YouTube',
    platform: 'youtube',
    output: 'Build a thumbnail',
    description: 'Make a cover image or pull a still from a clip.',
    href: '/tools/social/youtube-thumbnail-image',
  },
  {
    channel: 'Reddit',
    platform: 'reddit',
    output: 'Prepare a clip',
    description: 'Trim and compress video for a community post.',
    href: '/tools/video-compressor',
  },
  {
    channel: 'X',
    platform: 'x',
    output: 'Turn a post into a card',
    description: 'Create an editable image from a public post link.',
    href: '/tools/social/tweet-to-image',
  },
];

export default function HomeCreatorFormats() {
  return (
    <section
      aria-labelledby="creator-formats-heading"
      className="home-creator-section max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-10 sm:py-14"
    >
      <div className="home-creator-heading">
        <div>
          <h2 id="creator-formats-heading">Make assets for where they travel.</h2>
        </div>
        <p>Three direct routes into tools built for common creator tasks.</p>
      </div>

      <div className="home-creator-list">
        {FORMATS.map((format, index) => (
          <Link
            key={format.channel}
            href={format.href}
            className="home-creator-row group"
          >
            <span className="home-creator-mark" aria-hidden="true">
              <PlatformIcon platform={format.platform} className="h-[18px] w-[18px]" />
            </span>
            <span className="home-creator-channel">{format.channel}</span>
            <span className="home-creator-copy">
              <strong>{format.output}</strong>
              <small>{format.description}</small>
            </span>
            <span className="home-creator-index" aria-hidden="true">0{index + 1}</span>
            <ArrowUpRight className="home-creator-arrow" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}
