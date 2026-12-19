/** The top bar already names the page, so the h1 stays for screen readers and the tab title only.
 *  What shows is one slim line: a short description on the left, actions on the right.
 *  Renders nothing visible when a page has neither. */
export function PageHeader({ title, lede, eyebrow, actions, className = "" }) {
  return (
    <header className={`page-header page-bar ${className}`.trim()}>
      <h1 className="visually-hidden">{eyebrow ? `${eyebrow}: ${title}` : title}</h1>
      {lede || actions ? (
        <div className="page-bar-row">
          {lede ? <p className="page-bar-lede">{lede}</p> : <span />}
          {actions ? <div className="page-header-actions">{actions}</div> : null}
        </div>
      ) : null}
    </header>
  );
}
