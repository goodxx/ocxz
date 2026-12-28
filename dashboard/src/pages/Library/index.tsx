import { useEffect, useRef, useState } from "react";
import { App, Button, Dropdown, Input, Modal, Empty, Spin } from "antd";
import {
  Search,
  Plus,
  Folder,
  FolderOpen,
  FileText,
  Ellipsis,
  ChevronRight,
  FolderPlus,
  Upload,
} from "lucide-react";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useProjectFolders } from "../Chat/hooks/useProjectFolders";
import s from "./index.module.less";

type Item = {
  id: string;
  name: string;
  parent: string;
  space: string;
  size?: number;
  project?: boolean;
};
const spaces = ["个人", "团队", "小筑"];
function openStore(uid: number) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("xiaozhu-materials-" + uid, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("items", { keyPath: "id" });
      req.result.createObjectStore("files");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export default function Library() {
  const user = useCurrentUser();
  return user ? <Space key={user.id} uid={user.id} /> : <Spin />;
}
function Space({ uid }: { uid: number }) {
  const { message, modal } = App.useApp();
  const { projects } = useProjectFolders(uid);
  const [space, select] = useState("个人"),
    [query, search] = useState(""),
    [items, set] = useState<Item[]>([]);
  const [expanded, expand] = useState<string[]>([]);
  const [edit, dialog] = useState<Item | null>(null),
    [name, type] = useState("");
  const [ready, enable] = useState(false),
    [failed, fail] = useState(false);
  const db = useRef<IDBDatabase | null>(null),
    input = useRef<HTMLInputElement>(null),
    target = useRef("");
  const [preview, show] = useState<{
    url: string;
    name: string;
    image: boolean;
  } | null>(null);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  useEffect(() => {
    let alive = true;
    openStore(uid)
      .then((conn) => {
        if (!alive) {
          conn.close();
          return;
        }
        db.current = conn;
        const r = conn.transaction("items").objectStore("items").getAll();
        r.onsuccess = () => {
          set(r.result);
          enable(true);
        };
        r.onerror = () => fail(true);
      })
      .catch(() => fail(true));
    return () => {
      alive = false;
      db.current?.close();
    };
  }, [uid]);
  const rows = items.filter((x) => x.space === space);
  if (space === "个人")
    for (const p of projects)
      rows.push({
        id: "project:" + p.id,
        name: p.name,
        parent: "",
        space,
        project: true,
      });
  const ids = new Set(rows.map((x) => x.id));
  const children = (id: string) =>
    rows
      .filter((x) => (ids.has(x.parent) ? x.parent : "") === id)
      .sort(
        (a, b) =>
          Number(a.size !== undefined) - Number(b.size !== undefined) ||
          a.name.localeCompare(b.name, "zh"),
      );
  function write(batch: Item[], files?: File[], remove = false) {
    const tx = db.current!.transaction(["items", "files"], "readwrite");
    const meta = tx.objectStore("items"),
      data = tx.objectStore("files");
    batch.forEach((x, i) => {
      if (remove) {
        meta.delete(x.id);
        data.delete(x.id);
      } else {
        meta.put(x);
        if (files) data.put(files[i], x.id);
      }
    });
    tx.onabort = () => message.error("保存失败，请检查本机可用空间");
    tx.oncomplete = () => {
      set((old) => [
        ...old.filter((x) => !batch.some((y) => y.id === x.id)),
        ...(remove ? [] : batch),
      ]);
      if (!remove)
        expand((old) => [...new Set([...old, ...batch.map((x) => x.parent)])]);
      if (files) message.success("已保存 " + files.length + " 个文件至本机");
    };
  }
  function pick(parent = "") {
    target.current = parent;
    input.current?.click();
  }
  function create(parent = "") {
    dialog({ name: "", parent, space, id: "" });
    type("");
  }
  function read(x: Item, download = false) {
    const req = db.current!.transaction("files").objectStore("files").get(x.id);
    req.onerror = () => message.error("无法读取文件");
    req.onsuccess = () => {
      const file = req.result as File;
      if (!file) return message.error("文件不存在");
      const url = URL.createObjectURL(file);
      const image = /^image\/(png|jpeg|gif|webp|bmp)$/.test(file.type);
      if (!download && (image || file.type === "application/pdf"))
        show({ url, name: x.name, image });
      else {
        const a = document.createElement("a");
        a.href = url;
        a.download = x.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    };
  }
  function toggle(id: string) {
    expand((old) =>
      old.includes(id) ? old.filter((i) => i !== id) : [...old, id],
    );
  }
  const q = query.trim().toLowerCase();
  function tree(parent = "", depth = 0): React.ReactNode[] {
    return children(parent).flatMap<React.ReactNode>((x) => {
      const folder = x.size === undefined,
        open = expanded.includes(x.id) || !!q;
      const nested = folder && open ? tree(x.id, depth + 1) : [];
      if (q && !x.name.toLowerCase().includes(q) && !nested.length) return [];
      const Icon = folder ? (open ? FolderOpen : Folder) : FileText;
      return [
        <div
          key={x.id}
          className={s.row}
          style={{ paddingLeft: Math.min(depth, 6) * 26 }}
        >
          <button
            className={s.name}
            onClick={() => (folder ? toggle(x.id) : read(x))}
            title={x.name}
          >
            {folder ? (
              <ChevronRight
                size={14}
                style={{ transform: open ? "rotate(90deg)" : "" }}
              />
            ) : (
              <i />
            )}
            <Icon size={20} />
            <span>{x.name}</span>
          </button>
          <span>
            {x.size !== undefined &&
              (x.size < 1024
                ? x.size + " B"
                : x.size < 1048576
                ? (x.size / 1024).toFixed(1) + " KB"
                : (x.size / 1048576).toFixed(1) + " MB")}
          </span>
          <span>{!folder && "未索引"}</span>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                ...(folder
                  ? [
                      {
                        key: "upload",
                        label: "上传文件",
                        onClick: () => pick(x.id),
                      },
                      {
                        key: "folder",
                        label: "新建子文件夹",
                        onClick: () => create(x.id),
                      },
                    ]
                  : [
                      {
                        key: "save",
                        label: "下载",
                        onClick: () => read(x, true),
                      },
                    ]),
                ...(!x.project
                  ? [
                      {
                        key: "rename",
                        label: "重命名",
                        onClick: () => {
                          dialog(x);
                          type(x.name);
                        },
                      },
                      {
                        key: "delete",
                        danger: true,
                        label: "删除",
                        disabled: children(x.id).length > 0,
                        onClick: () =>
                          modal.confirm({
                            title: "删除“" + x.name + "”？",
                            content: "仅删除资料库中的本机副本，无法恢复。",
                            okText: "删除",
                            cancelText: "取消",
                            onOk: () => write([x], undefined, true),
                          }),
                      },
                    ]
                  : []),
              ],
            }}
          >
            <Button
              type="text"
              aria-label={x.name + "的更多操作"}
              icon={<Ellipsis size={19} />}
            />
          </Dropdown>
        </div>,
        ...nested,
      ];
    });
  }
  const list = tree();
  return (
    <section
      className={s.page}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (ready) upload(Array.from(e.dataTransfer.files), "");
      }}
    >
      <h1>资料库</h1>
      <div className={s.body}>
        <div className={s.bar}>
          {spaces.map((v) => (
            <button
              key={v}
              aria-pressed={space === v}
              onClick={() => {
                select(v);
                search("");
              }}
            >
              {v}
            </button>
          ))}
          <Input
            allowClear
            placeholder="搜索资料库"
            value={query}
            onChange={(e) => search(e.target.value)}
            prefix={<Search size={18} />}
          />
          <Dropdown
            disabled={!ready}
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "folder",
                  label: "新建文件夹",
                  icon: <FolderPlus size={16} />,
                  onClick: () => create(),
                },
                {
                  key: "upload",
                  label: "上传文件",
                  icon: <Upload size={16} />,
                  onClick: () => pick(),
                },
              ],
            }}
          >
            <Button type="primary">
              新建 <Plus size={15} />
            </Button>
          </Dropdown>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            upload(Array.from(e.target.files || []), target.current);
            e.target.value = "";
          }}
        />
        <p>
          {space === "团队"
            ? "团队资料仅保存在本机，尚未共享给其他成员。"
            : space === "小筑"
            ? "在这里整理小筑生成的文件，需手动添加。"
            : "文件保存在本机，可拖入多个文件，或通过文件夹右侧菜单上传。"}
        </p>
        {failed ? (
          "本机资料库打开失败，请检查存储权限。"
        ) : !ready ? (
          <Spin />
        ) : list.length ? (
          list
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={q ? "未找到匹配的资料" : "还没有资料"}
          >
            {!q && <Button onClick={() => pick()}>上传文件</Button>}
          </Empty>
        )}
      </div>
      <Modal
        title={edit?.id ? "重命名" : "新建文件夹"}
        open={!!edit}
        onCancel={() => dialog(null)}
        onOk={save}
        okText="保存"
        cancelText="取消"
      >
        <Input
          placeholder="输入名称"
          value={name}
          maxLength={180}
          onChange={(e) => type(e.target.value)}
          onPressEnter={save}
        />
      </Modal>
      <Modal
        width={850}
        title={preview?.name}
        open={!!preview}
        onCancel={() => show(null)}
        footer={null}
      >
        {preview &&
          (preview.image ? (
            <img
              style={{ maxWidth: "100%" }}
              src={preview.url}
              alt={preview.name}
            />
          ) : (
            <iframe
              title={preview.name}
              src={preview.url}
              style={{ width: "100%", height: "70vh", border: 0 }}
            />
          ))}
      </Modal>
    </section>
  );
  function upload(files: File[], parent: string) {
    if (!files.length) return;
    search("");
    write(
      files.map((f) => ({
        id: crypto.randomUUID(),
        space,
        parent,
        name: f.name,
        size: f.size,
      })),
      files,
    );
  }
  function save() {
    if (!edit || !name.trim()) return;
    if (
      children(edit.parent).some(
        (x) => x.id !== edit.id && x.name === name.trim(),
      )
    )
      return message.warning("已有同名资料");
    write([{ ...edit, name: name.trim(), id: edit.id || crypto.randomUUID() }]);
    dialog(null);
    search("");
  }
}
