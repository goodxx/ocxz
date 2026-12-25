@echo off
setlocal
cd /d "%~dp0"
set "OCTOP_PORTABLE_DIR=%CD%\.venv"
set "OCTOP_DASHBOARD_DIR=%CD%\src\octop\dashboard"
set "OCTOP_HOME=%USERPROFILE%\.ocxz"
set "ELECTRON_RUN_AS_NODE="
if not exist ".venv\runtime" mkdir .venv\runtime
if not exist ".venv\packages" mkdir .venv\packages
if not exist ".venv\runtime\python.exe" copy /y .venv\Scripts\python.exe .venv\runtime\python.exe >nul || exit /b 1
copy /y desktop\portable\templates\launch.py .venv\launch.py >nul || exit /b 1
.venv\Scripts\python.exe -c "import json,tomllib,pathlib; pathlib.Path('.venv/version.json').write_text(json.dumps(dict(version=tomllib.loads(pathlib.Path('pyproject.toml').read_text(encoding='utf8'))['project']['version'])))" || exit /b 1
cd desktop\src
node_modules\electron\dist\electron.exe .
