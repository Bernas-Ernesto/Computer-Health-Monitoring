"""Render stored reports as CSV or PDF."""

from __future__ import annotations

import csv
import io
from datetime import datetime
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.utils.formatting import format_bytes, format_duration, format_percent, format_rate

_STATUS_COLORS = {"healthy": "#16A34A", "warning": "#D97706", "critical": "#DC2626"}


def _fmt_time(iso: str | None) -> str:
    if not iso:
        return "Unavailable"
    try:
        return datetime.fromisoformat(iso).astimezone().strftime("%Y-%m-%d %H:%M:%S %Z")
    except ValueError:
        return iso


def _mhz(value: float | None) -> str:
    return f"{value:,.0f} MHz" if value else "Unavailable"


def _or(value: Any) -> str:
    return "Unavailable" if value in (None, "") else str(value)


def report_sections(r: dict[str, Any]) -> list[tuple[str, list[tuple[str, str]]]]:
    """Report content as (section, [(metric, value)]) — shared by CSV and PDF."""
    sys_ = r["system"]
    cpu = r["cpu"]
    mem = r["memory"]
    disk = r["disk"]
    net = r["network"]
    win = r["window"]
    sections: list[tuple[str, list[tuple[str, str]]]] = [
        (
            "Report",
            [
                ("Report ID", r["id"]),
                ("Generated at", _fmt_time(r["generated_at"])),
                ("Source", r["source"].capitalize()),
                ("Overall status", r["health"]["status"].capitalize()),
                ("Summary", r["health"]["summary"]),
                ("Sampling window", f"{win['samples']} samples over {format_duration(win['duration_seconds'])}"),
            ],
        ),
        (
            "System",
            [
                ("Hostname", _or(sys_["hostname"])),
                ("Operating system", f"{sys_['os_name']} {sys_['os_version']}".strip()),
                ("Platform", _or(sys_["platform"])),
                ("Architecture", _or(sys_["architecture"])),
                ("CPU model", _or(sys_["cpu_model"])),
                ("Python version", _or(sys_["python_version"])),
                ("Boot time", _fmt_time(sys_["boot_time"])),
                ("Uptime", format_duration(sys_["uptime_seconds"])),
                ("Running processes", _or(sys_.get("process_count"))),
            ],
        ),
        (
            "CPU",
            [
                ("Current usage", format_percent(cpu["percent"])),
                ("Average usage (window)", format_percent(cpu["history"]["average"])),
                ("Peak usage (window)", format_percent(cpu["history"]["peak"])),
                ("Logical cores", _or(cpu["cores_logical"])),
                ("Physical cores", _or(cpu["cores_physical"])),
                ("Current frequency", _mhz(cpu["frequency_mhz"])),
                ("Max frequency", _mhz(cpu["max_frequency_mhz"])),
            ],
        ),
        (
            "Memory",
            [
                ("Total", format_bytes(mem["total"])),
                ("Used", format_bytes(mem["used"])),
                ("Available", format_bytes(mem["available"])),
                ("Usage", format_percent(mem["percent"])),
                ("Average usage (window)", format_percent(mem["history"]["average"])),
                ("Peak usage (window)", format_percent(mem["history"]["peak"])),
                (
                    "Swap / page file",
                    f"{format_bytes(mem['swap']['used'])} of {format_bytes(mem['swap']['total'])}"
                    f" ({format_percent(mem['swap']['percent'])})"
                    if mem.get("swap")
                    else "Unavailable",
                ),
            ],
        ),
        (
            "Disk",
            [
                ("Total capacity", format_bytes(disk["total"])),
                ("Used", format_bytes(disk["used"])),
                ("Free", format_bytes(disk["free"])),
                ("Usage", format_percent(disk["percent"])),
            ]
            + [
                (
                    f"Partition {p['mountpoint']}",
                    f"{p['fstype']} · {format_bytes(p['used'])} of {format_bytes(p['total'])} "
                    f"({format_percent(p['percent'])}) · {p.get('status', 'n/a').capitalize()}",
                )
                for p in disk["partitions"]
            ],
        ),
        (
            "Network",
            [
                ("Total received", format_bytes(net["bytes_recv"])),
                ("Total sent", format_bytes(net["bytes_sent"])),
                ("Download speed", format_rate(net["download_speed"])),
                ("Upload speed", format_rate(net["upload_speed"])),
                ("Average download (window)", format_rate(net["download_history"]["average"])),
                ("Average upload (window)", format_rate(net["upload_history"]["average"])),
            ],
        ),
    ]
    battery = r.get("battery")
    if battery:
        unit = battery.get("capacity_unit") or ""

        def cap(value: Any) -> str:
            return f"{value:,} {unit}" if value else "Unavailable"

        sections.append(
            (
                "Battery",
                [
                    ("Health", format_percent(battery.get("health_percent"))),
                    ("Wear level", format_percent(battery.get("wear_percent"))),
                    ("Design capacity", cap(battery.get("design_capacity"))),
                    ("Full charge capacity", cap(battery.get("full_charge_capacity"))),
                    ("Charge level", format_percent(battery.get("percent"))),
                    ("Power state", (battery.get("state") or "Unavailable").replace("_", " ").capitalize()),
                    ("Cycle count", _or(battery.get("cycle_count"))),
                    ("Chemistry", _or(battery.get("chemistry"))),
                    ("Manufacturer", _or(battery.get("manufacturer"))),
                ],
            )
        )
    sections += [
        (
            "Health checks",
            [
                (
                    c["label"],
                    f"{c['status'].capitalize()} — {c['value']:.1f}% "
                    + (
                        f"(warning < {c['warning']:g}%, critical < {c['critical']:g}%)"
                        if c.get("direction") == "below"
                        else f"(warning >= {c['warning']:g}%, critical >= {c['critical']:g}%)"
                    ),
                )
                for c in r["health"]["checks"]
            ],
        ),
    ]
    return sections


