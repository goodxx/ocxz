import { useState, useRef, useEffect } from "react";
import { App, Button, Modal, Tag, Input, Spin } from "antd";
import { Files, Undo2, Download } from "lucide-react";
import { requestBlob, requestUpload } from "../../api/request";
import { saveBlobAsFile } from "../../utils/saveBlobAsFile";
import css from "./Batch.module.less";

type Box = [number, number, number, number];
type Page = {
  image: string;
  width: number;
  height: number;
  lines: { text: string; box: Box; hide: boolean }[];
  marks: Box[];
  ok: boolean;
};
type Job = { name: string; pages: Page[]; error?: string };
const accept = ".png,.jpg,.jpeg,.webp,.bmp,.pdf,.docx,.txt";
const overlap = (a: Box, b: Box) =>
  a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
export function clean(p: Page) {
  return (
    p.lines
      .map((l) =>
        p.marks.some((b) => overlap(l.box, b)) ? "[已遮盖]" : l.text,
      )
      .join("\n") || "[无可识别文字，请检查图片]"
  );
}
async function flatten(p: Page) {
  const img = new Image();
  img.src = "data:image/jpeg;base64," + p.image;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = p.width;
  canvas.height = p.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  ctx.fillStyle = "#000";
  for (const [x, y, r, b] of p.marks) ctx.fillRect(x, y, r - x, b - y);
  return canvas.toDataURL("image/png").split(",")[1];
}

