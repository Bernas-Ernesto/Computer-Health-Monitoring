"""Run with ``python -m app`` (uses CHM_HOST / CHM_PORT, defaults to 127.0.0.1:8000)."""

import uvicorn

from app.config import config

if __name__ == "__main__":
    if config.host not in ("127.0.0.1", "localhost", "::1") and not config.allow_remote:
        print(
            f"Refusing to bind to {config.host}: remote access is disabled. "
            "Set CHM_ALLOW_REMOTE=1 to allow it on a trusted network."
        )
        raise SystemExit(1)
    uvicorn.run("app.main:app", host=config.host, port=config.port, log_level="info")
