"""REST endpoints for system metrics (``/api/system/*``)."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.routes.deps import get_sampler
from app.services import collectors
from app.services.sampler import MonitorSampler

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/overview", summary="Full live snapshot of every metric")
async def overview(sampler: MonitorSampler = Depends(get_sampler)) -> dict[str, Any]:
    return await sampler.latest()


@router.get("/cpu", summary="CPU utilisation, cores and frequency")
async def cpu(sampler: MonitorSampler = Depends(get_sampler)) -> dict[str, Any]:
    snap = await sampler.latest()
    check = next(c for c in snap["health"]["checks"] if c["metric"] == "cpu")
    return {**snap["cpu"], "status": check["status"], "timestamp": snap["timestamp"]}


@router.get("/memory", summary="RAM and swap utilisation")
async def memory(sampler: MonitorSampler = Depends(get_sampler)) -> dict[str, Any]:
    snap = await sampler.latest()
    check = next(c for c in snap["health"]["checks"] if c["metric"] == "memory")
    return {**snap["memory"], "status": check["status"], "timestamp": snap["timestamp"]}


@router.get("/disk", summary="Storage capacity, partitions and I/O throughput")
async def disk(sampler: MonitorSampler = Depends(get_sampler)) -> dict[str, Any]:
    snap = await sampler.latest()
    check = next((c for c in snap["health"]["checks"] if c["metric"] == "disk"), None)
    return {**snap["disk"], "status": check["status"] if check else "healthy", "timestamp": snap["timestamp"]}


@router.get("/network", summary="Network throughput and totals")
async def network(sampler: MonitorSampler = Depends(get_sampler)) -> dict[str, Any]:
    snap = await sampler.latest()
    return {**snap["network"], "timestamp": snap["timestamp"]}


@router.get("/info", summary="Operating system and hardware information")
async def info() -> dict[str, Any]:
    return await asyncio.to_thread(collectors.collect_system_info)


@router.get("/battery", summary="Battery charge, capacity and health (null when no battery)")
async def battery(sampler: MonitorSampler = Depends(get_sampler)) -> dict[str, Any] | None:
    snap = await sampler.latest()
    if snap["battery"] is None:
        return None
    check = next((c for c in snap["health"]["checks"] if c["metric"] == "battery"), None)
    return {**snap["battery"], "status": check["status"] if check else None, "timestamp": snap["timestamp"]}


@router.get("/health", summary="Overall health classification")
async def health(sampler: MonitorSampler = Depends(get_sampler)) -> dict[str, Any]:
    snap = await sampler.latest()
    return {**snap["health"], "timestamp": snap["timestamp"]}


@router.get("/history", summary="Recent sampled history used by the charts")
async def history(
    limit: int | None = Query(default=None, ge=1, le=3600),
    sampler: MonitorSampler = Depends(get_sampler),
) -> list[dict[str, Any]]:
    return sampler.history(limit)
