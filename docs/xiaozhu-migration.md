# 小筑 v0.0.0 关联切换记录

2026-12-25 · xiaozhu-dev · 基线 5f4f620c

## 本次决策

- 桌面主进程移除上游更新清单请求、下载、停止后台和交接安装器的调用。IPC 查询只返回本地版本，安装请求直接拒绝。下载地址校验默认拒绝所有主机。
- 设置页只显示测试版信息。前端忽略旧更新缓存，不再轮询或显示红点。Web 更新接口、CLI 和 Python 升级函数拦截在线安装。
- 产品版本为 0.0.0，覆盖 Python、Electron、Dashboard、CLI 与 MCP。启动脚本从 pyproject.toml 写入开发运行时版本。打包标识改为 io.github.goodxx.ocxz。
- 产品仓库为 goodxx/ocxz，反馈进入该项目的 Issues。安装脚本改用源码分支 xiaozhu-dev，部署样例采用 goodxx/ocxz 命名空间。未发布或验证远程分支、容器镜像和安装包，不把仓库当作在线更新源。
- 远程市场默认关闭，插件和技能仍可本地使用。只有显式配置来源才启用私有市场。移除默认上游模型对象存储，保留 Hugging Face 来源和显式配置。
- 桌面数据目录沿用 ~/.ocxz。同步本机 main 工作区内置助手的说明与升级约束，保留原技能 ID 和其余工作流。未迁移或重写对话库、用户密钥、模型配置。
- 开发机备份在工作区父目录 ocxz-before-brand，已安装助手的原文件另存为 ocxz-before-brand-local-skill.md。恢复时按文件比对，不要覆盖后续修改。

## 保留的关联

octop Python 模块和命令、OCTOP_* 环境变量、工作区 .octop 子目录、octop://app 协议、请求头、数据库键名与插件契约用于兼容已安装依赖及历史数据。保留上游 Git 远端、许可证、原作者、上游文档与历史测试。独立组件 octop-memory、harness、gateway、browser 和可选的腾讯渠道仍按其真实服务标识工作，不能将第三方 API 机械重定向至本项目。没有修改系统中已下载的安装包。

## 验证

- Dashboard 的 npm run build、桌面 tsc --noEmit 与 electron-vite build 均通过。
- Vitest 验证无更新轮询和无安装按钮，两项通过。Python 本地检查覆盖版本、更新状态、升级拒绝、市场和模型源。未执行全量上游测试、跨平台打包或真实在线发布。
- 明细采用 Git 已跟踪及未忽略文件的文本扫描，不包含虚拟环境、编译产物、外部数据库或密钥内容。命中次数包含注释和内部符号，不代表联网次数。

## 逐文件变更

以下只比较本轮修改前后的文件。行数来自文本差异，不包含原有未提交改动。

| 文件 | 新增行 | 删除行 |
| --- | ---: | ---: |
| `.github/workflows/docker-publish.yml` | 4 | 4 |
| `.github/workflows/fnos-build-fpk.yml` | 1 | 1 |
| `.github/workflows/helm-publish.yml` | 1 | 1 |
| `README.md` | 10 | 165 |
| `README_CN.md` | 10 | 162 |
| `dashboard/package-lock.json` | 2 | 2 |
| `dashboard/package.json` | 1 | 1 |
| `dashboard/src/components/AvatarDropdown.tsx` | 1 | 1 |
| `dashboard/src/components/CurrentVersionBadge/index.tsx` | 2 | 1 |
| `dashboard/src/hooks/useUpdateStatus.test.ts` | 11 | 182 |
| `dashboard/src/hooks/useUpdateStatus.ts` | 4 | 117 |
| `dashboard/src/locales/en.json` | 9 | 9 |
| `dashboard/src/locales/zh.json` | 9 | 9 |
| `dashboard/src/pages/Settings/AdvancedSettings/DesktopUpdatePanel.test.tsx` | 7 | 168 |
| `dashboard/src/pages/Settings/AdvancedSettings/DesktopUpdatePanel.tsx` | 1 | 279 |
| `dashboard/src/pages/Settings/AdvancedSettings/UpdateConfig.tsx` | 7 | 608 |
| `dashboard/src/utils/projectUrl.ts` | 1 | 1 |
| `deploy/docker/docker-compose.cluster.yml` | 2 | 2 |
| `deploy/docker/docker-compose.cn.yml` | 3 | 3 |
| `deploy/helm/octop/values.example.yaml` | 2 | 2 |
| `deploy/helm/octop/values.yaml` | 1 | 1 |
| `desktop/portable/_common.sh` | 3 | 3 |
| `desktop/src/electron-builder.config.ts` | 7 | 7 |
| `desktop/src/main/github-star.ts` | 1 | 1 |
| `desktop/src/main/index.ts` | 14 | 241 |
| `desktop/src/main/supervisor/shell-env.ts` | 2 | 2 |
| `desktop/src/main/update/update-coordinator.ts` | 3 | 10 |
| `desktop/src/main/windows/tray.ts` | 1 | 1 |
| `desktop/src/package.json` | 2 | 2 |
| `docs/configuration.md` | 2 | 2 |
| `fnos/docker/Dockerfile` | 2 | 2 |
| `fnos/docker/app/docker/docker-compose.yaml` | 1 | 1 |
| `fnos/docker/manifest` | 2 | 2 |
| `fnos/native/manifest` | 1 | 1 |
| `pyproject.toml` | 1 | 1 |
| `scripts/README.md` | 3 | 11 |
| `scripts/build-fpk.sh` | 2 | 2 |
| `scripts/install-octop.sh` | 15 | 15 |
| `scripts/install.bat` | 5 | 5 |
| `scripts/install.ps1` | 9 | 8 |
| `scripts/install.sh` | 15 | 15 |
| `scripts/release_download_links.py` | 3 | 3 |
| `src/octop/__init__.py` | 1 | 1 |
| `src/octop/api/routers/update.py` | 5 | 18 |
| `src/octop/cli/commands/update.py` | 5 | 64 |
| `src/octop/cli/main.py` | 2 | 2 |
| `src/octop/cli/repl/render.py` | 3 | 3 |
| `src/octop/i18n/en.json` | 37 | 37 |
| `src/octop/i18n/zh.json` | 39 | 39 |
| `src/octop/infra/agent_mcp/protocol.py` | 2 | 5 |
| `src/octop/infra/agents/experts/supplements/octop-assistant/SKILL.md` | 34 | 173 |
| `src/octop/infra/agents/providers/onnx_download.py` | 3 | 2 |
| `src/octop/infra/connectors/catalog.json` | 1 | 1 |
| `src/octop/infra/control/desktop/setup.py` | 1 | 1 |
| `src/octop/infra/control/ocu_launch.py` | 1 | 1 |
| `src/octop/infra/knowledge/gate.py` | 1 | 1 |
| `src/octop/infra/knowledge/web.py` | 1 | 1 |
| `src/octop/infra/market/http.py` | 3 | 3 |
| `src/octop/infra/setup/self_update.py` | 5 | 98 |
| `src/octop/infra/setup/service.py` | 1 | 1 |
| `src/octop/infra/utils/paths.py` | 22 | 22 |
| `uv.lock` | 1 | 1 |

## 保留项索引

详见 [逐文件扫描清单](xiaozhu-references.tsv)。
