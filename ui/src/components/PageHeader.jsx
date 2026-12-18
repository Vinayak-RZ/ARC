/** The one page header: eyebrow, h1, lede on the left; actions and an optional aside on the right.
 *  The top bar owns breadcrumbs, so pages do not repeat them. */
export function PageHeader({ title, lede, eyebrow, actions, aside, className = "" }) {
  return (
    <header className={`page-header page-header-row ${className}`.trim()}>
      <div className="page-header-copy">
        {eyebrow ? <p className="page-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {lede ? <p className="home-lede">{lede}</p> : null}
      </div>
      {actions ? <div className="page-header-actions">{actions}</div> : null}
      {aside}
    </header>
  );
}
