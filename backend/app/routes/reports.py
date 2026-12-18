"""Report endpoints (``/api/reports``)."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status

from app.routes.deps import get_reports
from app.schemas.reports import REPORT_ID_PATTERN, ExportFormat, ReportSummary
from app.services import report_export
from app.services.reports import ReportService

router = APIRouter(prefix="/api/reports", tags=["reports"])

ReportId = Path(pattern=REPORT_ID_PATTERN, description="Server-generated report id")


@router.get("", summary="List previously generated reports", response_model=list[ReportSummary])
async def list_reports(reports: ReportService = Depends(get_reports)) -> list[dict[str, Any]]:
    return await asyncio.to_thread(reports.list)


@router.post("", status_code=status.HTTP_201_CREATED, summary="Generate a new health report")
async def create_report(reports: ReportService = Depends(get_reports)) -> dict[str, Any]:
    return await reports.generate(source="manual")


@router.get("/{report_id}", summary="Full content of a report")
async def get_report(report_id: str = ReportId, reports: ReportService = Depends(get_reports)) -> dict[str, Any]:
    report = await asyncio.to_thread(reports.get, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return report


@router.get("/{report_id}/download", summary="Download a report as PDF or CSV")
async def download_report(
    report_id: str = ReportId,
    format: ExportFormat = Query(default="pdf"),
    reports: ReportService = Depends(get_reports),
) -> Response:
    report = await asyncio.to_thread(reports.get, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    if format == "csv":
        body = await asyncio.to_thread(report_export.to_csv, report)
        media = "text/csv; charset=utf-8"
    else:
        body = await asyncio.to_thread(report_export.to_pdf, report)
        media = "application/pdf"
    return Response(
        content=body,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{report_id}.{format}"'},
    )


@router.delete("/{report_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a report")
async def delete_report(report_id: str = ReportId, reports: ReportService = Depends(get_reports)) -> Response:
    if not await asyncio.to_thread(reports.delete, report_id):
        raise HTTPException(status_code=404, detail="Report not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
