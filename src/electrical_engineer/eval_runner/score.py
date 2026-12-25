"""Gold eval: compare evidentiary band to expect.json. No LLM-as-judge."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from electrical_engineer.runner.execute import execute
from electrical_engineer.runner.runs import project_root
from electrical_engineer.unchecked import UNCHECKED


def gold_root(cwd: Path | None = None) -> Path:
    return project_root(cwd) / "eval" / "gold"


def iter_items(pack: str | None = None, cwd: Path | None = None) -> list[Path]:
    root = gold_root(cwd)
    names = [pack] if pack else sorted(p.name for p in root.iterdir() if p.is_dir())
    items: list[Path] = []
    for name in names:
        folder = root / name
        if not folder.is_dir():
            continue
        for item in sorted(folder.iterdir()):
            if item.is_dir() and (item / "expect.json").is_file():
                items.append(item)
    return items


def score(summary: dict[str, Any], expect: dict[str, Any]) -> dict[str, Any]:
    ok = summary.get("recipe_id") == expect.get("recipe_id")
    if expect.get("token") == UNCHECKED or expect.get("unchecked") is True:
        ok = ok and summary.get("token") == UNCHECKED
    if expect.get("unchecked") is False:
        ok = ok and not summary.get("unchecked")
        if "value" in expect:
            tol = float(expect.get("tol", 1e-6))
            ok = ok and abs(float(summary.get("value")) - float(expect["value"])) <= tol
    if expect.get("citations"):
        got = summary.get("citations") or []
        for want in expect["citations"]:
            ok = ok and any(
                str(g.get("book_id")) == str(want.get("book_id"))
                and str(g.get("chapter_id")) == str(want.get("chapter_id"))
                for g in got
            )
    wv = expect.get("web_verification") or {}
    got_wv = summary.get("web_verification") or {}
    if wv:
        if "needs_review" in wv:
            ok = ok and bool(got_wv.get("needs_review")) == bool(wv["needs_review"])
        if "offline_unverified" in wv:
            ok = ok and bool(got_wv.get("offline_unverified")) == bool(wv["offline_unverified"])
        if wv.get("caught_stale"):
            ok = ok and bool(got_wv.get("needs_review"))
    if expect.get("answer_markdown_contains"):
        md = str(summary.get("answer_markdown") or "")
        for needle in expect["answer_markdown_contains"]:
            ok = ok and needle in md
    if expect.get("stale_context_flagged"):
        wv = summary.get("web_verification") or {}
        ok = ok and bool(wv.get("needs_review"))
    want = expect.get("recomputed") or {}
    got = summary.get("recomputed") or {}
    tol = float(expect.get("tol", 1e-3))
    for key, target in want.items():
        if key not in got:
            ok = False
            continue
        ok = ok and abs(float(got[key]) - float(target)) <= tol
    return {"ok": bool(ok), "summary": summary, "expect": expect}


def score_retrieval(result: dict[str, Any], expect: dict[str, Any]) -> dict[str, Any]:
    """Recall@k on book/chapter (and optional node_id) plus token-overlap faithfulness."""
    k = int(expect.get("k") or 3)
    passages = (result.get("passages") or [])[:k]
    ok = True
    for want in expect.get("citations") or []:
        ok = ok and any(
            str(p.get("book_id")) == str(want.get("book_id"))
            and str(p.get("chapter_id")) == str(want.get("chapter_id"))
            for p in passages
        )
    for nid in expect.get("node_ids") or []:
        ok = ok and any(str(p.get("node_id")) == str(nid) for p in passages)
    faith = expect.get("faithfulness_contains") or []
    blob = " ".join(str(p.get("text") or "") for p in passages).lower()
    for needle in faith:
        ok = ok and needle.lower() in blob
    if expect.get("expect_empty"):
        ok = bool(result.get("empty"))
    return {"ok": bool(ok), "summary": result, "expect": expect}


def run_item(item: Path, *, run_root: Path | None = None) -> dict[str, Any]:
    expect = json.loads((item / "expect.json").read_text(encoding="utf-8"))
    if expect.get("engine") and not expect.get("recipe_id"):
        engine = str(expect.get("engine") or "")
        if engine in {"circuit_unit", "circuit_verify"}:
            from electrical_engineer.eval_runner.circuit_score import run_circuit_item

            return run_circuit_item(item, expect, run_root=run_root)
        from electrical_engineer.eval_runner.psa_score import run_psa_item

        return run_psa_item(item, expect)
    problem: dict[str, Any] = {}
    for name in ("problem.json", "payload.json"):
        path = item / "fixtures" / name
        if path.is_file():
            problem.update(json.loads(path.read_text(encoding="utf-8")))
    if expect.get("mode") == "retrieval" or problem.get("mode") == "retrieval":
        from electrical_engineer.rag.retrieve import retrieve

        filters = problem.get("filters") or {}
        query = str(problem.get("query") or "")
        hops = int(problem.get("hops") or 1)
        result = retrieve(filters, query=query, hops=hops)
        scored = score_retrieval(result, expect)
        scored["item"] = str(item)
        scored["run_id"] = None
        return scored
    result = execute(expect["recipe_id"], run_root=run_root, problem=problem or None)
    evid_path = Path(result["run_dir"]) / "evidentiary.json"
    summary = json.loads(evid_path.read_text(encoding="utf-8")) if evid_path.is_file() else result["summary"]
    recomp = Path(result["run_dir"]) / "evidence" / "recomputed.json"
    if recomp.is_file():
        summary = {**summary, "recomputed": json.loads(recomp.read_text(encoding="utf-8"))}
    scored = score(summary, expect)
    scored["item"] = str(item)
    scored["run_id"] = result["run_id"]
    return scored


def run_pack(pack: str | None = None, *, cwd: Path | None = None, run_root: Path | None = None) -> int:
    items = iter_items(pack, cwd)
    failed = 0
    for item in items:
        row = run_item(item, run_root=run_root)
        mark = "PASS" if row["ok"] else "FAIL"
        rid = row["expect"].get("recipe_id") or row["expect"].get("engine")
        print(f"{mark} {item.name} recipe={rid}")
        if not row["ok"]:
            failed += 1
    print(f"{len(items) - failed}/{len(items)} passed")
    return 0 if failed == 0 and items else 1
