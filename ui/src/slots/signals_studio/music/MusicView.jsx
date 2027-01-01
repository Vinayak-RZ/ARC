import { useEffect, useRef, useState } from "react";
import { pictures } from "./draw.js";
import { ALL, changed, fresh, fsAt, fsOf, GAMES, HIGH, judge, LOW, moveWall, say, START, tell, toF, toX } from "./model.js";
import { createSound } from "./sound.js";
import { STEMS, TUNES } from "./tunes.js";
import "./music.css";

const STEPS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 };
const NO_SOUND = "This browser could not start the sound. Try Chrome or Edge.";

/** A tune through a low-pass, a high-pass, a sampler and noise. Drag the walls on the picture. */
export function MusicView() {
  const [set, setSet] = useState(START);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const root = useRef(null), wave = useRef(null), bars = useRef(null), band = useRef(null);
  const sound = useRef(null), draw = useRef(null);
  const now = useRef({});
  now.current = { set, playing };

  const change = (patch) => setSet((s) => changed(s, patch));
  const paint = () => draw.current?.(sound.current, now.current.set, now.current.playing, window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Leaving the view closes the audio.
  useEffect(() => {
    const s = createSound();
    sound.current = s;
    draw.current = pictures(root.current, wave.current, bars.current);
    const watch = new ResizeObserver(paint);
    watch.observe(bars.current);
    watch.observe(wave.current);
    return () => { watch.disconnect(); s.close(); };
  }, []);

  useEffect(() => { sound.current.apply(set, playing); paint(); }, [set, playing]);

  // The pictures move only while the tune plays; with reduced motion, a few times a second.
  useEffect(() => {
    if (!playing) return undefined;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let id = 0, last = 0;
    const frame = (t) => {
      if (!calm.matches || t - last > 500) { last = t; paint(); }
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  async function start(tune) {
    setBusy(true);
    setFailed(false);
    try {
      if (!(await sound.current.play(tune))) return;
      setPlaying(true);
    } catch {
      setPlaying(false);
      setFailed(true);
    }
    setBusy(false);
  }
  function stop() {
    sound.current.stop();
    setBusy(false);
    setPlaying(false);
  }
  const pickTune = (id) => { change({ tune: id }); start(id); };
  const pickGame = (id) => {
    const game = id === set.game ? "" : id;
    change(fresh(game));
    if (game && !playing && !busy) start(set.tune);
  };

  const drag = (k) => ({
    onPointerDown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); },
    onPointerMove: (e) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const r = band.current.getBoundingClientRect(), f = toF((e.clientX - r.left) / r.width);
      setSet((s) => changed(s, moveWall(s, k, f)));
    },
    onKeyDown: (e) => {
      const step = STEPS[e.key];
      if (!step && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault();
      setSet((s) => changed(s, moveWall(s, k, step ? toF(toX(s[k]) + step / 90) : e.key === "Home" ? LOW : HIGH)));
    },
  });

  const game = GAMES[set.game];
  const { asked, won } = judge(set);
  const samples = set.fs >= ALL ? "44,100 (all)" : set.fs.toLocaleString("en");
  const noise = `${Math.round(set.noise * 100)}%`;
  const volume = `${Math.round(set.vol * 100)}%`;
  const words = failed ? NO_SOUND : busy ? "Getting the tune ready…" : tell(set, playing);

  return (
    <div className="mu" data-subject="signals" data-testid="signals-music" ref={root}>
      <div className="mu-in">
        <div className="mu-top">
          <button type="button" className="mu-play" aria-busy={busy} onClick={() => (playing || busy ? stop() : start(set.tune))}>
            {busy ? "Preparing…" : playing ? "❚❚ Stop" : "▶ Play"}
          </button>
          <div className="mu-tunes" role="group" aria-label="Tune">
            {Object.entries(TUNES).map(([id, t]) => <button key={id} type="button" aria-pressed={set.tune === id} onClick={() => pickTune(id)}>{t.name}</button>)}
          </div>
        </div>
        <div className="mu-games" role="group" aria-label="Games">
          <b>Try a game:</b>
          {Object.entries(GAMES).map(([id, g]) => <button key={id} type="button" aria-pressed={set.game === id} onClick={() => pickGame(id)}>{set.won[id] ? "★ " : ""}{g.name}</button>)}
        </div>
        {game ? (
          <section className="mu-game" aria-label={game.name}>
            <p role="status">{won ? "★ Done. Press “Hear the original” to compare." : game.goal}</p>
            <div className="mu-meters">
              {asked.map(([name, v]) => (
                <div key={name}>{name}<b>{Math.round(v * 100)}%</b><u><i style={{ width: `${v * 100}%` }} /></u></div>
              ))}
            </div>
          </section>
        ) : null}
        <p className="mu-say" role="status">{words}</p>

        <figure>
          <figcaption>What you hear <i>White: the song before you changed it</i></figcaption>
          <canvas ref={wave} className="mu-wave" role="img" aria-label="The sound over time" />
        </figure>
        <figure>
          <figcaption>Low notes to high notes <i>Drag a wall to cut sound away</i></figcaption>
          <div className="mu-band" ref={band}>
            <canvas ref={bars} className="mu-bars" role="img" aria-label="How much of each frequency is in the sound" />
            {[["hp", "below", "›"], ["lp", "above", "‹"]].map(([k, side, arrow]) => (
              <div key={k} className="mu-wall" role="slider" tabIndex={0} aria-label={`Cut everything ${side}`} aria-valuemin={LOW} aria-valuemax={HIGH} aria-valuenow={Math.round(set[k])} aria-valuetext={`${say(set[k])}, cuts ${side}`} style={{ left: `${toX(set[k]) * 100}%` }} {...drag(k)}>
                <b aria-hidden="true">{arrow}</b>
              </div>
            ))}
          </div>
        </figure>

        <div className="mu-row" role="group" aria-label="Instruments">
          {STEMS.map((name, i) => (
            <button key={name} type="button" className="mu-stem" aria-pressed={set.on[i]} onClick={() => change({ on: set.on.map((v, j) => (j === i ? !v : v)) })}>
              <span aria-hidden="true"><i /></span>
              <b>{name}<small>{set.on[i] ? "On" : "Off"}</small></b>
            </button>
          ))}
        </div>
        <div className="mu-knobs">
          <label><span>Samples a second <output aria-live="off">{samples}</output></span><input type="range" aria-label="Samples a second" aria-valuetext={samples} min="0" max="100" value={fsAt(set.fs)} onChange={(e) => change({ fs: fsOf(Number(e.target.value)) })} /></label>
          <label><span>Noise <output aria-live="off">{noise}</output></span><input type="range" aria-label="Noise" aria-valuetext={noise} min="0" max="100" value={Math.round(set.noise * 100)} onChange={(e) => change({ noise: e.target.value / 100 })} /></label>
          <label><span>Volume <output aria-live="off">{volume}</output></span><input type="range" aria-label="Volume" aria-valuetext={volume} min="0" max="100" value={Math.round(set.vol * 100)} onChange={(e) => change({ vol: e.target.value / 100 })} /></label>
          <div className="mu-top">
            <button type="button" aria-pressed={set.before} onClick={() => change({ before: !set.before })}>Hear the original</button>
            <button type="button" onClick={() => change(fresh(set.game))}>Reset</button>
          </div>
        </div>
        <details>
          <summary>What is going on?</summary>
          <p>A song is many frequencies at once: the bass is low, the cymbals are high. The right wall is a low-pass filter and the left wall is a high-pass filter. Each cuts gradually, 24 dB for every doubling of frequency.</p>
          <p>Sampling keeps only some moments of the sound and holds each one. Notes higher than half the sampling rate come back as wrong, lower notes, and a filter afterwards cannot take those out. That is the crunchy sound.</p>
        </details>
      </div>
    </div>
  );
}
