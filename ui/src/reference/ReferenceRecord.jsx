import { ExternalLink } from "lucide-react";
import { recordView, safeUrl, sourceLine } from "./recordView.js";
import "./reference.css";

const head = (c) => (c.unit ? `${c.label} (${c.unit})` : c.label);

/** One reference record rendered as a crisp white engineering datasheet plate. */
export function ReferenceRecord({ record, domain }) {
  const { rows, tables } = recordView(record);
  const url = safeUrl(record.url || record.source?.url);
  const second = sourceLine(record.source_secondary);
  const general = typeof record.value_conditions === "string" ? record.value_conditions : "";
  return (
    <article className="ref-record" aria-labelledby="ref-title">
      <header className="ref-record-head">
        <div className="ref-domain-row">
          <p className="ref-domain">{domain}</p>
          <span className={`ref-trust-pill ${second ? "is-dual" : "is-single"}`}>
            {second ? "2 sources compared" : "1 source: verify"}
          </span>
        </div>
        <h2 id="ref-title" tabIndex={-1}>{record.title}</h2>
      </header>
      <div className="ref-record-body">
        {rows.length ? (
          <dl className="ref-values">
            {rows.map((r) => (
              <div key={r.key}>
                <dt>{r.label}</dt>
                <dd>
                  <strong>{r.value}</strong>
                  {r.unit ? ` ${r.unit}` : ""}
                  {r.note ? <span className="ref-note">{r.note}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {tables.map((t) => (
          <div key={t.key} className="ref-table" role="region" aria-label={t.title} tabIndex={0}>
            <table>
              <caption>{t.title}</caption>
              <thead>
                <tr>
                  {t.columns.map((c) => (
                    <th key={c.label} scope="col">{head(c)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((r) => (
                  <tr key={r.join("|")}>
                    {r.map((v, i) => (i ? <td key={i}>{v}</td> : <th key={i} scope="row">{v}</th>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {general ? <p className="ref-note">{general}</p> : null}
      </div>
      <footer className="ref-source">
        <p>
          <strong>From</strong> {sourceLine(record.source)}
          {url ? (
            <>
              {" · "}
              <a href={url} target="_blank" rel="noopener noreferrer">
                Open source <ExternalLink size={12} style={{ verticalAlign: "-1px" }} aria-hidden="true" />
              </a>
            </>
          ) : null}
        </p>
        {second ? (
          <p>
            <strong>Compared with</strong> {second}
          </p>
        ) : (
          <p>Only one source so far. Check it before you rely on it.</p>
        )}
        {record.verification ? <p className="ref-note">{record.verification}</p> : null}
      </footer>
    </article>
  );
}
