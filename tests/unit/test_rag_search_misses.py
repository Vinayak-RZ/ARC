import sys

from electrical_engineer.rag.graph_store import (
    add_edge,
    edge_keys,
    load_graph,
    save_graph,
    upsert_node,
)
from electrical_engineer.rag.inventory import add_doc, load_inventory
from electrical_engineer.rag.retrieve import retrieve

CHAPTER = (
    "Kirchhoff's voltage law says that the voltages around any closed loop add up to zero. "
    "Kirchhoff's current law says that the currents entering a node add up to the currents leaving it. "
    "A resistor obeys Ohm's law, so the voltage across it is the current through it times its "
    "resistance. In a series circuit the same current flows through every element, and the source "
    "voltage is shared across the resistors in proportion to their values. In a parallel circuit the "
    "voltage is the same across every branch, and the branch currents share the total current in "
    "inverse proportion to their resistances. Power dissipated in a resistor is the square of the "
    "current times the resistance. Students should check each loop and each node before they solve "
    "for an unknown, and should write down the sign convention they chose for every voltage and "
    "current. A useful check at the end is that the power delivered by the sources equals the power "
    "absorbed by the resistors. Thevenin and Norton equivalents reduce a network seen from two "
    "terminals to a single source and a single resistance, which makes load calculations quick."
)


def _one_document(tmp_path, text: str = "KVL around a loop.") -> None:
    (tmp_path / "workflows").mkdir()
    rag = tmp_path / ".electrical-engineer" / "rag"
    rag.mkdir(parents=True)
    (rag / "ch1.md").write_text(text)
    add_doc("ch1.md", tags={"book_id": "own", "chapter_id": "1"}, cwd=tmp_path)


def test_search_with_no_match_returns_nothing(tmp_path, monkeypatch) -> None:
    # Without sentence-transformers the dense score is the hash fallback. Block the import so
    # this test always takes that path, the one that used to let unrelated text through.
    monkeypatch.setitem(sys.modules, "sentence_transformers", None)
    _one_document(tmp_path, CHAPTER)
    for query in ("zebra giraffe", "banana smoothie", "medieval castle"):
        out = retrieve({"book_id": "own"}, query=query, cwd=tmp_path)
        assert out["passages"] == [], query
        assert out["empty"] is True, query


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
