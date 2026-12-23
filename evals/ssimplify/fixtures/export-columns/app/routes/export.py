from app.export import loans as exporters
from app.loans import open_loans


def export_route(request, response):
    kind = request.query.get("format", "csv").lower()
    exporter = getattr(exporters, f"to_{kind}", None)
    if exporter is None:
        return response.error(400, "Unknown format")
    return response.send(exporter(open_loans()))
