"""Module workers (.mjs, e.g. pdf.js) need a JavaScript type, whatever the OS registry says."""

import mimetypes

import electrical_engineer.ui_server.app  # noqa: F401  (registers the type on import)


def test_mjs_is_served_as_javascript() -> None:
    assert mimetypes.guess_type("pdf.worker.min.mjs")[0] == "text/javascript"
