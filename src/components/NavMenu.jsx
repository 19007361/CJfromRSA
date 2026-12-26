import { useEffect, useId, useRef, useState } from 'react';
import { external, isExternal } from '../external.js';
import { tint } from '../tint.js';

function Chevron() {
  return (
    <svg className="menu-chevron" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M2 3.5 5 6.5l3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function OffsiteIcon() {
  return (
    <svg className="menu-offsite" width="14" height="14" viewBox="0 0 14 14" role="img" aria-label="(opens another site in a new tab)">
      <path d="M6 3H3.5A1.5 1.5 0 0 0 2 4.5v6A1.5 1.5 0 0 0 3.5 12h6a1.5 1.5 0 0 0 1.5-1.5V8M8.5 2H12v3.5M12 2 6.5 7.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// A nav button that opens a list of links. items: [{ title, href, background, menuBackground, dark }]
// A row uses menuBackground, or else the same background as the item's card.
export default function NavMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    // Close on a click or keyboard focus anywhere outside, and on Esc.
    const onOutside = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        {label}
        <Chevron />
      </button>
      <ul id={listId} className="menu-list" hidden={!open}>
        {items.map((item) => (
          <li key={item.title}>
            <a href={item.href} {...tint('menu-item', { ...item, background: item.menuBackground ?? item.background })} {...external(item.href)} onClick={() => setOpen(false)}>
              {item.title}
              {isExternal(item.href) && <OffsiteIcon />}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
