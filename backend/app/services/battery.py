"""Battery health: design capacity vs. current full-charge capacity.

psutil only reports the charge level, so wear data is read from the OS directly:

* Windows: the battery class driver via ``DeviceIoControl`` (IOCTL_BATTERY_*),
  called through ctypes. No administrator rights or shell commands needed.
* Linux:   ``/sys/class/power_supply/BAT*``.
* Other platforms: capacity data is reported as unavailable.

All values come from the battery's own firmware. Nothing is estimated.
"""

from __future__ import annotations

import logging
import sys
import threading
import time
from pathlib import Path
from typing import Any

import psutil

from app.utils.safe import safe_call

log = logging.getLogger(__name__)

_CACHE_TTL = 5.0
_cache: tuple[float, dict[str, Any] | None] | None = None
_cache_lock = threading.Lock()

_CHEMISTRY = {
    "LION": "Lithium-ion",
    "LI-I": "Lithium-ion",
    "LIP": "Lithium polymer",
    "LIPO": "Lithium polymer",
    "PBAC": "Lead acid",
    "NICD": "Nickel-cadmium",
    "NIMH": "Nickel-metal hydride",
    "NIZN": "Nickel-zinc",
    "RAM": "Rechargeable alkaline-manganese",
}


def _health(design: float | None, full: float | None) -> float | None:
    if not design or not full or design <= 0:
        return None
    return round(min(100.0, full / design * 100), 1)


# ------------------------------------------------------------------- Windows


