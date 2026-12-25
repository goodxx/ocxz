import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dropdown, Input, Modal, Button, message } from "antd";
import { useCurrentUser } from "../../../hooks/useCurrentUser";
import { useProjectFolders } from "../hooks/useProjectFolders";
import type { MenuProps } from "antd";
import {
  ChevronRight,
  GitFork,
  Link2,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Search,
  Share2,
  Trash2,
} from "lucide-react";
import cx from "classnames";
import type { OctopAgent } from "../../../context/AgentContext";
import { octopThreadsApi } from "../../../api/modules/octopThreads";
import {
  confirmDeleteConversation,
  deleteConversation,
} from "../utils/deleteConversation";
import { isImeComposing } from "../../../utils/ime";
import { sortSessions, toSession, type Session } from "../hooks/useSessions";
import { saveSessionShared } from "../utils/shareSession";
import { formatThreadTitle } from "../utils/threadTitle";
import { onSessionEvent } from "../hooks/chatStore";
import { useExpertSessionCatalog } from "../hooks/useExpertSessionCatalog";
import { useSessionWorkIds } from "../hooks/useSessionWorkIds";
import { matchesNavQuery } from "../utils/navSessionSearch";
import {
  resolveSessionWorkStatus,
  type SessionWorkStatus,
} from "../utils/sessionWorkStatus";
import SessionShareMark from "./SessionShareMark";
import SessionWorkStatusIcon from "./SessionWorkStatusIcon";
import styles from "../index.module.less";

/** Default preview size per expert in minimal nav (matches session page size). */
export const MINIMAL_AGENT_SESSION_PREVIEW = 10;

function storedPreviewLimit(
  limits: Record<string, number>,
  agentId: string,
): number {
  return limits[agentId] ?? MINIMAL_AGENT_SESSION_PREVIEW;
}

/** One extra row tells us whether another page exists, same as the classic list. */
async function fetchAgentPreview(
  agentId: string,
  limit: number,
): Promise<{ sessions: Session[]; hasMore: boolean }> {
  const rows = await octopThreadsApi.list(agentId, limit + 1);
  return {
    sessions: sortSessions(rows.slice(0, limit).map(toSession)),
    hasMore: rows.length > limit,
  };
}

interface MinimalAgentSessionNavProps {
  agents: OctopAgent[];
  activeId: string | null;
  activeAgentId: string | null;
  /** Live sessions for the currently active agent (keeps nav in sync). */
  activeSessions: Session[];
  onSelect: (sessionId: string, agentId: string) => void;
  onAgentSelect: (agentId: string) => void;
  /** Start a fresh (unsaved) chat with the given expert. */
  onNewChat: (agentId: string) => void;
  onDeleteActive: (
    id: string,
    compact: boolean,
  ) => void | Promise<boolean | null | void>;
  onRenameActive: (id: string, name: string) => void;
  onPinActive: (id: string, pinned: boolean) => void;
  onFork: (id: string, agentId?: string | null) => void;
  onShare?: (id: string, agentId?: string | null) => void;
  /** Reload the open expert's session list in the chat page store. */
  onRefreshSessions?: () => void | Promise<unknown>;
  activeForkDisabled?: boolean;
  activeForkDisabledHint?: string;
}

