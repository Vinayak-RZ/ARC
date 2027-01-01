import importlib

from electrical_engineer.rag.graph_store import (
    add_edge,
    edge_keys,
    load_graph,
    save_graph,
    upsert_node,
)
from electrical_engineer.rag.inventory import add_doc, load_inventory
from electrical_engineer.rag.retrieve import retrieve


def _one_document(tmp_path) -> None:
    (tmp_path / "workflows").mkdir()
    rag = tmp_path / ".electrical-engineer" / "rag"
    rag.mkdir(parents=True)
    (rag / "ch1.md").write_text("KVL around a loop.")
    add_doc("ch1.md", tags={"book_id": "own", "chapter_id": "1"}, cwd=tmp_path)


def test_search_with_no_match_returns_nothing(tmp_path, monkeypatch) -> None:
    _one_document(tmp_path)
    # No lexical or dense match for the query: the dense score is zero for every passage.
    retrieve_mod = importlib.import_module("electrical_engineer.rag.retrieve")
    monkeypatch.setattr(retrieve_mod, "dense_scores", lambda q, docs: [0.0] * len(docs))
    out = retrieve({"book_id": "own"}, query="zebra giraffe", cwd=tmp_path)
    assert out["passages"] == []
    assert out["empty"] is True


def test_adding_the_same_document_twice_keeps_one_set_of_rows(tmp_path) -> None:
    _one_document(tmp_path)
    once = load_inventory(tmp_path)
    add_doc("ch1.md", tags={"book_id": "own", "chapter_id": "1"}, cwd=tmp_path)
    twice = load_inventory(tmp_path)
    assert len(twice) == len(once)
    assert [r["node_id"] for r in twice] == [r["node_id"] for r in once]


def test_edge_dedupe_stores_the_same_edges_as_before(tmp_path) -> None:
    g = load_graph(tmp_path)
    upsert_node(g, "book:x", "book", title="x")
    upsert_node(g, "chunk:1", "prose", book_id="x")
    upsert_node(g, "chunk:2", "prose", book_id="x")
    add_edge(g, edge_type="belongs_to", src="chunk:1", dst="book:x")
    add_edge(g, edge_type="belongs_to", src="chunk:1", dst="book:x")
    add_edge(g, edge_type="belongs_to", src="chunk:2", dst="book:x")
    add_edge(g, edge_type="mentions", src="chunk:1", dst="book:x")
    # With one key set passed through, the result is the same list in the same order.
    keys = edge_keys(g)
    add_edge(g, keys=keys, edge_type="belongs_to", src="chunk:2", dst="book:x")
    add_edge(g, keys=keys, edge_type="states", src="chunk:2", dst="book:x")
    add_edge(g, keys=keys, edge_type="states", src="chunk:2", dst="book:x")
    save_graph(g, tmp_path)
    assert load_graph(tmp_path)["edges"] == [
        {"type": "belongs_to", "src": "chunk:1", "dst": "book:x"},
        {"type": "belongs_to", "src": "chunk:2", "dst": "book:x"},
        {"type": "mentions", "src": "chunk:1", "dst": "book:x"},
        {"type": "states", "src": "chunk:2", "dst": "book:x"},
    ]
