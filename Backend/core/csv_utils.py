"""
Shared CSV export helper with UTF-8 BOM for Excel compatibility.
"""
import csv
from io import StringIO
from typing import Any, Iterable, Sequence

from fastapi import Response


def build_csv_response(
    headers: Sequence[str],
    rows: Iterable[Sequence[Any]],
    filename: str,
) -> Response:
    buf = StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else v for v in row])
    return Response(
        content=buf.getvalue().encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
