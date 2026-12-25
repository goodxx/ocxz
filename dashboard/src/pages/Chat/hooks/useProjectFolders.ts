import { useState } from "react";
import { message } from "antd";
type Project = {
  id: string;
  name: string;
  pinned: boolean;
  archived?: boolean;
};
type Index = { projects: Project[]; links: Record<string, string> };
function load(key: string): Index {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");
    if (Array.isArray(data?.projects) && data.links) return data;
  } catch {
    /* unavailable storage */
  }
  return { projects: [], links: {} };
}
export function useProjectFolders(userId?: number) {
  const key = "xiaozhu:projects:v1:" + userId;
  const [state, setState] = useState(() => ({
    key,
    index: load(key),
    active: "",
  }));
  const { index, active } = state;
  if (state.key !== key) setState({ key, index: load(key), active: "" });
  const projects = index.projects.filter((p) => !p.archived);
  const current = projects.find((p) => p.id === active);
  function commit(next: Index, selected = active) {
    if (userId == null) return;
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setState({ key, index: next, active: selected });
    } catch {
      message.error("无法保存本机项目分类");
    }
  }
  function save(id: string, name: string) {
    const newId = id || crypto.randomUUID();
    commit(
      {
        ...index,
        projects: id
          ? index.projects.map((p) => (p.id === id ? { ...p, name } : p))
          : [...index.projects, { id: newId, name, pinned: false }],
      },
      newId,
    );
  }
  function pin() {
    if (!current) return;
    const rest = index.projects.filter((p) => p.id !== active);
    commit({
      ...index,
      projects: [{ ...current, pinned: !current.pinned }, ...rest].sort(
        (a, b) => Number(b.pinned) - Number(a.pinned),
      ),
    });
  }
  function remove(archive: boolean) {
    if (archive) {
      commit(
        {
          ...index,
          projects: index.projects.map((p) =>
            p.id === active ? { ...p, archived: true } : p,
          ),
        },
        "archive",
      );
      return;
    }
    const links = Object.fromEntries(
      Object.entries(index.links).filter(([, v]) => v !== active),
    );
    commit(
      { projects: index.projects.filter((p) => p.id !== active), links },
      "",
    );
  }
  const archived = index.projects.filter((p) => p.archived);
  function restore(id: string) {
    commit(
      {
        ...index,
        projects: index.projects.map((p) =>
          p.id === id ? { ...p, archived: false } : p,
        ),
      },
      id,
    );
  }
  function move(agent: string, id: string, destination: string) {
    const links = { ...index.links },
      k = JSON.stringify([agent, id]);
    if (destination) links[k] = destination;
    else delete links[k];
    commit({ ...index, links });
  }
  return {
    projects,
    archived,
    restore,
    current,
    active,
    save,
    pin,
    remove,
    move,
    select: (value: string) => setState({ ...state, active: value }),
    includes: (agent: string, id: string, group = active) => {
      const folder = index.links[JSON.stringify([agent, id])] || "";
      return (
        folder === group ||
        (group === "archive" && archived.some((p) => p.id === folder))
      );
    },
  };
}
