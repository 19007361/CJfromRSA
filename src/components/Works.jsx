import SocialIcon from './SocialIcon.jsx';

function OutArrow() {
  return (
    <svg className="arrow arrow-out" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M4 10 10 4M5 4h5v5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const external = (href) =>
  href?.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {};

function Tags({ tags }) {
  if (!tags) return null;
  return (
    <ul className="tags">
      {tags.map((tag) => <li key={tag}>{tag}</li>)}
    </ul>
  );
}

export default function Works({ works, tools, github }) {
  return (
    <section className="section" id="works" aria-label="Works">
      {works && (
        <div className="works-grid">
          {works.map((work) => (
            <a key={work.title} href={work.href ?? '#works'} className="card" {...external(work.href)}>
              <div className="card-media">
                {work.image ? <img src={work.image} alt="" loading="lazy" /> : <span>{work.title}</span>}
              </div>
              <div className="card-meta">
                <div className="card-head">
                  <h3>{work.title}</h3>
                  {work.year && <span className="card-year">{work.year}</span>}
                </div>
                <p>{work.summary}</p>
                <Tags tags={work.tags} />
                {work.linkLabel && (
                  <span className="card-link">
                    {work.linkLabel}
                    <OutArrow />
                  </span>
                )}
              </div>
            </a>
          ))}
        </div>
      )}

      {tools && (() => { const anyThumb = tools.some((t) => t.image); return (
        <div className="tools">
          <h3 className="tools-title">
            {github ? (
              <a href={github} className="pill pill-light pill-lg" {...external(github)}>
                <SocialIcon name="GitHub" />
                GitHub
                <OutArrow />
              </a>
            ) : (
              'Small tools'
            )}
          </h3>
          <ul className="tools-list">
            {tools.map((tool) => (
              <li key={tool.title}>
                <a href={tool.href} className={anyThumb ? 'tool tool-has-thumb' : 'tool'} {...external(tool.href)}>
                  {tool.image ? (
                    <img className="tool-thumb" src={tool.image} alt="" loading="lazy" />
                  ) : (
                    anyThumb && <span className="tool-thumb" aria-hidden="true" />
                  )}
                  <span className="tool-name">{tool.title}</span>
                  <span className="tool-summary">{tool.summary}</span>
                  <span className="tool-meta">
                    {tool.tags?.join(' · ')}
                    <OutArrow />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ); })()}
    </section>
  );
}
