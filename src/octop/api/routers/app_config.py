"""Admin editor for the process ``config.json`` file."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from octop.api.deps import get_server, require_permission
from octop.infra.app_config import read_app_config, save_raw_config, save_structured_config
from octop.infra.errors import ErrorCode, OctopError
from octop.infra.server import OctopServer
from octop.infra.theme_sync import (
    ensure_theme_published,
    is_cluster_theme_sync_enabled,
    set_db_active_theme,
)
from octop.infra.themes import active_theme_env_override, ensure_theme_usable

router = APIRouter(prefix="/admin/app-config", tags=["admin"])


def _builtin_dashboard_dir() -> Path:
    return Path(__file__).resolve().parent.parent.parent / "dashboard"


def _ensure_theme_usable(server: OctopServer, theme_id: str) -> None:
    try:
        ensure_theme_usable(theme_id, server.paths.themes_dir, _builtin_dashboard_dir())
    except ValueError as exc:
        raise OctopError(
            ErrorCode.APP_CONFIG_INVALID,
            str(exc),
            details={"detail": str(exc)},
        ) from exc


def _theme_in_raw_config(text: str) -> str | None:
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        return None
    if not isinstance(parsed, dict) or "theme" not in parsed:
        return None
    value = parsed.get("theme")
    return value if isinstance(value, str) else ""



class TlsConfigBody(BaseModel):
    enabled: bool = False
    mode: str = ""
    domains: list[str] = Field(default_factory=list)
    cert_file: str = ""
    key_file: str = ""
    issued_at: str = ""
    expires_at: str = ""
    acme_staging: bool = False
    http_port: int = 80


class AppConfigBody(BaseModel):
    bind_host: str
    port: int
    log_level: str
    access_token_ttl_seconds: int
    login_max_attempts: int
    login_lockout_seconds: int
    cors_origins: list[str] = Field(default_factory=list)
    default_timezone: str
    enable_dashboard: bool
    theme: str = "default"
    enable_api_docs: bool
    require_setup_password: bool
    max_upload_mb: int
    tls: TlsConfigBody


class RawConfigBody(BaseModel):
    raw: str = Field(description="Full config.json document.")


class AppConfigView(BaseModel):
    path: str
    raw: str = Field(description="Editable settings, excluding the database.")
    valid: bool
    error: str | None = None
    config: AppConfigBody | None = None
    overrides: list[str] = Field(
        default_factory=list,
        description="Environment variables that override the file after restart.",
    )
    service_mode: str | None = None
    restart_available: bool = False


def _view(server: OctopServer) -> AppConfigView:
    snap = read_app_config(server.paths.config)
    config = AppConfigBody.model_validate(snap.config) if snap.config is not None else None
    # Never expose connection settings, including through the JSON editor.
    raw = ""
    if snap.valid:
        data = json.loads(snap.raw or "{}")
        data.pop("database", None)
        raw = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    return AppConfigView(
        path=snap.path,
        raw=raw,
        valid=snap.valid,
        error=snap.error,
        config=config,
        overrides=[key for key in snap.overrides if not key.startswith("OCTOP_DATABASE_")],
        service_mode=snap.service_mode,
        restart_available=snap.restart_available,
    )


@router.get("", summary="Read config.json", response_model=AppConfigView)
async def get_app_config(
    _: Any = Depends(require_permission("app_config")),
    server: OctopServer = Depends(get_server),
) -> AppConfigView:
    """Return editable process settings."""
    return _view(server)


@router.put("", summary="Update config.json from the form", response_model=AppConfigView)
async def put_app_config(
    body: AppConfigBody,
    request: Request,
    _: Any = Depends(require_permission("app_config")),
    server: OctopServer = Depends(get_server),
) -> AppConfigView:
    """Merge the form into config.json. Unknown keys such as plugins and backup are kept.

    The running process keeps its current settings until it is restarted,
    except ``theme`` which takes effect immediately unless overridden by ``OCTOP_THEME``.
    """
    _ensure_theme_usable(server, body.theme)
    save_structured_config(server.paths.config, body.model_dump())
    view = _view(server)
    if view.config is not None:
        if is_cluster_theme_sync_enabled(server) and server.services is not None:
            ensure_theme_published(
                server.services.repos.control_file_repo,
                server.paths.themes_dir,
                view.config.theme,
            )
            set_db_active_theme(server.services.settings_repo, view.config.theme)
            server.cluster_active_theme = view.config.theme
        if active_theme_env_override() is None:
            request.app.state.active_theme = view.config.theme
    return view


@router.put("/raw", summary="Replace config.json text", response_model=AppConfigView)
async def put_raw_app_config(
    body: RawConfigBody,
    request: Request,
    _: Any = Depends(require_permission("app_config")),
    server: OctopServer = Depends(get_server),
) -> AppConfigView:
    """Replace config.json after checking that the JSON object can be loaded.

    The file is rewritten with stable indentation. Restart to apply it.
    """
    raw_theme = _theme_in_raw_config(body.raw)
    if raw_theme is not None:
        _ensure_theme_usable(server, raw_theme)
    save_raw_config(server.paths.config, body.raw)
    view = _view(server)
    if view.config is not None:
        if (
            raw_theme is not None
            and is_cluster_theme_sync_enabled(server)
            and server.services is not None
        ):
            ensure_theme_published(
                server.services.repos.control_file_repo,
                server.paths.themes_dir,
                view.config.theme,
            )
            set_db_active_theme(server.services.settings_repo, view.config.theme)
            server.cluster_active_theme = view.config.theme
        if active_theme_env_override() is None:
            request.app.state.active_theme = view.config.theme
    return view
