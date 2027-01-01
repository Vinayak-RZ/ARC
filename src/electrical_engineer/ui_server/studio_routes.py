"""HTTP routes for Control Studio sessions."""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path
from threading import Event, Lock

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response, StreamingResponse

from electrical_engineer.control_studio import analyze as analyze_mod
from electrical_engineer.control_studio import session as session_mod
from electrical_engineer.control_studio import simulate as simulate_mod
from electrical_engineer.control_studio.library import PALETTE, PALETTE_GROUPS
from electrical_engineer.control_studio.schema import StudioError, parse_diagram
from electrical_engineer.control_studio.validate import validate
from electrical_engineer.engines.spice_process import Turns
from electrical_engineer.runner.runs import UnsafePathError, safe_join
from electrical_engineer.ui_server.studio_events import sse_stream

# Control analysis draws with pyplot, which keeps global state, so only one may draw at a time.
_DRAWING = Lock()
SIMULATED = "simulated_diagram.json"  # the diagram the shown numbers belong to


def _one_at_a_time(work: Callable[[], dict]) -> dict:
    with _DRAWING:
        return work()


def register_studio_routes(app: FastAPI, *, root: Path) -> None:
    @app.get("/api/control-studio/palette")
    def studio_palette() -> dict:
        return {"palette": PALETTE, "groups": PALETTE_GROUPS}

    @app.get("/api/control-studio/sessions")
    def studio_list() -> dict:
        return {"sessions": session_mod.list_sessions(root)}

    @app.post("/api/control-studio/sessions")
    async def studio_create(request: Request) -> dict:
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"error": "body must be object"}, status_code=400)
        golden = body.get("golden")
        title = str(body.get("title") or "Control Studio")
        seed = str(golden) if golden else ("pid_dc_motor" if body.get("seed_golden") else None)
        payload = session_mod.create_session(title, root, golden=seed)
        return payload

    @app.get("/api/control-studio/sessions/{session_id}")
    def studio_get(session_id: str) -> dict:
        try:
            return session_mod.load_session(session_id, root=root)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)

    @app.put("/api/control-studio/sessions/{session_id}/diagram")
    async def studio_put_diagram(session_id: str, request: Request) -> dict:
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"error": "body must be object"}, status_code=400)
        author = str(body.get("author") or "human")
        op = str(body.get("op") or "edit")
        target = body.get("target")
        detail = body.get("detail") if isinstance(body.get("detail"), dict) else None
        try:
            return session_mod.apply_diagram(
                session_id,
                body.get("diagram") or body,
                author=author,
                op=op,
                target=str(target) if target is not None else None,
                detail=detail,
                root=root,
            )
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/control-studio/sessions/{session_id}/undo")
    async def studio_undo(session_id: str, request: Request) -> dict:
        body = await request.json()
        author = "human"
        if isinstance(body, dict):
            author = str(body.get("author") or "human")
        try:
            return session_mod.undo(session_id, author=author, root=root)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/control-studio/sessions/{session_id}/redo")
    async def studio_redo(session_id: str, request: Request) -> dict:
        try:
            return session_mod.redo(session_id, root=root)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/control-studio/sessions/{session_id}/validate")
    def studio_validate(session_id: str) -> dict:
        try:
            payload = session_mod.load_session(session_id, root)
            return validate(payload["diagram"])
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)

    def _write_studio_run_summary(run_dir: Path, diagram: dict, updated_at_ms: int | None, unchecked: bool) -> None:
        import time

        title = str(diagram.get("title") or "Control Studio").strip()
        run_dir.mkdir(parents=True, exist_ok=True)
        run_dir.joinpath("summary.json").write_text(
            json.dumps(
                {
                    "title": title,
                    "recipe_id": "control-studio",
                    "unchecked": unchecked,
                    "updated_at_ms": updated_at_ms or int(time.time() * 1000),
                },
                indent=2,
            ),
            encoding="utf-8",
        )

    @app.post("/api/control-studio/sessions/{session_id}/simulate")
    async def studio_sim(session_id: str, request: Request) -> dict:
        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        body = body if isinstance(body, dict) else {}
        t_final = body.get("t_final", "auto")
        # Live tuning sends the diagram as it stands on the page. It is simulated, not saved.
        unsaved = body.get("diagram")
        try:
            unsaved = parse_diagram(unsaved) if unsaved is not None else None
        except StudioError as exc:
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)

        def work() -> dict:
            payload = session_mod.load_session(session_id, root)
            if unsaved is not None:
                payload = {**payload, "diagram": unsaved}
            run_dir = safe_join(root / "runs", session_id)
            # One analysis serves both the simulated time span and the reported margins.
            # The plots are drawn when the page asks for one, from this copy, so they always match these numbers.
            an = analyze_mod.analyze(payload["diagram"], run_dir=run_dir, plots=False)
            sim = simulate_mod.simulate(
                payload["diagram"],
                run_dir=run_dir,
                t_final=t_final,
                margins=an if an.get("ok") and t_final == "auto" else None,
                plots=False,
            )
            for old in run_dir.glob("studio_*.png"):
                old.unlink(missing_ok=True)
            (run_dir / SIMULATED).write_text(json.dumps(payload["diagram"]), encoding="utf-8")
            unchecked = not (sim.get("ok") and sim.get("unchecked") is False)
            _write_studio_run_summary(run_dir, payload.get("diagram") or {}, payload.get("updated_at_ms"), unchecked)
            if not sim.get("ok"):
                return sim
            out = {**sim, "analyze": an}
            if an.get("ok"):
                for key in (
                    "gain_margin_db",
                    "phase_margin_deg",
                    "phase_crossover_rad_s",
                    "gain_crossover_rad_s",
                    "display",
                ):
                    if key in an:
                        out[key] = an[key]
            return out

        try:
            return await run_in_threadpool(_one_at_a_time, work)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)

    @app.post("/api/control-studio/sessions/{session_id}/analyze")
    def studio_analyze(session_id: str) -> dict:
        try:
            payload = session_mod.load_session(session_id, root)
            run_dir = safe_join(root / "runs", session_id)
            return _one_at_a_time(lambda: analyze_mod.analyze(payload["diagram"], run_dir=run_dir))
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)

    @app.get("/api/control-studio/sessions/{session_id}/events")
    async def studio_events(session_id: str) -> StreamingResponse:
        return StreamingResponse(
            sse_stream(session_id),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache, no-transform",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    @app.post("/api/control-studio/sessions/{session_id}/notes")
    async def studio_note(session_id: str, request: Request) -> dict:
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"error": "body must be object"}, status_code=400)
        try:
            return session_mod.add_note(
                session_id,
                str(body.get("block_id") or ""),
                str(body.get("text") or ""),
                author=str(body.get("author") or "human"),
                root=root,
            )
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.get("/api/control-studio/sessions/{session_id}/plot/{name}")
    def studio_plot(session_id: str, name: str, theme: str = "light") -> Response:
        try:
            safe_join(root / "runs", session_id, f"studio_{name}.png")
        except UnsafePathError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        if name not in (*analyze_mod.PLOTS, "step", "impulse"):
            return JSONResponse({"error": "missing"}, status_code=404)
        shade = "dark" if (theme or "light").strip().lower() == "dark" else "light"
        try:
            session_mod.session_path(session_id, root)  # refuses a name that is not a session
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)
        run_dir = safe_join(root / "runs", session_id)
        path = run_dir / f"studio_{name}{'_dark' if shade == 'dark' else ''}.png"

        def picture() -> bytes | None:
            with _DRAWING:
                simulated = run_dir / SIMULATED
                if not path.is_file() and simulated.is_file():
                    diagram = json.loads(simulated.read_text(encoding="utf-8"))
                    if name in analyze_mod.PLOTS:
                        analyze_mod.draw_plot(diagram, name, shade, run_dir)
                    else:
                        simulate_mod.simulate(diagram, run_dir=run_dir, t_final="auto")
                return path.read_bytes() if path.is_file() else None

        png = picture()
        if png is None:
            return JSONResponse({"error": "missing"}, status_code=404)
        return Response(png, media_type="image/png", headers={"Cache-Control": "no-store"})

    def _graph_series_rlc(graph: dict) -> dict | None:
        from electrical_engineer.circuit.graph import series_rlc_params_from_graph

        params = series_rlc_params_from_graph(graph)
        return {"kind": "series_rlc", **params} if params else None

    def _circuit_measurements(sim: dict, label: str) -> dict:
        """What the simulated curve shows. A curve still moving at the end has no final value to report."""
        from electrical_engineer.engines.spice_runner import _settled_value

        curve = (sim.get("trace") or {}).get("vc_trace_ms") or []
        peak, t_peak_s, settling_s = (sim.get(k) for k in ("simulated", "t_peak_s", "settling_2pct_entry_s"))
        final = _settled_value(curve)
        return {
            "probe_label": label,
            "vc_peak_v": peak,
            "t_peak_ms": t_peak_s * 1000.0 if t_peak_s is not None else None,
            "final_v": final,
            "settling_2pct_ms": settling_s * 1000.0 if settling_s is not None else None,
            "overshoot_pct": max(0.0, (peak - final) / final * 100.0)
            if final and peak is not None and abs(final) > 1e-3 * abs(peak)
            else None,
        }

    def _circuit_headline(m: dict) -> str:
        label, final, settling = m["probe_label"], m["final_v"], m["settling_2pct_ms"]
        if m["vc_peak_v"] is not None and (m["overshoot_pct"] or 0.0) >= 0.5:
            name = "Vc,peak" if label == "V(c)" else f"{label}, peak"
            return f"{name} = {m['vc_peak_v']:.3f} V at {m['t_peak_ms'] or 0:.2f} ms"
        if final is None:
            return f"{label} has not settled in this time"
        settled = f" · Settling (2%) {settling:.2f} ms" if settling else ""
        return f"No overshoot · Final value {final:.2f} V{settled}"

    def _for_drawing(sim: dict) -> list | None:
        """The curve thinned for drawing, in the run itself too. Measure first: this drops samples."""
        from electrical_engineer.engines.spice_runner import _downsample_series

        trace = sim.get("trace") or {}
        if trace.get("vc_trace_ms"):
            trace["vc_trace_ms"] = _downsample_series(trace["vc_trace_ms"], max_points=4000)
        return trace.get("vc_trace_ms")

    turns = Turns()

    @app.post("/api/circuit-sandbox/simulate")
    async def circuit_sandbox_simulate(request: Request) -> dict:
        """``key`` names the circuit on the page. A newer request with the same key stops the older one."""
        body = await request.json()
        key = body.get("key") if isinstance(body, dict) else None

        def work() -> dict:
            with turns.turn(str(key)[:100] if key else None) as overtaken:
                if overtaken.is_set():
                    return JSONResponse({"ok": False, "overtaken": True, "error": "A newer change took over."})
                return _circuit_sandbox_run(body, overtaken)

        return await run_in_threadpool(work)

    def _circuit_sandbox_run(body: dict, overtaken: Event) -> dict:
        import tempfile

        from electrical_engineer.circuit.graph import (
            GraphError,
            format_series_rlc_param_strip,
            graph_port_errors,
            parse_graph,
        )
        from electrical_engineer.circuit.netlist import CompileError
        from electrical_engineer.circuit.simulate_graph import simulate_graph, studio_probe
        from electrical_engineer.engines.rlc_transient import solve_from_problem

        graph = body.get("graph") if isinstance(body, dict) else {}
        if not graph:
            return JSONResponse({"ok": False, "error": "Missing circuit graph"}, status_code=400)
        try:
            parsed = parse_graph(graph if isinstance(graph, dict) else {})
        except GraphError as exc:
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)
        once = {"one_run": True, "overtaken": overtaken}
        port_errs = graph_port_errors(parsed)
        if port_errs:
            return JSONResponse({"ok": False, "error": "; ".join(port_errs[:3])}, status_code=400)
        try:
            problem = _graph_series_rlc(parsed)
            probe, probe_label = studio_probe(parsed)
        except (CompileError, KeyError) as exc:
            return JSONResponse({"ok": False, "error": f"Cannot read this circuit: {exc}"}, status_code=400)
        if problem is None:
            # Circuit Studio dock always expects named traces — not a DC stub.
            from electrical_engineer.circuit.sandbox_traces import extract_sandbox_traces

            analysis = str((body.get("analysis") if isinstance(body, dict) else None) or "tran").lower()
            if body.get("probe"):
                probe = probe_label = str(body["probe"])
            try:
                t_stop = float((body.get("t_stop") if isinstance(body, dict) else None) or 0.02)
            except (TypeError, ValueError):
                return JSONResponse({"ok": False, "error": "t_stop must be a number"}, status_code=400)
            gen_problem = {
                "analysis": analysis,
                "probe": probe,
                "t_stop": t_stop,
                "t_s": t_stop,
                "f_hz": body.get("f_hz"),
            }
            if analysis == "tran":
                gen_problem["derive_metric"] = "Vc_peak" if probe_label == "V(c)" else "peak"
            with tempfile.TemporaryDirectory() as tmp:
                sim = simulate_graph(parsed, {**gen_problem, **once}, run_dir=Path(tmp))
            if not sim.get("ok") and sim.get("skipped"):
                return JSONResponse(
                    {"ok": False, "error": sim.get("reason") or "ngspice not available", "skipped": True},
                    status_code=503,
                )
            if not sim.get("ok"):
                return JSONResponse(
                    {
                        "ok": False,
                        "error": sim.get("error") or sim.get("reason") or "simulate failed",
                        "unchecked": True,
                        "cir": sim.get("cir"),
                    },
                    status_code=200,
                )
            named = extract_sandbox_traces(parsed, sim.get("vectors") or {}, cap_probe=probe)
            measured = _circuit_measurements(sim, probe_label)
            _for_drawing(sim)
            backend = sim.get("tool") or (sim.get("simulator") or {}).get("backend")
            return {
                "ok": True,
                "engine": backend,
                "problem": gen_problem,
                "result": {
                    "value": sim.get("simulated"),
                    "Vc_peak_V": measured["vc_peak_v"] if analysis == "tran" else None,
                    "simulated_Vc_peak_V": measured["vc_peak_v"] if analysis == "tran" else None,
                    "t_Vc_peak_s": sim.get("t_peak_s"),
                    "vc_trace_ms": (sim.get("trace") or {}).get("vc_trace_ms"),
                },
                "sim": sim,
                "cir": sim.get("cir") or "",
                "traces": named,
                "measurements": measured if analysis == "tran" else {},
                "headline": _circuit_headline(measured)
                if analysis == "tran"
                else f"{probe_label} = {sim.get('simulated'):.6g} {sim.get('unit') or 'V'}",
                "t_end_ms": t_stop * 1000.0,
            }
        problem |= {
            "analysis": "tran",
            "t_s": body.get("t_s") if isinstance(body, dict) else None,
            "derive_metric": "Vc_peak",
            "probe": probe,
            "tol": 0.02,
        }
        meta: dict = {}
        try:
            meta = solve_from_problem({**problem, "v_step": problem["v_step"]})
        except (TypeError, ValueError):
            meta = {}
        if not problem.get("t_s"):
            problem["t_s"] = float(meta.get("t_Vc_peak_s") or 0.003628)
        settling_est = float(meta.get("settling_time_2pct_s") or meta.get("settling_2pct_entry_s") or 0.008)
        # Match the Circuit Studio 0–20 ms chart window with real ngspice samples.
        problem["t_stop"] = min(0.1, max(settling_est * 2.5, float(problem["t_s"]) * 5.0, 0.02))
        with tempfile.TemporaryDirectory() as tmp:
            sim = simulate_graph(parsed, {**problem, **once}, run_dir=Path(tmp))
        if not sim.get("ok") and sim.get("skipped"):
            return JSONResponse(
                {"ok": False, "error": sim.get("reason") or "ngspice not available", "skipped": True},
                status_code=503,
            )
        if not sim.get("ok"):
            return JSONResponse({"ok": False, "error": sim.get("error") or "simulate failed"}, status_code=400)
        try:
            trace = solve_from_problem({**problem, "v_step": problem["v_step"]})
        except ValueError:
            trace = {"Vc_peak_V": sim.get("simulated"), "t_Vc_peak_s": problem.get("t_s")}
        sim_trace = sim.get("trace") or {}
        if sim_trace.get("t_Vc_peak_s") is not None:
            trace = {**trace, "t_Vc_peak_s": sim_trace["t_Vc_peak_s"]}
        if sim_trace.get("settling_2pct_entry_s") is not None:
            trace = {**trace, "settling_2pct_entry_s": sim_trace["settling_2pct_entry_s"]}
        if sim_trace.get("vc_trace_ms"):
            trace = {**trace, "vc_trace_ms": sim_trace["vc_trace_ms"]}
        measured = _circuit_measurements(sim, probe_label)
        if _for_drawing(sim):
            trace = {**trace, "vc_trace_ms": _for_drawing(sim)}
        peak = float(measured["vc_peak_v"])
        trace = {**trace, "Vc_peak_V": peak}
        backend = sim.get("tool") or (sim.get("simulator") or {}).get("backend")
        param_strip = format_series_rlc_param_strip(parsed)
        step_v = float(problem.get("v_step") or 10.0)
        # From the simulated peak: the dock credits this number to the simulator.
        overshoot_pct = measured["overshoot_pct"]
        if overshoot_pct is None:
            overshoot_pct = max(0.0, (peak - step_v) / step_v * 100.0) if step_v else 0.0
        trace["overshoot_pct"] = overshoot_pct
        headline = _circuit_headline({**measured, "overshoot_pct": overshoot_pct})
        from electrical_engineer.circuit.sandbox_traces import extract_sandbox_traces

        named = extract_sandbox_traces(
            parsed,
            sim.get("vectors") or {},
            cap_probe=str(problem.get("probe") or ""),
        )
        measurements = {
            **measured,
            "settling_2pct_ms": measured["settling_2pct_ms"] or 0,
            "overshoot_pct": overshoot_pct,
            "zeta": trace.get("zeta"),
            "omega_n_rad_s": trace.get("omega_n_rad_s"),
        }
        return {
            "ok": True,
            "engine": backend,
            "problem": problem,
            "result": {
                **trace,
                "Vc_peak_V": peak,
                "simulated_Vc_peak_V": peak,
                "vc_trace_ms": trace.get("vc_trace_ms") or sim_trace.get("vc_trace_ms"),
            },
            "sim": sim,
            "param_strip": param_strip,
            "headline": headline,
            "cir": sim.get("cir") or "",
            "traces": named,
            "measurements": measurements,
            "t_end_ms": float(problem["t_stop"]) * 1000.0,
        }
