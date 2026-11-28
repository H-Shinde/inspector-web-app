import React, { useEffect, useRef, useState } from "react";

/**
 * Shared frame for screens 2 and 3: app bar + scrolling body + pinned footer.
 * Props: tag (pill text in the bar), logoSrc, footer (node), children.
 */
const CSS = `
.bv {
  --brand: #005581; --brand-press: #00456a; --brand-tint: #e8f1f6;
  --ink: #0f172a; --muted: #5b6b7b; --line: #e5e9ee; --field: #f5f7fa;
  --danger: #b42318; --ok: #1aa971;
  all: initial;
  display: flex; flex-direction: column; height: 100dvh; min-height: 0; width: 100%; overflow: hidden;
  background: #fff; color: var(--ink); color-scheme: light; text-align: left;
  font-family: var(--font-family-ui);
  -webkit-font-smoothing: antialiased; box-sizing: border-box;
}
.bv *, .bv *::before, .bv *::after { box-sizing: border-box; }
.bv h1, .bv h2, .bv p { margin: 0; }

.bv__bar { flex: none; position: sticky; top: 0; z-index: 2; background: #fff;
  border-bottom: 1px solid var(--line); padding-top: env(safe-area-inset-top, 0px); }
.bv__bar-in { max-width: 480px; margin: 0 auto; height: 56px; padding: 0 20px;
  display: flex; align-items: center; gap: 10px; }
.bv__logo { height: 28px; width: auto; flex: none; }
.bv__brand { flex: 1; min-width: 0; font-family: var(--font-family-ui);
  font-weight: 600; font-size: 18px; letter-spacing: -0.01em; color: var(--ink);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bv__tag { flex: none; background: var(--brand-tint); color: var(--brand);
  font-size: 12px; font-weight: 600; line-height: 1; padding: 7px 10px; border-radius: 6px; }

.bv__main { flex: 1; min-height: 0; overflow-y: scroll; scrollbar-gutter: stable; scrollbar-width: auto; scrollbar-color: #66869a #e8eef3; width: 100%; max-width: 480px; margin: 0 auto; padding: 24px 20px 16px; }
.bv__foot { flex: none; position: sticky; bottom: 0; background: #fff; }
.bv__foot-in { max-width: 480px; margin: 0 auto;
  padding: 12px 20px calc(env(safe-area-inset-bottom, 0px) + 16px); }

.bv__main::-webkit-scrollbar { width: 12px; }
.bv__main::-webkit-scrollbar-track { background: #e8eef3; }
.bv__main::-webkit-scrollbar-thumb { background: #66869a; border: 3px solid #e8eef3; border-radius: 8px; }
.bv__more { flex: none; align-self: center; display: flex; align-items: center; gap: 6px; padding: 7px 16px; border: 1px solid #b8d0df; border-radius: 20px; background: #e8f1f6; color: #005581; font: 600 13px var(--font-family-ui); cursor: pointer; }
.bv__more:focus-visible { outline: 2px solid #005581; outline-offset: 2px; }
.bv__title { font-size: 24px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em; color: var(--ink); }
.bv__sub { margin-top: 8px; font-size: 14px; line-height: 1.55; color: var(--muted); }

.bv__card { border: 1px solid var(--line); border-radius: 14px; background: #fff; }
.bv__label { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }

.bv__cta { appearance: none; width: 100%; height: 52px; padding: 0; border: 0; border-radius: 12px;
  background: var(--brand); color: #fff; font-family: inherit; font-size: 16px; font-weight: 600;
  cursor: pointer; transition: background-color 120ms ease, transform 120ms ease;
  -webkit-tap-highlight-color: transparent; }
.bv__cta:hover, .bv__cta:active { background: var(--brand-press); }
.bv__cta:active { transform: scale(0.99); }
.bv__cta:disabled { opacity: .6; cursor: default; transform: none; }
.bv__cta:focus-visible { outline: 3px solid rgba(0,85,129,.35); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .bv__cta { transition: none; } }
`;

export default function AppShell({ tag, logoSrc = "/logo.png", footer, children }) {
  const [failed, setFailed] = useState(false);
  const mainRef = useRef(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const main = mainRef.current;
    const update = () => setMore(main.scrollHeight - main.clientHeight - main.scrollTop > 12);
    const observer = new ResizeObserver(update);
    observer.observe(main);
    Array.from(main.children).forEach(child => observer.observe(child));
    main.addEventListener('scroll', update, { passive: true });
    update();
    return () => { observer.disconnect(); main.removeEventListener('scroll', update); };
  }, [children]);
  return (
    <>
      <style>{CSS}</style>
      <div className="bv">
        <header className="bv__bar">
          <div className="bv__bar-in">
            {!failed && (
              <img className="bv__logo" src={logoSrc} alt="" aria-hidden="true"
                   onError={() => setFailed(true)} />
            )}
            <h2 className="bv__brand">Bison Valuation</h2>
            <span className="bv__tag">{tag}</span>
          </div>
        </header>
        <main ref={mainRef} className="bv__main" tabIndex={0} aria-label="Registration content">{children}</main>
        {more && <button type="button" className="bv__more" onClick={() => mainRef.current?.scrollBy({ top: mainRef.current.clientHeight * .7, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>More below <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 4v16m-6-6 6 6 6-6" /></svg></button>}
        {footer && <footer className="bv__foot"><div className="bv__foot-in">{footer}</div></footer>}
      </div>
    </>
  );
}