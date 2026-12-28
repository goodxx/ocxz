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
  Select,
  Tabs,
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

const channels = ["web", "card"] as const;
type Channel = (typeof channels)[number];
const labels = {
  none: "未申请",
  pending: "申请中",
  active: "已开通",
  stopped: "已停用",
};
const titles = { web: "GEO 网页", card: "电子名片" };
type EventRow = {
  profile: string;
  channel: Channel;
  state: keyof typeof labels;
  version: number;
  revision: number;
  changed: string;
};
const blank = {
  id: null as string | null,
  revision: 0,
  name: "",
  firm: "",
  areas: "",
  bio: "",
  portrait: "",
  years: null as number | null,
  phone: "",
  license_no: "",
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
  const [mode, setMode] = useState("数据概览");
  const [history, records] = useState<EventRow[]>([]);
  const [serviceFilter, selectService] = useState("全部服务");
  const [busy, working] = useState(false);
  const last = (p: Profile, c: Channel) =>
    history.find((h) => h.profile === p.id && h.channel === c);
  const state = (p: Profile, c: Channel) => last(p, c)?.state ?? "none";
  const matches = (p: Profile, f: string) =>
    f === "全部" ||
    f === stage(p) ||
    (f === "网页已开通" && state(p, "web") === "active") ||
    (f === "名片已开通" && state(p, "card") === "active");
  const serviceLabels = (p: Profile) => (
    <div className={styles.labels}>
      {channels.map((c) => (
        <small key={c} data-state={state(p, c)}>
          {titles[c].slice(-2)} · {labels[state(p, c)]}
        </small>
      ))}
    </div>
  );
  function change(p: Profile, c: Channel, action: string, label: string) {
    modal.confirm({
      title: label + " · " + p.name,
      content:
        action === "stop"
          ? "仅停用本项服务，保留档案及历史记录。"
          : "仅登记本机服务状态，不会向外部发送资料或发布页面。",
      okText: label,
      cancelText: "取消",
      okButtonProps: { danger: action === "stop" },
      async onOk() {
        working(true);
        try {
          records(
            await request<EventRow[]>("/lawyers/" + p.id + "/services/" + c, {
              method: "POST",
              body: JSON.stringify({
                action,
                version: last(p, c)?.version ?? 0,
                revision: p.revision,
              }),
            }),
          );
          setFilter("全部");
          selectService("全部服务");
          setId(p.id);
          message.success("服务状态已更新");
        } catch (e) {
          message.error(e instanceof Error ? e.message : "更新失败");
          load();
        } finally {
          working(false);
        }
      },
    });
  }

  const [filter, setFilter] = useState("全部");
  const load = () => {
    setLoading(true);
    setError(false);
    Promise.all([
      request<Profile[]>("/lawyers"),
      request<EventRow[]>("/lawyers/services"),
    ])
      .then(([profiles, events]) => {
        setRows(profiles);
        records(events);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);
  const list = rows.filter(
    (p) =>
      matches(p, filter) &&
      (serviceFilter === "全部服务" ||
        channels.some(
          (c) => titles[c] + " · " + labels[state(p, c)] === serviceFilter,
        )) &&
      [p.name, p.firm, p.areas].join(" ").includes(q.trim()),
  );
  const current = list.find((p) => p.id === id) ?? list[0];
  const channel: Channel = mode === "GEO 网页" ? "web" : "card";
  const short = titles[channel].slice(-2);
  const pending = current && state(current, channel) === "pending";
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
      selectService("全部服务");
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
          <p>管理律师档案、网页和电子名片</p>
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
            {[
              "全部",
              "待补资料",
              "待核验",
              "已核验",
              "网页已开通",
              "名片已开通",
            ].map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => {
                  setFilter(f);
                  selectService("全部服务");
                  setQ("");
                }}
              >
                {f === "全部" ? "全部档案" : f}
                <strong>{rows.filter((p) => matches(p, f)).length}</strong>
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
              <Select
                aria-label="筛选服务"
                style={{ width: "100%", marginTop: 10 }}
                value={serviceFilter}
                onChange={selectService}
                options={[
                  "全部服务",
                  ...channels.flatMap((c) =>
                    Object.values(labels).map((l) => titles[c] + " · " + l),
                  ),
                ].map((value) => ({ value, label: value }))}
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
                  {serviceLabels(p)}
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
                      <h2>
                        {current.name}　<Tag>{stage(current)}</Tag>
                      </h2>
                      <p>
                        {current.firm || "待补充律所"} · 第 {current.revision}{" "}
                        版
                      </p>
                    </div>
                    <Button onClick={() => setDraft({ ...current })}>
                      编辑与核验
                    </Button>
                  </header>
                  {serviceLabels(current)}
                  <Tabs
                    activeKey={mode}
                    onChange={setMode}
                    items={[
                      "数据概览",
                      "档案资料",
                      "GEO 网页",
                      "电子名片",
                      "操作记录",
                    ].map((key) => ({ key, label: key }))}
                  />
                  {mode === "数据概览" ? (
                    <>
                      <div className={styles.metrics}>
                        {[
                          "访问次数",
                          "访客人数",
                          "分享点击",
                          "AI 来源访问",
                        ].map((m) => (
                          <div key={m}>
                            {m}
                            <strong>—</strong>
                          </div>
                        ))}
                      </div>
                      <p>
                        暂无数据 ·
                        公开页面尚未接入访问统计，内部预览不计入访问。
                      </p>
                      <hr />
                      <h2>服务管理</h2>
                      {channels.map((c) => (
                        <header className={styles.service} key={c}>
                          <div>
                            <b>{titles[c]}</b>　
                            <Tag>{labels[state(current, c)]}</Tag>
                            <p>
                              {current.verified &&
                              state(current, c) === "active"
                                ? "本机可访问"
                                : "未发布"}
                            </p>
                          </div>
                          <Button onClick={() => setMode(titles[c])}>
                            管理{titles[c].slice(-2)}
                          </Button>
                        </header>
                      ))}
                    </>
                  ) : mode === "档案资料" ? (
                    <>
                      <h3>业务领域</h3>
                      <p>{current.areas || "待补充"}</p>
                      <h3>律师简介</h3>
                      <p>{current.bio || "待补充"}</p>
                      <div className={styles.source}>
                        <FileText size={16} />{" "}
                        {current.source || "暂无资料来源"}{" "}
                        {current.reviewed && (
                          <Tag color="green">已确认脱敏</Tag>
                        )}
                      </div>
                      {current.excerpt && (
                        <details>
                          <summary>查看内部摘录</summary>
                          <p>{current.excerpt}</p>
                        </details>
                      )}
                    </>
                  ) : mode === "操作记录" ? (
                    <>
                      <h3>服务操作记录</h3>
                      {!history.some((h) => h.profile === current.id) && (
                        <Empty description="暂无服务记录" />
                      )}
                      {history
                        .filter((h) => h.profile === current.id)
                        .map((h) => (
                          <header
                            className={styles.service}
                            key={h.channel + h.version}
                          >
                            <b>
                              {titles[h.channel]} · {labels[h.state]}
                            </b>
                            <p>
                              档案 V{h.revision}　
                              {new Date(
                                h.changed.replace(" ", "T") + "Z",
                              ).toLocaleString()}
                            </p>
                          </header>
                        ))}
                    </>
                  ) : (
                    <>
                      <header>
                        <div>
                          <Tag>{labels[state(current, channel)]}</Tag>
                          {current.verified &&
                          state(current, channel) === "active"
                            ? "本机预览"
                            : "未发布"}
                        </div>
                        <div className={styles.labels}>
                          {state(current, channel) === "active" ||
                          state(current, channel) === "pending" ? (
                            <Button
                              danger
                              disabled={busy}
                              onClick={() =>
                                change(current, channel, "stop", "停用" + short)
                              }
                            >
                              停用{short}
                            </Button>
                          ) : null}
                          {state(current, channel) !== "active" && (
                            <Button
                              type="primary"
                              disabled={!current.verified || busy}
                              onClick={() =>
                                change(
                                  current,
                                  channel,
                                  pending ? "enable" : "apply",
                                  (pending ? "确认开通" : "申请") + short,
                                )
                              }
                            >
                              {pending ? "确认开通" : "申请"}
                              {short}
                            </Button>
                          )}
                        </div>
                      </header>
                      {current.verified &&
                      state(current, channel) === "active" ? (
                        <LocalPreview
                          key={
                            current.id +
                            channel +
                            last(current, channel)?.version
                          }
                          path={
                            "/lawyers/" + current.id + "/preview/" + channel
                          }
                        />
                      ) : (
                        <p>完成核验并开通服务后即可在本机浏览器访问。</p>
                      )}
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
                          <div
                            style={{
                              display: "flex",
                              gap: 24,
                              flexWrap: "wrap",
                            }}
                          >
                            <div style={{ flex: "1 1 140px" }}>
                              {current.portrait ? (
                                <img
                                  src={current.portrait}
                                  width="100%"
                                  alt="职业照"
                                />
                              ) : (
                                <div
                                  style={{
                                    background: "#dceae3",
                                    textAlign: "center",
                                    padding: 30,
                                    fontSize: 44,
                                  }}
                                >
                                  {current.name[0]}
                                </div>
                              )}
                              <h2>{current.name.replace(/律师$/, "")}律师</h2>
                              {current.years != null && (
                                <p>执业 {current.years} 年</p>
                              )}
                              <p>{current.phone}</p>
                              <p>{current.firm}</p>
                            </div>
                            <div style={{ flex: "3 1 245px" }}>
                              <h2>律师介绍</h2>
                              <p>{current.bio}</p>
                              <h3>擅长领域</h3>
                              {current.areas
                                .split(/[,，、;；/\n]+/)
                                .map((a, i) => (
                                  <Tag key={i}>{a}</Tag>
                                ))}
                              <hr />
                              <b>执业信息</b>
                              <p>{current.firm}</p>
                              <p>{current.license_no}</p>
                            </div>
                          </div>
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
            <h3>个人主页展示信息（选填）</h3>
            <label>
              职业照　
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const img = await createImageBitmap(f);
                    const canvas = document.createElement("canvas");
                    const side = Math.min(img.width, img.height);
                    canvas.width = canvas.height = Math.min(side, 640);
                    canvas
                      .getContext("2d")!
                      .drawImage(
                        img,
                        (img.width - side) / 2,
                        (img.height - side) / 2,
                        side,
                        side,
                        0,
                        0,
                        canvas.width,
                        canvas.height,
                      );
                    img.close();
                    edit({ portrait: canvas.toDataURL("image/jpeg", 0.86) });
                  } catch {
                    message.error("无法读取职业照");
                  }
                }}
              />
            </label>
            {draft.portrait && (
              <div>
                <img width={92} src={draft.portrait} alt="职业照" />
                <Button type="link" onClick={() => edit({ portrait: "" })}>
                  移除
                </Button>
              </div>
            )}
            <div className={styles.pair}>
              <label>
                执业年限
                <Input
                  type="number"
                  min={0}
                  max={90}
                  value={draft.years ?? ""}
                  onChange={(e) =>
                    edit({
                      years: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </label>
              <label>
                公开联系电话
                <Input
                  maxLength={30}
                  value={draft.phone}
                  onChange={(e) =>
                    edit({ phone: e.target.value.replace(/[^0-9+ ()-]/g, "") })
                  }
                />
              </label>
            </div>
            <Input
              placeholder="公开执业证号"
              maxLength={40}
              value={draft.license_no}
              onChange={(e) => edit({ license_no: e.target.value })}
            />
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

function LocalPreview({ path }: { path: string }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [retry, reload] = useState(0);
  const { message } = App.useApp();
  useEffect(() => {
    let live = true;
    setFailed(false);
    request<{ url: string }>(path)
      .then((data) => {
        if (live) setUrl(data.url);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [path, retry]);
  if (failed)
    return (
      <Alert
        type="warning"
        message="无法获取链接，请确认小筑已重启并刷新工作台"
        action={<Button onClick={() => reload(retry + 1)}>重试</Button>}
      />
    );
  if (!url) return <Spin size="small" />;
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Input
          readOnly
          aria-label="本机访问链接"
          value={url}
          style={{ flex: "1 1 220px" }}
          onFocus={(e) => e.target.select()}
        />
        <Button
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          type="primary"
        >
          浏览器打开
        </Button>
        <Button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              message.success("链接已复制");
            } catch {
              message.warning("请选中链接后按 Ctrl+C 复制");
            }
          }}
        >
          复制链接
        </Button>
      </div>
      <p>仅本机访问 · 重启后请重新复制链接，停用后失效。</p>
    </div>
  );
}
