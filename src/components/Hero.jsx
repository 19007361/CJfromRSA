import Arrow from './Arrow.jsx';
import SocialIcon from './SocialIcon.jsx';

export default function Hero({ site }) {
  const { hero, links } = site;
  return (
    <section className="hero" id="top">
      <div className="hero-title">
        {site.avatar && (
          <img className="avatar" src={site.avatar} alt={`Pixel art portrait of ${site.name}`} width="128" height="128" />
        )}
        <h1 className="display">{hero?.headline ?? site.name}</h1>
        {site.tagline && <p className="tagline">{site.tagline}</p>}
      </div>
      {(hero?.cta || links) && (
        <div className="hero-actions">
          {hero?.cta && (
            <a href={hero.cta.href} className="pill pill-dark pill-lg">
              {hero.cta.label} <Arrow />
            </a>
          )}
          {links?.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="pill pill-light pill-lg"
              target="_blank"
              rel="noopener noreferrer"
            >
              <SocialIcon name={link.label} />
              {link.label}
              <svg className="arrow arrow-out" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M4 10 10 4M5 4h5v5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          ))}
        </div>
      )}
      {hero?.credentials && (
        <p className="credentials">
          {hero.credentials.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </p>
      )}
    </section>
  );
}
