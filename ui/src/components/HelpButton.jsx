// Usage: <HelpButton topic={{ title, intro, params | bullets }} label="..." /> opens a centered help dialog.
// Topic shape: see slots/digital_studio/help.js. Text may use t_{cq} for subscripts.
import { useState } from "react";
import { CircleHelp } from "lucide-react";
import { HelpDialog } from "./HelpDialog.jsx";
import { Rich, Sym } from "./rich.jsx";

function Param({ p }) {
  return (
    <section className="hd-param" data-testid="help-param">
      <div className="hd-param-head">
        {p.sym ? (
          <span className="hd-param-sym">
            <Sym k={p.sym} />
          </span>
        ) : null}
        <span>
          <Rich text={p.name} />
        </span>
        {p.unit ? <span className="hd-param-unit">{p.unit}</span> : null}
      </div>
      <p>
        <Rich text={p.means} />
      </p>
      <p className="hd-effect">
        <b>Raise it</b>
        <span>
          <Rich text={p.up} />
        </span>
      </p>
      <p className="hd-effect">
        <b>Lower it</b>
        <span>
          <Rich text={p.down} />
        </span>
      </p>
    </section>
  );
}

/** The dialog body for one topic in help.js. `extra` is appended (for example live assumptions). */
export function HelpContent({ topic, extra }) {
  return (
    <>
      {topic.intro ? (
        <p className="hd-intro">
          <Rich text={topic.intro} />
        </p>
      ) : null}
      {(topic.params || []).map((p) => (
        <Param key={p.name} p={p} />
      ))}
      {topic.bullets?.length ? (
        <ul>
          {topic.bullets.map((t) => (
            <li key={t}>
              <Rich text={t} />
            </li>
          ))}
        </ul>
      ) : null}
      {extra?.length ? (
        <div>
          <h3>{topic.assumptionsHead || "Notes"}</h3>
          <ul>
            {extra.map((t) => (
              <li key={t}>
                <Rich text={t} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

/** A "?" ghost button that opens the help dialog for `topic`. */
export function HelpButton({ topic, label = "What do these mean?", extra, testId }) {
  const [open, setOpen] = useState(false);
  if (!topic) return null;
  const key = topic.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <>
      <button type="button" className="hd-help-btn" aria-label={label} title={label} aria-haspopup="dialog" data-testid={testId || `help-${key}`} onClick={() => setOpen(true)}>
        <CircleHelp size={16} strokeWidth={1.75} aria-hidden />
      </button>
      {open ? (
        <HelpDialog title={topic.title} onClose={() => setOpen(false)}>
          <HelpContent topic={topic} extra={extra} />
        </HelpDialog>
      ) : null}
    </>
  );
}