const PreviewSessionRow = memo(function PreviewSessionRow({
  folderItems,
  session,
  isActive,
  workStatus,
  onSelect,
  onDelete,
  onRename,
  onPin,
  onFork,
  onShare,
  onContribute,
  shareable,
  forkDisabled,
  forkDisabledHint,
}: {
  folderItems: NonNullable<MenuProps["items"]>;
  session: Session;
  isActive: boolean;
  workStatus: SessionWorkStatus;
  onSelect: (id: string) => void;
  onDelete: (
    id: string,
    compact: boolean,
  ) => void | Promise<boolean | null | void>;
  onRename: (id: string, name: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onFork: (id: string) => void;
  onShare?: (id: string) => void;
  onContribute: (id: string, contributed: boolean) => void;
  shareable: boolean;
  forkDisabled?: boolean;
  forkDisabledHint?: string;
}) {
  const { t } = useTranslation();
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(session.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing) setEditValue(session.name);
  }, [session.name, isEditing]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const commitEdit = useCallback(() => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== session.name) {
      onRename(session.id, trimmed);
    } else {
      setEditValue(session.name);
    }
    setIsEditing(false);
  }, [editValue, session.name, session.id, onRename]);

  const itemForkDisabled = Boolean(forkDisabled) || !session.hasActivity;
  const itemForkHint = !session.hasActivity
    ? t("chat.forkNoAssistant")
    : forkDisabledHint;
  const owned = session.owned !== false;

  const menuItems: MenuProps["items"] = owned
    ? [
        ...folderItems,
        ...(onShare
          ? [
              {
                key: "share",
                label: t("chat.publicShare.action", "分享链接"),
                icon: <Link2 size={14} />,
                onClick: ({
                  domEvent,
                }: {
                  domEvent: { stopPropagation(): void };
                }) => {
                  domEvent.stopPropagation();
                  onShare(session.id);
                },
              },
            ]
          : []),
        ...(shareable
          ? [
              {
                key: "contribute",
                label: session.contributed
                  ? t("chat.uncontribute", "取消共享")
                  : t("chat.contribute", "共享会话"),
                icon: <Share2 size={14} />,
                onClick: (event: { domEvent: { stopPropagation(): void } }) => {
                  event.domEvent.stopPropagation();
                  onContribute(session.id, !session.contributed);
                },
              },
            ]
          : []),
        {
          key: "pin",
          label: session.pinned
            ? t("chat.unpin", "取消置顶")
            : t("chat.pin", "置顶"),
          icon: session.pinned ? <PinOff size={14} /> : <Pin size={14} />,
          onClick: ({ domEvent }) => {
            domEvent.stopPropagation();
            onPin(session.id, !session.pinned);
          },
        },
        {
          key: "fork",
          label: t("chat.fork", "分叉"),
          icon: <GitFork size={14} />,
          disabled: itemForkDisabled,
          title: itemForkDisabled && itemForkHint ? itemForkHint : undefined,
          onClick: ({ domEvent }) => {
            domEvent.stopPropagation();
            onFork(session.id);
          },
        },
        {
          key: "rename",
          label: t("common.rename"),
          icon: <Pencil size={14} />,
          onClick: ({ domEvent }) => {
            domEvent.stopPropagation();
            setIsEditing(true);
          },
        },
        {
          key: "delete",
          label: t("common.delete", "Delete"),
          icon: <Trash2 size={14} />,
          danger: true,
          onClick: ({ domEvent }) => {
            domEvent.stopPropagation();
            confirmDeleteConversation(t, (compact) =>
              onDelete(session.id, compact),
            );
          },
        },
      ]
    : [];

  return (
    <div
      className={cx(
        styles.sessionRow,
        styles.sessionRowCompact,
        isActive && styles.sessionRowActive,
        session.pinned && styles.sessionRowPinned,
      )}
      onClick={() => {
        if (!isEditing) onSelect(session.id);
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !isEditing) onSelect(session.id);
      }}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          className={styles.sessionNameInput}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (isImeComposing(e)) return;
            if (e.key === "Enter") commitEdit();
            if (e.key === "Escape") {
              setEditValue(session.name);
              setIsEditing(false);
            }
          }}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <>
          <span className={styles.sessionRowLead}>
            <SessionWorkStatusIcon status={workStatus} />
          </span>
          <span className={styles.sessionRowTitleGroup}>
            <span className={styles.sessionRowTitle}>{session.name}</span>
            <SessionShareMark
              contributed={session.contributed}
              owned={session.owned}
            />
          </span>
          {session.pinned ? (
            <span
              className={styles.sessionRowPinIndicator}
              title={t("chat.unpin")}
            >
              <Pin size={12} strokeWidth={2} />
            </span>
          ) : null}
          {menuItems && menuItems.length > 0 ? (
            <Dropdown
              menu={{ items: menuItems }}
              trigger={["click"]}
              placement="bottomRight"
            >
              <button
                type="button"
                className={styles.sessionRowMore}
                aria-label={t("common.more", "More")}
                onClick={(e) => e.stopPropagation()}
              >
                <MoreHorizontal size={15} />
              </button>
            </Dropdown>
          ) : null}
        </>
      )}
    </div>
  );
});

