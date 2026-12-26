import NavMenu from './NavMenu.jsx';

export default function Nav({ site }) {
  const apps = [...(site.works ?? []), ...(site.tools ?? [])];
  const games = site.games ?? [];
  return (
    <header className="nav">
      <div className="nav-side">
        {(apps.length > 0 || games.length > 0 || site.story) && (
          <nav className="toggle" aria-label="Sections">
            {apps.length > 0 && <NavMenu label="Apps" items={apps} />}
            {games.length > 0 && <NavMenu label="Games" items={games} />}
            {site.story && <a href="#story">Story</a>}
          </nav>
        )}
      </div>
      <a href="#top" className="nav-name">{site.name}</a>
      <div className="nav-side nav-right">
        {site.contact && (
          <a href="#contact" className="pill pill-dark pill-sm">Let's chat</a>
        )}
      </div>
    </header>
  );
}