def _read_windows() -> list[dict[str, Any]]:
    import ctypes
    from ctypes import wintypes as wt

    setupapi = ctypes.WinDLL("setupapi", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    class GUID(ctypes.Structure):
        _fields_ = [("Data1", wt.DWORD), ("Data2", wt.WORD), ("Data3", wt.WORD), ("Data4", ctypes.c_ubyte * 8)]

    class SP_DEVICE_INTERFACE_DATA(ctypes.Structure):
        _fields_ = [("cbSize", wt.DWORD), ("InterfaceClassGuid", GUID), ("Flags", wt.DWORD), ("Reserved", ctypes.c_size_t)]

    class BATTERY_QUERY_INFORMATION(ctypes.Structure):
        _fields_ = [("BatteryTag", wt.ULONG), ("InformationLevel", ctypes.c_int), ("AtRate", wt.LONG)]

    class BATTERY_INFORMATION(ctypes.Structure):
        _fields_ = [
            ("Capabilities", wt.ULONG),
            ("Technology", ctypes.c_ubyte),
            ("Reserved", ctypes.c_ubyte * 3),
            ("Chemistry", ctypes.c_ubyte * 4),
            ("DesignedCapacity", wt.ULONG),
            ("FullChargedCapacity", wt.ULONG),
            ("DefaultAlert1", wt.ULONG),
            ("DefaultAlert2", wt.ULONG),
            ("CriticalBias", wt.ULONG),
            ("CycleCount", wt.ULONG),
        ]

    class BATTERY_WAIT_STATUS(ctypes.Structure):
        _fields_ = [
            ("BatteryTag", wt.ULONG),
            ("Timeout", wt.ULONG),
            ("PowerState", wt.ULONG),
            ("LowCapacity", wt.ULONG),
            ("HighCapacity", wt.ULONG),
        ]

    class BATTERY_STATUS(ctypes.Structure):
        _fields_ = [("PowerState", wt.ULONG), ("Capacity", wt.ULONG), ("Voltage", wt.ULONG), ("Rate", wt.LONG)]

    setupapi.SetupDiGetClassDevsW.restype = wt.HANDLE
    setupapi.SetupDiGetClassDevsW.argtypes = [ctypes.POINTER(GUID), wt.LPCWSTR, wt.HWND, wt.DWORD]
    setupapi.SetupDiEnumDeviceInterfaces.argtypes = [
        wt.HANDLE, ctypes.c_void_p, ctypes.POINTER(GUID), wt.DWORD, ctypes.POINTER(SP_DEVICE_INTERFACE_DATA)
    ]
    setupapi.SetupDiGetDeviceInterfaceDetailW.argtypes = [
        wt.HANDLE, ctypes.POINTER(SP_DEVICE_INTERFACE_DATA), ctypes.c_void_p, wt.DWORD,
        ctypes.POINTER(wt.DWORD), ctypes.c_void_p,
    ]
    setupapi.SetupDiDestroyDeviceInfoList.argtypes = [wt.HANDLE]
    kernel32.CreateFileW.restype = wt.HANDLE
    kernel32.CreateFileW.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD, ctypes.c_void_p, wt.DWORD, wt.DWORD, wt.HANDLE]
    kernel32.DeviceIoControl.argtypes = [
        wt.HANDLE, wt.DWORD, ctypes.c_void_p, wt.DWORD, ctypes.c_void_p, wt.DWORD,
        ctypes.POINTER(wt.DWORD), ctypes.c_void_p,
    ]
    kernel32.CloseHandle.argtypes = [wt.HANDLE]

    guid = GUID(0x72631E54, 0x78A4, 0x11D0, (ctypes.c_ubyte * 8)(0xBC, 0xF7, 0x00, 0xAA, 0x00, 0xB7, 0xB3, 0x2A))
    DIGCF_PRESENT, DIGCF_DEVICEINTERFACE = 0x2, 0x10
    IOCTL_QUERY_TAG, IOCTL_QUERY_INFO, IOCTL_QUERY_STATUS = 0x294040, 0x294044, 0x29404C
    LEVEL_INFO, LEVEL_DEVICE_NAME, LEVEL_MANUFACTURER = 0, 4, 6
    CAPACITY_RELATIVE = 0x40000000
    POWER_ON_LINE, DISCHARGING, CHARGING = 0x1, 0x2, 0x4
    UNKNOWN = 0xFFFFFFFF
    INVALID_HANDLE = wt.HANDLE(-1).value

    hdev = setupapi.SetupDiGetClassDevsW(ctypes.byref(guid), None, None, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE)
    if not hdev or hdev == INVALID_HANDLE:
        return []

    batteries: list[dict[str, Any]] = []
    try:
        for index in range(8):
            did = SP_DEVICE_INTERFACE_DATA(cbSize=ctypes.sizeof(SP_DEVICE_INTERFACE_DATA))
            if not setupapi.SetupDiEnumDeviceInterfaces(hdev, None, ctypes.byref(guid), index, ctypes.byref(did)):
                break
            needed = wt.DWORD()
            setupapi.SetupDiGetDeviceInterfaceDetailW(hdev, ctypes.byref(did), None, 0, ctypes.byref(needed), None)
            if not needed.value:
                continue
            detail = ctypes.create_string_buffer(needed.value)
            # cbSize of SP_DEVICE_INTERFACE_DETAIL_DATA_W: 8 on 64-bit, 6 on 32-bit.
            ctypes.cast(detail, ctypes.POINTER(wt.DWORD))[0] = 8 if ctypes.sizeof(ctypes.c_void_p) == 8 else 6
            if not setupapi.SetupDiGetDeviceInterfaceDetailW(hdev, ctypes.byref(did), detail, needed, None, None):
                continue
            path = ctypes.wstring_at(ctypes.addressof(detail) + 4)

            handle = kernel32.CreateFileW(path, 0x80000000 | 0x40000000, 0x1 | 0x2, None, 3, 0x80, None)
            if not handle or handle == INVALID_HANDLE:
                continue
            try:
                returned = wt.DWORD()
                wait = wt.ULONG(0)
                tag = wt.ULONG(0)
                if not kernel32.DeviceIoControl(
                    handle, IOCTL_QUERY_TAG, ctypes.byref(wait), 4, ctypes.byref(tag), 4, ctypes.byref(returned), None
                ) or not tag.value:
                    continue

                query = BATTERY_QUERY_INFORMATION(BatteryTag=tag.value, InformationLevel=LEVEL_INFO)
                info = BATTERY_INFORMATION()
                if not kernel32.DeviceIoControl(
                    handle, IOCTL_QUERY_INFO, ctypes.byref(query), ctypes.sizeof(query),
                    ctypes.byref(info), ctypes.sizeof(info), ctypes.byref(returned), None,
                ):
                    continue

                def query_string(level: int) -> str | None:
                    buffer = ctypes.create_unicode_buffer(128)
                    query.InformationLevel = level
                    ok = kernel32.DeviceIoControl(
                        handle, IOCTL_QUERY_INFO, ctypes.byref(query), ctypes.sizeof(query),
                        buffer, ctypes.sizeof(buffer), ctypes.byref(returned), None,
                    )
                    return buffer.value.strip() or None if ok else None

                name = query_string(LEVEL_DEVICE_NAME)
                manufacturer = query_string(LEVEL_MANUFACTURER)

                wait_status = BATTERY_WAIT_STATUS(BatteryTag=tag.value)
                status = BATTERY_STATUS()
                has_status = kernel32.DeviceIoControl(
                    handle, IOCTL_QUERY_STATUS, ctypes.byref(wait_status), ctypes.sizeof(wait_status),
                    ctypes.byref(status), ctypes.sizeof(status), ctypes.byref(returned), None,
                )
            finally:
                kernel32.CloseHandle(handle)

            relative = bool(info.Capabilities & CAPACITY_RELATIVE)
            design = info.DesignedCapacity or None
            full = info.FullChargedCapacity or None
            chemistry_code = bytes(info.Chemistry).rstrip(b"\x00").decode("ascii", "ignore").strip().upper()

            state = None
            current = voltage = rate = None
            if has_status:
                if status.PowerState & CHARGING:
                    state = "charging"
                elif status.PowerState & DISCHARGING:
                    state = "discharging"
                elif status.PowerState & POWER_ON_LINE:
                    state = "plugged_in"
                current = status.Capacity if status.Capacity != UNKNOWN else None
                voltage = round(status.Voltage / 1000, 2) if status.Voltage not in (0, UNKNOWN) else None
                # Rate is mW (signed); 0x80000000 means unknown.
                rate = round(status.Rate / 1000, 2) if status.Rate != -0x80000000 and not relative else None

            batteries.append(
                {
                    "name": name,
                    "manufacturer": manufacturer,
                    "chemistry": _CHEMISTRY.get(chemistry_code, chemistry_code or None),
                    "rechargeable": info.Technology == 1,
                    "capacity_unit": None if relative else "mWh",
                    "design_capacity": None if relative else design,
                    "full_charge_capacity": None if relative else full,
                    "current_capacity": None if relative else current,
                    "health_percent": None if relative else _health(design, full),
                    # 0 means "not reported" for most firmware.
                    "cycle_count": info.CycleCount or None,
                    "voltage_v": voltage,
                    "power_w": rate,
                    "state": state,
                }
            )
    finally:
        setupapi.SetupDiDestroyDeviceInfoList(hdev)
    return batteries


