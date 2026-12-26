import { tint } from '../tint.js';

const TILES = 2;

export default function Games({ games = [] }) {
  // Fill the row with dashed placeholders until there are enough games.
  const empty = Array.from({ length: Math.max(0, TILES - games.length) }, (_, i) => games.length + i + 1);
  return (
    <section className="section" id="games" aria-label="Games">
      <h2 className="eyebrow">Games</h2>
      <div className="games-grid">
        {games.map((game) => (
          <a key={game.title} href={game.href} {...tint('game', game)}>
            <span className="game-tile">
              <img src={game.image} alt="" loading="lazy" />
            </span>
            <h3 className="game-title">{game.title}</h3>
          </a>
        ))}
        {empty.map((n) => (
          <div key={n} className="game-tile game-tile-empty">Game {n}</div>
        ))}
      </div>
    </section>
  );
}