def to_csv(report: dict[str, Any]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Section", "Metric", "Value"])
    for section, rows in report_sections(report):
        for metric, value in rows:
            writer.writerow([section, metric, value])
    for note in report.get("notes", []):
        writer.writerow(["Notes", "Disclaimer", note])
    # UTF-8 BOM so spreadsheet apps detect the encoding.
    return ("﻿" + buffer.getvalue()).encode("utf-8")


def to_pdf(report: dict[str, Any]) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"HealthMoni System Health Report {report['id']}",
        author="HealthMoni (bernas.dev)",
    )
    styles = getSampleStyleSheet()
    title = ParagraphStyle("title", parent=styles["Title"], fontSize=18, alignment=0, spaceAfter=2)
    subtitle = ParagraphStyle("sub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#6B7280"))
    heading = ParagraphStyle(
        "h", parent=styles["Heading3"], fontSize=11, textColor=colors.HexColor("#6D28D9"), spaceBefore=10
    )
    cell = ParagraphStyle("cell", parent=styles["Normal"], fontSize=8.5, leading=11)
    cell_key = ParagraphStyle("key", parent=cell, textColor=colors.HexColor("#4B5563"))

    status = report["health"]["status"]
    story: list[Any] = [
        Paragraph("System Health Report", title),
        Paragraph(
            f"{escape(report['system']['hostname'])} · generated {_fmt_time(report['generated_at'])} · "
            f"<font color='{_STATUS_COLORS[status]}'><b>{status.upper()}</b></font>",
            subtitle,
        ),
        Spacer(1, 6),
    ]

    for section, rows in report_sections(report):
        story.append(Paragraph(section, heading))
        data = [[Paragraph(escape(k), cell_key), Paragraph(escape(str(v)), cell)] for k, v in rows]
        table = Table(data, colWidths=[55 * mm, None])
        table.setStyle(
            TableStyle(
                [
                    ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, colors.HexColor("#F5F3FF")]),
                    ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#E5E7EB")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(table)

    story.append(Spacer(1, 10))
    for note in report.get("notes", []):
        story.append(Paragraph(f"<i>{escape(note)}</i>", subtitle))

    doc.build(story)
    return buffer.getvalue()
