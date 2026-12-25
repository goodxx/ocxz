"""`octop update` — local version information."""

from __future__ import annotations

import click

from octop import __version__


@click.command("update")
@click.option("--check", is_flag=True, default=False, help="Only check, do not install.")
@click.option("--yes", "-y", is_flag=True, default=False, help="Skip confirmation.")
@click.option("--verbose", "-v", is_flag=True, default=False, help="Verbose installer output.")
@click.option(
    "--allow-prerelease",
    "allow_prerelease",
    is_flag=True,
    default=False,
    help="Include and allow installing pre-releases (alpha / beta / rc / dev).",
)
def update(check: bool, yes: bool, verbose: bool, allow_prerelease: bool) -> None:
    """Show the local build version without contacting a package index."""
    click.echo(f"小筑 v{__version__} · 内部测试版暂未开放在线升级")
    if not check:
        raise SystemExit(1)