# --------------------------------------------------------------------- Linux


def _read_sys(path: Path, name: str) -> str | None:
    try:
        return (path / name).read_text(encoding="utf-8").strip() or None
    except OSError:
        return None


def _read_int(path: Path, name: str) -> int | None:
    value = _read_sys(path, name)
    try:
        return int(value) if value is not None else None
    except ValueError:
        return None


def _read_linux() -> list[dict[str, Any]]:
    root = Path("/sys/class/power_supply")
    if not root.is_dir():
        return []
    batteries = []
    for path in sorted(root.iterdir()):
        if _read_sys(path, "type") != "Battery" or _read_sys(path, "scope") == "Device":
            continue  # skip peripherals such as wireless mice
        if _read_int(path, "energy_full_design"):
            design, full, now = (_read_int(path, f) for f in ("energy_full_design", "energy_full", "energy_now"))
            unit, scale = "mWh", 1000  # µWh → mWh
        else:
            design, full, now = (_read_int(path, f) for f in ("charge_full_design", "charge_full", "charge_now"))
            unit, scale = "mAh", 1000  # µAh → mAh
        design = design // scale if design else None
        full = full // scale if full else None
        now = now // scale if now else None

        power = _read_int(path, "power_now")
        voltage = _read_int(path, "voltage_now")
        status = (_read_sys(path, "status") or "").lower()
        state = {"charging": "charging", "discharging": "discharging", "full": "full", "not charging": "plugged_in"}.get(status)
        watts = round(power / 1_000_000, 2) if power else None
        if watts is not None and state == "discharging":
            watts = -watts

        batteries.append(
            {
                "name": _read_sys(path, "model_name") or path.name,
                "manufacturer": _read_sys(path, "manufacturer"),
                "chemistry": _CHEMISTRY.get((_read_sys(path, "technology") or "").upper().replace("-", ""),
                                            _read_sys(path, "technology")),
                "rechargeable": True,
                "capacity_unit": unit if design else None,
                "design_capacity": design,
                "full_charge_capacity": full,
                "current_capacity": now,
                "health_percent": _health(design, full),
                "cycle_count": _read_int(path, "cycle_count") or None,
                "voltage_v": round(voltage / 1_000_000, 2) if voltage else None,
                "power_w": watts,
                "state": state,
            }
        )
    return batteries


