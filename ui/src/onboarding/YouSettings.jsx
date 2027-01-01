import { useState } from "react";
import { openSteps } from "./firstStart.js";
import { NAME_MAX, saveProfile, SUBJECTS, useProfile } from "./profile.js";

/** The first-start answers in Settings. Each change is saved at once. */
export function YouSettings() {
  const me = useProfile();
  const [name, setName] = useState(me.name);
  const flip = (key) =>
    saveProfile({ favourites: me.favourites.includes(key) ? me.favourites.filter((k) => k !== key) : [...me.favourites, key] });
  return (
    <div className="st-panel">
      <div className="st-row">
        <div className="st-row-copy">
          <h3><label htmlFor="you-name">First name</label></h3>
          <p>Home says hi with it.</p>
        </div>
        <input
          id="you-name"
          className="st-choice"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="given-name"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== me.name && saveProfile({ name })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      </div>
      <div className="st-row is-stack">
        <div className="st-row-copy">
          <h3>Semester</h3>
          <p>Learn opens on it.</p>
        </div>
        <div className="st-choice-pills" role="group" aria-label="Semester">
          {[null, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button key={n ?? "none"} type="button" className="st-choice" aria-pressed={me.semester === n} onClick={() => saveProfile({ semester: n })}>
              {n ?? "Not set"}
            </button>
          ))}
        </div>
      </div>
      <div className="st-row is-stack">
        <div className="st-row-copy">
          <h3>Favourite subjects</h3>
          <p>They come first on Home and in Studios, and Learn starts with one of their lessons.</p>
        </div>
        <div className="st-choice-pills" role="group" aria-label="Favourite subjects">
          {SUBJECTS.map(([key, label]) => (
            <button key={key} type="button" className="st-choice" aria-pressed={me.favourites.includes(key)} onClick={() => flip(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="st-row">
        <div className="st-row-copy">
          <h3>First-start steps</h3>
          <p>Go through the three steps again, with your answers filled in.</p>
        </div>
        <button type="button" className="st-pill is-outline" onClick={openSteps}>Open the steps</button>
      </div>
    </div>
  );
}
