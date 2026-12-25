import Batch from "./Batch";
import { useEffect, useState } from "react";
import {
  Alert,
  App,
  Button,
  Checkbox,
  Empty,
  Input,
  Modal,
  Segmented,
  Spin,
  Tag,
} from "antd";
import {
  Plus,
  Search,
  ContactRound,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { request } from "../../api/request";
import styles from "./index.module.less";

const blank = {
  id: null as string | null,
  revision: 0,
  name: "",
  firm: "",
  areas: "",
  bio: "",
  source: "",
  excerpt: "",
  reviewed: false,
  verified: false,
};
type Profile = typeof blank;
const stage = (p: Profile) =>
  p.verified ? "已核验" : p.reviewed ? "待核验" : "待补资料";
const mask = (s: string) =>
  s
    .replace(/(?<!\d)\d{17}[\dXx](?!\d)/g, "[证件号]")
    .replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, "[手机号]")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[邮箱]");

export default function Lawyers() {
  const { message, modal } = App.useApp();
  const [rows, setRows] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState("GEO 网页");
  const [filter, setFilter] = useState("全部");
  const load = () => {
    setLoading(true);
    setError(false);
    request<Profile[]>("/lawyers")
      .then(setRows)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);
  const list = rows.filter(
    (p) =>
      (filter === "全部" || filter === stage(p)) &&
      [p.name, p.firm, p.areas].join(" ").includes(q.trim()),
  );
  const current = list.find((p) => p.id === id) ?? list[0];
  const edit = (patch: Partial<Profile>) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            ...patch,
            verified: false,
            ...("excerpt" in patch || "source" in patch
              ? { reviewed: false }
              : {}),
          }
        : null,
    );
  const save = async () => {
    if (!draft || saving) return;
    if (!draft.name.trim()) return message.warning("请填写律师姓名");
    if (draft.excerpt.trim() && !draft.reviewed)
      return message.warning("请先检查摘录并确认脱敏");
    if (draft.reviewed && (!draft.source.trim() || !draft.excerpt.trim()))
      return message.warning("请补充来源及摘录");
    if (
      draft.verified &&
      (!draft.firm.trim() || !draft.areas.trim() || !draft.bio.trim())
    )
      return message.warning("请完整填写律所、业务领域和简介");
    setSaving(true);
    try {
      const p = await request<Profile>("/lawyers", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      setRows((old) => [p, ...old.filter((x) => x.id !== p.id)]);
      setId(p.id);
      setQ("");
      setFilter("全部");
      setDraft(null);
      message.success("档案已保存");
    } catch (e) {
      message.error(e instanceof Error ? e.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className={styles.page}>
      <header>
        <div>
          <h1>律师工作台</h1>
          <p>维护律师数字资产，生成网页与名片预览</p>
        </div>
        <Button
          type="primary"
          icon={<Plus size={16} />}
          onClick={() => setDraft({ ...blank })}
          disabled={loading || error}
        >
          新建档案
        </Button>
      </header>
      {loading ? (
        <Spin />
      ) : error ? (
        <Alert
          type="error"
          message="档案加载失败"
          action={<Button onClick={load}>重试</Button>}
        />
      ) : (
        <>
          <div className={styles.stats}>
            {["全部", "待补资料", "待核验", "已核验"].map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f === "全部" ? "全部档案" : f}
                <strong>
                  {rows.filter((p) => f === "全部" || stage(p) === f).length}
                </strong>
              </button>
            ))}
          </div>
          <div className={styles.grid}>
            <section>
              <h2>律师档案</h2>
              <Input
                allowClear
                prefix={<Search size={15} />}
                placeholder="姓名、律所或领域"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {list.map((p) => (
                <button
                  className={styles.row}
                  key={p.id}
                  aria-pressed={p.id === current?.id}
                  onClick={() => setId(p.id)}
                >
                  <Tag color={p.verified ? "green" : "default"}>{stage(p)}</Tag>
                  <b>{p.name}</b>
                  <p>{p.firm || "待补充律所"}</p>
                </button>
              ))}
              {!list.length && (
                <p>{rows.length ? "没有匹配的档案" : "还没有律师档案"}</p>
              )}
            </section>
            <section>
              {!current ? (
                <Empty
                  style={{ margin: "70px auto" }}
                  description={
                    rows.length ? "请调整筛选条件" : "从第一份律师档案开始"
                  }
                >
                  {!rows.length && (
                    <Button onClick={() => setDraft({ ...blank })}>
                      建立律师档案
                    </Button>
                  )}
                </Empty>
              ) : (
                <>
                  <header>
                    <div>
                      <h2>{current.name}</h2>
                      <p>
                        {current.firm || "待补充律所"} · 第 {current.revision}{" "}
                        版
                      </p>
                    </div>
                    <Button onClick={() => setDraft({ ...current })}>
                      编辑与核验
                    </Button>
                  </header>
                  <div className={styles.source}>
                    <FileText size={16} /> {current.source || "暂无资料来源"}{" "}
                    {current.reviewed && <Tag color="green">已确认脱敏</Tag>}
                  </div>
                  {current.excerpt && (
                    <details>
                      <summary>查看内部摘录</summary>
                      <p>{current.excerpt}</p>
                    </details>
                  )}
                  <hr />
                  <header>
                    <Segmented
                      options={["GEO 网页", "电子名片"]}
                      value={mode}
                      onChange={(v) => setMode(String(v))}
                    />
                    <Tag>内部预览 · 未发布</Tag>
                  </header>
                  {!current.verified ? (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="完成资料脱敏确认和信息核验后即可预览"
                    >
                      <Button onClick={() => setDraft({ ...current })}>
                        继续完善
                      </Button>
                    </Empty>
                  ) : mode === "GEO 网页" ? (
                    <article className={styles.web}>
                      <small>{current.firm}</small>
                      <h1>{current.name}律师</h1>
                      <h3>专业领域</h3>
                      {current.areas}
                      <h3>律师简介</h3>
                      {current.bio}
                    </article>
                  ) : (
                    <article className={styles.card}>
                      <ContactRound size={30} />
                      <h1>{current.name} 律师</h1>
                      {current.firm}
                      <hr />
                      {current.areas}
                      <p>{current.bio}</p>
                    </article>
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
      <Modal
        width={700}
        title={draft?.id ? "编辑与核验" : "新建律师档案"}
        open={!!draft}
        maskClosable={false}
        confirmLoading={saving}
        okText="保存档案"
        cancelText="取消"
        onOk={save}
        onCancel={() => {
          if (!saving) setDraft(null);
        }}
      >
        {draft && (
          <div className={styles.form}>
            <h3>01　律师基本信息</h3>
            <div className={styles.pair}>
              <label>
                律师姓名 *
                <Input
                  maxLength={60}
                  value={draft.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </label>
              <label>
                执业机构
                <Input
                  maxLength={120}
                  value={draft.firm}
                  onChange={(e) => edit({ firm: e.target.value })}
                />
              </label>
            </div>
            <h3>02　内部资料与脱敏</h3>
            <Batch
              apply={(source, text) => {
                const commit = (append: boolean) => {
                  const excerpt = append
                    ? [draft.excerpt, text].filter(Boolean).join("\n\n")
                    : text;
                  if (excerpt.length > 240000) {
                    message.warning(
                      "合计超过 24 万字，请移除部分材料后分批建档",
                    );
                    return;
                  }
                  edit({
                    source: append && draft.source ? draft.source : source,
                    excerpt,
                  });
                };
                if (draft.excerpt.trim())
                  modal.confirm({
                    title: "已有摘录，如何合并？",
                    content: "确认后将本批次追加到原摘录末尾。",
                    okText: "追加",
                    cancelText: "取消",
                    onOk: () => commit(true),
                  });
                else commit(false);
              }}
            />
            <Input
              placeholder="资料来源，如执业证明第 1 页"
              maxLength={200}
              value={draft.source}
              onChange={(e) => edit({ source: e.target.value })}
            />
            <Input.TextArea
              rows={4}
              maxLength={240000}
              placeholder="粘贴材料摘录，或批量提取文件。原件请另行保管。"
              value={draft.excerpt}
              onChange={(e) => edit({ excerpt: e.target.value })}
            />
            <div className={styles.source}>
              <Button
                icon={<ShieldCheck size={15} />}
                onClick={() => {
                  const excerpt = mask(draft.excerpt);
                  if (excerpt === draft.excerpt)
                    message.info("未匹配到常见号码或邮箱，请继续人工检查");
                  else edit({ excerpt });
                }}
              >
                遮盖号码和邮箱
              </Button>
            </div>
            <small>
              仅辅助遮盖连续的手机号、18
              位身份证号和邮箱。请人工检查姓名、地址、案号等敏感内容。
            </small>
            <Checkbox
              checked={draft.reviewed}
              disabled={!draft.source.trim() || !draft.excerpt.trim()}
              onChange={(e) => edit({ reviewed: e.target.checked })}
            >
              我已检查并完成摘录脱敏
            </Checkbox>
            <h3>03　网页与名片共用信息</h3>
            <Input
              placeholder="业务领域，如劳动争议、合同纠纷"
              maxLength={160}
              value={draft.areas}
              onChange={(e) => edit({ areas: e.target.value })}
            />
            <Input.TextArea
              rows={3}
              placeholder="律师简介，仅填写有资料依据且允许展示的信息"
              maxLength={1200}
              value={draft.bio}
              onChange={(e) => edit({ bio: e.target.value })}
            />
            <Checkbox
              disabled={!draft.reviewed}
              checked={draft.verified}
              onChange={(e) =>
                setDraft({ ...draft, verified: e.target.checked })
              }
            >
              已核对姓名、机构、领域及简介，允许生成内部预览
            </Checkbox>
          </div>
        )}
      </Modal>
    </div>
  );
}
