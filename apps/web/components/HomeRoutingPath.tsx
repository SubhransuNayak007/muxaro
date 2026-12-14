import { MuxaroLogo } from '@/components/brand/MuxaroLogo';

/** A source-accurate map of the product's real file → tool → continue flow. */
export default function HomeRoutingPath() {
  return (
    <ol className="home-routing-path" aria-label="How work moves through MUXARO">
      <li>
        <span className="home-routing-index">01</span>
        <span className="home-routing-copy">
          <strong>Bring the work</strong>
          <small>File, link, or task</small>
        </span>
      </li>
      <li className="home-routing-hub">
        <span className="home-routing-index" aria-hidden="true"><MuxaroLogo size={20} /></span>
        <span className="home-routing-copy">
          <strong>MUXARO routes it</strong>
          <small>By file type or intent</small>
        </span>
      </li>
      <li>
        <span className="home-routing-index">03</span>
        <span className="home-routing-copy">
          <strong>Keep moving</strong>
          <small>Download or continue</small>
        </span>
      </li>
    </ol>
  );
}