export default function Batch({
  apply,
}: {
  apply: (source: string, text: string) => void;
}) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState("");
  const [exporting, setExporting] = useState(false);
  const [rect, setRect] = useState<Box | null>(null);
  const start = useRef<[number, number] | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const stop = useRef(false);
  const busy = useRef(false);
  const { message } = App.useApp();
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  const job = jobs[current],
    page = job?.pages[index];
  const all = jobs.flatMap((j) => j.pages);
  const pending = all.filter((p) => !p.ok).length;
  const review = jobs.flatMap((j, i) => j.pages.map((p, k) => ({ i, k, p })));
  function select(i: number, k = 0) {
    setCurrent(i);
    setIndex(k);
    setRect(null);
    start.current = null;
  }
  function patch(delta: Partial<Page>) {
    setJobs((old) =>
      old.map((j, i) =>
        i !== current
          ? j
          : {
              ...j,
              pages: j.pages.map((p, k) =>
                k === index ? { ...p, ...delta } : p,
              ),
            },
      ),
    );
  }
  async function add(files: File[]) {
    if (!files.length || busy.current || exporting) return;
    if (files.length + jobs.length > 30)
      return message.warning("每批最多 30 个文件，请分批处理");
    setOpen(true);
    busy.current = true;
    stop.current = false;
    let total = all.length;
    for (const [i, f] of files.entries()) {
      if (stop.current) break;
      setProgress(
        "正在处理 " + (i + 1) + " / " + files.length + " · " + f.name,
      );
      try {
        if (f.size > 20000000) throw Error("超过 20 MB");
        if (!accept.split(",").some((x) => f.name.toLowerCase().endsWith(x)))
          throw Error("不支持此格式，请转为 DOCX 或 PDF");
        const form = new FormData();
        form.append("file", f);
        const pages = await requestUpload<Page[]>("/lawyers/extract", form);
        if (total + pages.length > 60)
          throw Error("本批已达到 60 页限制，请另开一批");
        total += pages.length;
        setJobs((old) => [
          ...old,
          {
            name: f.name,
            pages: pages.map((p) => ({
              ...p,
              ok: false,
              marks: p.lines.filter((l) => l.hide).map((l) => l.box),
            })),
          },
        ]);
      } catch (e) {
        setJobs((old) => [
          ...old,
          {
            name: f.name,
            pages: [],
            error: e instanceof Error ? e.message : "提取失败，请重试",
          },
        ]);
      }
    }
    setProgress("");
    busy.current = false;
  }
  const drop = (
    <button
      type="button"
      className={css.drop}
      disabled={!!progress || exporting}
      onClick={() => picker.current?.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void add(Array.from(e.dataTransfer.files));
      }}
    >
      <Files size={19} />
      拖入多份材料，或点击选择文件
      <small>
        图片、PDF、DOCX、TXT · 单份 20 MB / 20 页 · 每批 30 份 / 60 页
      </small>
    </button>
  );
  async function download() {
    if (!job || exporting) return;
    setExporting(true);
    try {
      const images: string[] = [];
      for (const p of job.pages) images.push(await flatten(p));
      const blob = await requestBlob("/lawyers/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      });
      await saveBlobAsFile(blob, "脱敏材料-" + (current + 1) + ".pdf");
    } catch {
      message.error("导出失败，请检查本地服务或减少页数");
    } finally {
      setExporting(false);
    }
  }
  const point = (e: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const b = e.currentTarget.getBoundingClientRect();
    return [
      Math.round(
        page.width * Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)),
      ),
      Math.round(
        page.height * Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)),
      ),
    ];
  };
  const box = (e: React.PointerEvent<HTMLDivElement>): Box => {
    const [x, y] = start.current!,
      [r, b] = point(e);
    return [Math.min(x, r), Math.min(y, b), Math.max(x, r), Math.max(y, b)];
  };
  return (
    <>
      <input
        ref={picker}
        hidden
        multiple
        type="file"
        accept={accept}
        onChange={(e) => {
          void add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {drop}
      {jobs.length > 0 && (
        <Button onClick={() => setOpen(true)}>
          继续检查 {jobs.length} 份材料 · {pending} 页待确认
        </Button>
      )}
      <Modal
        open={open}
        width={1100}
        style={{ top: 18 }}
        title="批量提取与脱敏"
        maskClosable={false}
        onCancel={() => setOpen(false)}
        footer={
          <div className={css.bar}>
            <span>
              已核对 {all.length - pending} / {all.length} 页 · 失败{" "}
              {jobs.filter((j) => j.error).length} 份
            </span>
            <Button onClick={() => setOpen(false)}>返回档案</Button>
            <Button
              type="primary"
              disabled={
                !!progress ||
                !all.length ||
                !!pending ||
                jobs.some((j) => j.error) ||
                exporting
              }
              onClick={() => {
                const text = review
                  .map(
                    ({ i, k, p }) =>
                      "【材料 " +
                      (i + 1) +
                      " · 第 " +
                      (k + 1) +
                      " 页】\n" +
                      clean(p),
                  )
                  .join("\n\n");
                apply(
                  "批量材料（" +
                    jobs.length +
                    " 份，共 " +
                    all.length +
                    " 页）",
                  text,
                );
                setOpen(false);
              }}
            >
              汇总脱敏摘录
            </Button>
          </div>
        }
      >
        {drop}
        {progress && (
          <div className={css.bar}>
            <Spin size="small" />
            {progress}
            <Button
              onClick={() => {
                stop.current = true;
              }}
            >
              当前文件后停止
            </Button>
          </div>
        )}
        <div className={css.layout}>
          <aside>
            {jobs.map((j, i) => (
              <button
                key={i}
                aria-pressed={current === i}
                onClick={() => select(i)}
              >
                {i + 1}. {j.name}
                <small>
                  {j.error
                    ? "处理失败"
                    : j.pages.filter((p) => p.ok).length +
                      " / " +
                      j.pages.length +
                      " 页已核对"}
                </small>
              </button>
            ))}
            {job && (
              <Button
                danger
                type="text"
                disabled={!!progress || exporting}
                onClick={() => {
                  setJobs((old) => old.filter((_, i) => i !== current));
                  select(0);
                }}
              >
                移除此文件
              </Button>
            )}
          </aside>
          <div>
            {job?.error && <p>{job.error}。请移除后重新添加。</p>}
            {page && (
              <>
                <div className={css.bar}>
                  <Button
                    disabled={!index}
                    onClick={() => select(current, index - 1)}
                  >
                    上一页
                  </Button>
                  {index + 1} / {job.pages.length}
                  <Button
                    disabled={index + 1 === job.pages.length}
                    onClick={() => select(current, index + 1)}
                  >
                    下一页
                  </Button>
                  <Button
                    icon={<Undo2 size={15} />}
                    disabled={!page.marks.length || exporting}
                    onClick={() =>
                      patch({ marks: page.marks.slice(0, -1), ok: false })
                    }
                  >
                    撤销遮盖
                  </Button>
                  <Button
                    icon={<Download size={15} />}
                    loading={exporting}
                    disabled={job.pages.some((p) => !p.ok)}
                    onClick={download}
                  >
                    导出本份 PDF
                  </Button>
                </div>
                <div className={css.scroll}>
                  <div
                    className={css.paper}
                    onPointerDown={(e) => {
                      if (exporting || e.button !== 0) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      start.current = point(e);
                    }}
                    onPointerMove={(e) => {
                      if (start.current) setRect(box(e));
                    }}
                    onPointerCancel={() => {
                      start.current = null;
                      setRect(null);
                    }}
                    onPointerUp={(e) => {
                      if (!start.current) return;
                      const b = box(e);
                      if (b[2] - b[0] > 2 && b[3] - b[1] > 2)
                        patch({ marks: [...page.marks, b], ok: false });
                      start.current = null;
                      setRect(null);
                    }}
                  >
                    <img
                      draggable={false}
                      src={"data:image/jpeg;base64," + page.image}
                      alt="待核对页面"
                    />
                    {[...page.marks, ...(rect ? [rect] : [])].map(
                      ([x, y, r, b], k) => (
                        <i
                          key={k}
                          style={{
                            left: (x / page.width) * 100 + "%",
                            top: (y / page.height) * 100 + "%",
                            width: ((r - x) / page.width) * 100 + "%",
                            height: ((b - y) / page.height) * 100 + "%",
                          }}
                        />
                      ),
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          <aside>
            {page && (
              <>
                <Tag color={page.ok ? "green" : "gold"}>
                  {page.ok ? "已核对" : "待人工核对"} · {page.marks.length}{" "}
                  处遮盖
                </Tag>
                <p>
                  在页面拖框补遮。请检查姓名、号码、印章、头像、二维码等。自动识别可能遗漏，遮盖区域涉及的整行文字将从摘录移除。
                </p>
                <b>脱敏摘录预览</b>
                <Input.TextArea readOnly rows={6} value={clean(page)} />
                <Button
                  block
                  type="primary"
                  onClick={() => {
                    patch({ ok: true });
                    const next = review.find(
                      (r) => !r.p.ok && (r.i !== current || r.k !== index),
                    );
                    if (next) select(next.i, next.k);
                  }}
                >
                  确认本页并继续
                </Button>
              </>
            )}
            <p>
              Word 仅提取正文、表格及内嵌图片，重新排版。需保留原版式请先转
              PDF。保存档案只保留摘录，请提前导出脱敏副本。
            </p>
          </aside>
        </div>
      </Modal>
    </>
  );
}
