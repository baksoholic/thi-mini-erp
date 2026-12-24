"""Excel (.xlsx) and PDF export for any tabular report."""
import io

from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ORG = "YPI Tunas Harapan Ilahi — Unit Usaha"


def rp(v) -> str:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return str(v)
    s = f"{abs(n):,.0f}".replace(",", ".")
    return f"-Rp {s}" if n < 0 else f"Rp {s}"


def export(fmt: str, filename: str, title: str, subtitle: str, headers: list[str], rows: list[list],
           money_cols: set[int] | None = None) -> Response:
    money_cols = money_cols or set()
    if fmt == "xlsx":
        wb = Workbook()
        ws = wb.active
        ws.title = "Laporan"
        ws.append([ORG]); ws.append([title]); ws.append([subtitle]); ws.append([])
        ws["A1"].font = Font(bold=True, color="005929", size=12)
        ws["A2"].font = Font(bold=True, size=14)
        ws.append(headers)
        for c in ws[5]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="005929")
        for r in rows:
            ws.append(r)
        for row in ws.iter_rows(min_row=6):
            for i, c in enumerate(row):
                if i in money_cols and isinstance(c.value, (int, float)):
                    c.number_format = '"Rp" #,##0;[Red]-"Rp" #,##0'
                    c.alignment = Alignment(horizontal="right")
        for i, _ in enumerate(headers):
            ws.column_dimensions[chr(65 + i) if i < 26 else "Z"].width = 22 if i else 34
        buf = io.BytesIO(); wb.save(buf)
        return Response(buf.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        headers={"Content-Disposition": f'attachment; filename="{filename}.xlsx"'})
    buf = io.BytesIO()
    page = landscape(A4) if len(headers) > 5 else A4
    doc = SimpleDocTemplate(buf, pagesize=page, leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    st = getSampleStyleSheet()
    cell = st["BodyText"]; cell.fontSize = 8; cell.leading = 10
    data = [[Paragraph(f"<b>{h}</b>", cell) for h in headers]]
    for r in rows:
        data.append([Paragraph(rp(v) if i in money_cols and isinstance(v, (int, float)) else ("" if v is None else str(v)), cell)
                     for i, v in enumerate(r)])
    t = Table(data, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#005929")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F2")]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    h = st["Title"]; h.textColor = colors.HexColor("#005929")
    doc.build([Paragraph(ORG, st["Normal"]), Paragraph(title, h), Paragraph(subtitle, st["Normal"]), Spacer(1, 6 * mm), t])
    return Response(buf.getvalue(), media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{filename}.pdf"'})