# ---------------------------------------------------------------------- public


def _read_details() -> list[dict[str, Any]]:
    try:
        if sys.platform == "win32":
            return _read_windows()
        if sys.platform.startswith("linux"):
            return _read_linux()
    except Exception as exc:  # noqa: BLE001 - never break monitoring over battery data
        log.debug("Battery details unavailable: %s", exc)
    return []


def collect_battery() -> dict[str, Any] | None:
    """Charge level (psutil) merged with capacity/wear data from the OS.

    Returns ``None`` when the computer has no battery.
    """
    global _cache
    with _cache_lock:
        if _cache and time.monotonic() - _cache[0] < _CACHE_TTL:
            return _cache[1]

    sensor = safe_call(psutil.sensors_battery, label="sensors_battery")
    details = _read_details()
    if sensor is None and not details:
        result = None
    else:
        primary = details[0] if details else {}
        secs = sensor.secsleft if sensor else None
        plugged = sensor.power_plugged if sensor else None
        state = primary.get("state")
        if state is None and plugged is not None:
            state = "plugged_in" if plugged else "discharging"
        if state in ("plugged_in", "charging") and sensor and sensor.percent >= 99.5:
            state = "full"
        result = {
            "percent": round(sensor.percent, 1) if sensor else None,
            "plugged_in": plugged,
            "seconds_left": secs if isinstance(secs, int) and secs >= 0 else None,
            "state": state,
            "name": primary.get("name"),
            "manufacturer": primary.get("manufacturer"),
            "chemistry": primary.get("chemistry"),
            "capacity_unit": primary.get("capacity_unit"),
            "design_capacity": primary.get("design_capacity"),
            "full_charge_capacity": primary.get("full_charge_capacity"),
            "current_capacity": primary.get("current_capacity"),
            "health_percent": primary.get("health_percent"),
            "wear_percent": round(100 - primary["health_percent"], 1) if primary.get("health_percent") is not None else None,
            "cycle_count": primary.get("cycle_count"),
            "voltage_v": primary.get("voltage_v"),
            "power_w": primary.get("power_w"),
            "battery_count": max(1, len(details)),
        }

    with _cache_lock:
        _cache = (time.monotonic(), result)
    return result