export default function MinimalAgentSessionNav({
  agents,
  activeId,
  activeAgentId,
  activeSessions,
  onSelect,
  onDeleteActive,
  onRenameActive,
  onPinActive,
  onFork,
  onShare,
  activeForkDisabled,
  activeForkDisabledHint,
}: MinimalAgentSessionNavProps) {
  const { t } = useTranslation();
  const [byAgent, setByAgent] = useState<Record<string, Session[]>>({});
  const [hasMoreByAgent, setHasMoreByAgent] = useState<Record<string, boolean>>(
    {},
  );
  const [loadingMoreByAgent, setLoadingMoreByAgent] = useState<
    Record<string, boolean>
  >({});
  const limitsRef = useRef<Record<string, number>>({});
  const requestedLimitsRef = useRef<Record<string, number>>({});
  const requestIdsRef = useRef<Record<string, number>>({});
  const loadingMoreRef = useRef<Set<string>>(new Set());
  const rosterRef = useRef("");
  const liveWorkingIds = useSessionWorkIds();
  const [loading, setLoading] = useState(false);
  const agentKey = useMemo(
    () =>
      [...agents]
        .map((a) => a.agent_id)
        .sort()
        .join(","),
    [agents],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const user = useCurrentUser();
  const folders = useProjectFolders(user?.id);
  const [editing, setEditing] = useState<string | null>(null);
  const [folderName, setFolderName] = useState("");
  useEffect(() => {
    function focusSearch(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        searchRef.current?.offsetParent
      ) {
        e.preventDefault();
        searchRef.current.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const searching = !!searchQuery.trim();
  const catalog = useExpertSessionCatalog(
    agents,
    searching || !!folders.active,
  );
  const applyPreview = useCallback(
    (
      agentId: string,
      page: { sessions: Session[]; hasMore: boolean },
      limit: number,
    ) => {
      limitsRef.current[agentId] = limit;
      setByAgent((prev) => ({ ...prev, [agentId]: page.sessions }));
      setHasMoreByAgent((prev) => ({ ...prev, [agentId]: page.hasMore }));
    },
    [],
  );

  const refreshAgentPreview = useCallback(
    async (agentId: string, limit?: number) => {
      if (!agentId) return;
      const pageSize =
        limit ??
        requestedLimitsRef.current[agentId] ??
        storedPreviewLimit(limitsRef.current, agentId);
      const requestId = (requestIdsRef.current[agentId] ?? 0) + 1;
      requestIdsRef.current[agentId] = requestId;
      try {
        const page = await fetchAgentPreview(agentId, pageSize);
        if (requestIdsRef.current[agentId] !== requestId) return;
        if (!rosterRef.current.split(",").includes(agentId)) return;
        applyPreview(agentId, page, pageSize);
      } catch {
        /* keep the previous page; the expand button stays clickable */
      }
    },
    [applyPreview],
  );

  const loadMore = useCallback(
    async (agentId: string) => {
      if (loadingMoreRef.current.has(agentId)) return;
      loadingMoreRef.current.add(agentId);
      const limit =
        storedPreviewLimit(limitsRef.current, agentId) +
        MINIMAL_AGENT_SESSION_PREVIEW;
      requestedLimitsRef.current[agentId] = limit;
      setLoadingMoreByAgent((prev) => ({ ...prev, [agentId]: true }));
      try {
        await refreshAgentPreview(agentId, limit);
      } finally {
        delete requestedLimitsRef.current[agentId];
        loadingMoreRef.current.delete(agentId);
        setLoadingMoreByAgent((prev) => ({ ...prev, [agentId]: false }));
      }
    },
    [refreshAgentPreview],
  );

  // Fetch preview threads for every expert (independent of classic session store).
  // Keep each expert's already-expanded page size across roster refreshes.
  useEffect(() => {
    rosterRef.current = agentKey;
    if (!agentKey) {
      setByAgent({});
      setHasMoreByAgent({});
      setLoading(false);
      return;
    }
    const ids = new Set(agentKey.split(",").filter(Boolean));
    setByAgent((prev) => {
      if (Object.keys(prev).every((id) => ids.has(id))) return prev;
      const next: Record<string, Session[]> = {};
      for (const id of ids) {
        if (prev[id]) next[id] = prev[id];
      }
      return next;
    });
    setHasMoreByAgent((prev) => {
      if (Object.keys(prev).every((id) => ids.has(id))) return prev;
      const next: Record<string, boolean> = {};
      for (const id of ids) {
        if (id in prev) next[id] = prev[id];
      }
      return next;
    });
    let cancelled = false;
    setLoading(true);
    void (async () => {
      await Promise.all([...ids].map((id) => refreshAgentPreview(id)));
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [agentKey, refreshAgentPreview]);

  // Keep the active expert aligned with the live session store.
  // Skip empty lists — a host that passes [] must not wipe fetched previews
  // when the user selects a session. Merge instead of replacing so an
  // expanded page is not clipped back to the live first page.
  useEffect(() => {
    if (!activeAgentId || activeSessions.length === 0) return;
    const agentId = activeAgentId;
    setByAgent((prev) => {
      const limit = storedPreviewLimit(limitsRef.current, agentId);
      const merged = new Map(
        (prev[agentId] ?? []).map((session) => [session.id, session]),
      );
      for (const session of activeSessions) merged.set(session.id, session);
      return {
        ...prev,
        [agentId]: sortSessions([...merged.values()]).slice(0, limit),
      };
    });
  }, [activeAgentId, activeSessions]);

  useEffect(() => {
    return onSessionEvent((event) => {
      if (event.kind === "sessionDeleted") {
        const { sessionId } = event;
        setByAgent((prev) => {
          const next: Record<string, Session[]> = {};
          for (const [aid, list] of Object.entries(prev)) {
            next[aid] = list.filter((s) => s.id !== sessionId);
          }
          return next;
        });
        return;
      }
      const target = event.agentId || activeAgentId;
      if (target) void refreshAgentPreview(target);
    });
  }, [activeAgentId, refreshAgentPreview]);

  const patchLocal = useCallback(
    (agentId: string, updater: (prev: Session[]) => Session[]) => {
      setByAgent((prev) => ({
        ...prev,
        [agentId]: sortSessions(updater(prev[agentId] ?? [])).slice(
          0,
          storedPreviewLimit(limitsRef.current, agentId),
        ),
      }));
      catalog.patch(agentId, updater);
    },
    [catalog.patch],
  );

  const handleDelete = useCallback(
    async (agentId: string, sessionId: string, compact: boolean) => {
      if (agentId === activeAgentId) {
        const deleted = await onDeleteActive(sessionId, compact);
        if (deleted !== true) return deleted;
        patchLocal(agentId, (prev) => prev.filter((s) => s.id !== sessionId));
        return true;
      }
      const deleted = await deleteConversation(agentId, sessionId, compact, t);
      if (deleted !== true) return deleted;
      patchLocal(agentId, (prev) => prev.filter((s) => s.id !== sessionId));
      return true;
    },
    [activeAgentId, onDeleteActive, patchLocal, t],
  );

  const handleRename = useCallback(
    (agentId: string, sessionId: string, name: string) => {
      const next = formatThreadTitle(name) || name.trim();
      if (!next) return;
      if (agentId === activeAgentId) {
        onRenameActive(sessionId, next);
      } else {
        void octopThreadsApi.rename(agentId, sessionId, next).catch(() => {});
      }
      patchLocal(agentId, (prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, name: next } : s)),
      );
    },
    [activeAgentId, onRenameActive, patchLocal],
  );

  const handlePin = useCallback(
    (agentId: string, sessionId: string, pinned: boolean) => {
      if (agentId === activeAgentId) {
        onPinActive(sessionId, pinned);
      } else {
        void octopThreadsApi
          .patch(agentId, sessionId, { pinned })
          .catch(() => {});
      }
      patchLocal(agentId, (prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, pinned } : s)),
      );
    },
    [activeAgentId, onPinActive, patchLocal],
  );

  const handleContribute = useCallback(
    (agentId: string, sessionId: string, contributed: boolean) => {
      void saveSessionShared(
        agentId,
        sessionId,
        contributed,
        () => {
          patchLocal(agentId, (prev) =>
            prev.map((session) =>
              session.id === sessionId ? { ...session, contributed } : session,
            ),
          );
        },
        t("chat.shareFailed", "没能改共享状态，请再试一次"),
      );
    },
    [patchLocal, t],
  );

  const all = agents.flatMap((agent) => {
    const id = agent.agent_id;
    const merged = new Map<string, Session>();
    for (const session of [
      ...(searching || folders.active ? catalog.byAgent[id] ?? [] : []),
      ...(byAgent[id] ?? []),
    ])
      merged.set(session.id, session);
    return [...merged.values()]
      .filter(
        (session) => !searching || matchesNavQuery(session.name, searchQuery),
      )
      .map((session) => ({ ...session, origin: agent }));
  });
  const ordered = sortSessions(all) as typeof all;
  const renderGroup = (group: string) => {
    const rows = ordered.filter((session) =>
      folders.includes(session.origin.agent_id, session.id, group),
    );
    if (!rows.length)
      return (
        <div className={styles.minimalAgentEmpty}>
          {loading || catalog.loading
            ? "加载中…"
            : searching
            ? "没有匹配的对话"
            : "暂无对话"}
        </div>
      );
    return rows.map((session) => {
      const agent = session.origin;
      return (
        <PreviewSessionRow
          folderItems={[
            {
              key: "move",
              label: "移动到",
              children: [{ id: "", name: "最近对话" }, ...folders.projects]
                .filter((p) => p.id !== group)
                .map((p) => ({
                  key: "move-" + p.id,
                  label: p.name,
                  onClick: () => folders.move(agent.agent_id, session.id, p.id),
                })),
            },
            {
              key: "archive",
              label: group === "archive" ? "恢复到最近对话" : "归档",
              onClick: () =>
                folders.move(
                  agent.agent_id,
                  session.id,
                  group === "archive" ? "" : "archive",
                ),
            },
          ]}
          key={JSON.stringify([agent.agent_id, session.id])}
          session={session}
          isActive={agent.agent_id === activeAgentId && session.id === activeId}
          workStatus={resolveSessionWorkStatus(session, liveWorkingIds)}
          onSelect={(id) => onSelect(id, agent.agent_id)}
          onDelete={(id, compact) => handleDelete(agent.agent_id, id, compact)}
          onRename={(id, name) => handleRename(agent.agent_id, id, name)}
          onPin={(id, pinned) => handlePin(agent.agent_id, id, pinned)}
          onContribute={(id, contributed) =>
            handleContribute(agent.agent_id, id, contributed)
          }
          shareable={Boolean(agent.is_shared)}
          onShare={onShare ? (id) => onShare(id, agent.agent_id) : undefined}
          onFork={(id) => onFork(id, agent.agent_id)}
          forkDisabled={
            agent.agent_id === activeAgentId && session.id === activeId
              ? activeForkDisabled
              : undefined
          }
          forkDisabledHint={
            agent.agent_id === activeAgentId && session.id === activeId
              ? activeForkDisabledHint
              : undefined
          }
        />
      );
    });
  };
  const more = agents.filter((a) => hasMoreByAgent[a.agent_id]);
  return (
    <div className={styles.projectHistory}>
      <div className={styles.sessionSearchWrap}>
        <Search
          size={14}
          className={styles.sessionSearchIcon}
          strokeWidth={2}
        />
        <input
          ref={searchRef}
          type="search"
          className={styles.sessionSearchInput}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索对话   Ctrl K"
          aria-label={t("chat.searchSessions", "搜索会话")}
        />
      </div>

      <div className={styles.folderLabel}>
        项目
        <Button
          type="text"
          size="small"
          aria-label="新建项目"
          title="新建项目"
          onClick={() => {
            setEditing("");
            setFolderName("");
          }}
        >
          ＋
        </Button>
        <Button
          type="text"
          size="small"
          title="管理归档"
          aria-label="管理归档"
          onClick={() => folders.select("archive")}
        >
          •••
        </Button>
      </div>
      {folders.projects.map((project) => (
        <div key={project.id}>
          <div className={styles.folderRow}>
            <button
              type="button"
              aria-expanded={folders.active === project.id}
              onClick={() =>
                folders.select(folders.active === project.id ? "" : project.id)
              }
            >
              <ChevronRight size={14} />
              {project.pinned && <Pin size={12} />}
              <span>{project.name}</span>
            </button>
            {folders.active === project.id && (
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    {
                      key: "pin",
                      label: project.pinned ? "取消置顶" : "置顶",
                      onClick: folders.pin,
                    },
                    {
                      key: "rename",
                      label: "重命名",
                      onClick: () => {
                        setEditing(folders.active);
                        setFolderName(folders.current?.name || "");
                      },
                    },
                    {
                      key: "archive",
                      label: "归档项目",
                      onClick: () => folders.remove(true),
                    },
                    {
                      key: "delete",
                      danger: true,
                      label: "删除项目",
                      onClick: () =>
                        Modal.confirm({
                          title: "删除项目？对话将移回最近对话。",
                          onOk: () => folders.remove(false),
                        }),
                    },
                  ],
                }}
              >
                <Button size="small" type="text" aria-label="项目操作">
                  •••
                </Button>
              </Dropdown>
            )}
          </div>
          {(folders.active === project.id || searching) &&
            renderGroup(project.id)}
        </div>
      ))}
      <Modal
        open={folders.active === "archive"}
        onCancel={() => folders.select("")}
        footer={null}
        title="管理归档"
      >
        {folders.active === "archive" && folders.archived.length > 0 && (
          <Dropdown
            trigger={["click"]}
            menu={{
              items: folders.archived.map((p) => ({
                key: p.id,
                label: "恢复：" + p.name,
                onClick: () => folders.restore(p.id),
              })),
            }}
          >
            <Button size="small" type="text">
              恢复项目
            </Button>
          </Dropdown>
        )}

        {renderGroup("archive")}
      </Modal>
      <Modal
        title={editing ? "重命名项目" : "新建项目"}
        open={editing !== null}
        onCancel={() => setEditing(null)}
        onOk={() => {
          if (
            !folderName.trim() ||
            [...folders.projects, ...folders.archived].some(
              (p) => p.name === folderName.trim() && p.id !== editing,
            )
          ) {
            message.warning("请输入不重复的项目名称");
            return;
          }
          folders.save(editing || "", folderName.trim());
          setEditing(null);
        }}
      >
        <Input
          maxLength={60}
          value={folderName}
          placeholder="项目名称"
          onChange={(e) => setFolderName(e.target.value)}
        />
      </Modal>

      <div className={styles.folderLabel}>最近对话</div>
      {renderGroup("")}
      {!searching && more.length > 0 && (
        <button
          type="button"
          className={styles.sessionLoadMore}
          disabled={more.some((a) => loadingMoreByAgent[a.agent_id])}
          onClick={() => more.forEach((a) => void loadMore(a.agent_id))}
        >
          {t("chat.expandMore", "展开更多")}
        </button>
      )}
    </div>
  );
}
