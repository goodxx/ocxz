import { useNavigate } from "react-router-dom";
import { Scale, Newspaper, ArrowUpRight } from "lucide-react";
import styles from "./index.module.less";

const groups = [
  {
    title: "律师实务",
    icon: Scale,
    items: [
      [
        "合同审查",
        "请先询问我代表哪一方和审查目的。对照提供的合同，逐项列出条款位置、风险、修改理由与建议文本，缺失信息标为待核实。",
      ],
      [
        "证据目录",
        "请把脱敏材料整理为证据目录，包含序号、材料来源、日期、证明目的和缺口。不要虚构证据或对缺失事实作推断。",
      ],
      [
        "案件时间线",
        "请根据我提供的材料按日期整理事件、参与方、来源页码和争议点，区分陈述与已证实事实。",
      ],
      [
        "法律检索",
        "请围绕我的法律问题梳理争点、检索词、适用地域和时间。只列可核实的法条和案例，标记待核实项。",
      ],
    ],
  },
  {
    title: "新媒体运营",
    icon: Newspaper,
    items: [
      [
        "短视频脚本",
        "请根据脱敏素材生成律师普法短视频脚本，包含开场、分镜、口播和结尾提示。避免透露当事人身份、承诺结果或制造焦虑。",
      ],
      [
        "公众号文章",
        "请将提供的脱敏材料写成律师公众号普法文章，提供三个标题、导语、案例分析和行动建议。注明依据与待核实事项。",
      ],
      [
        "小红书选题",
        "请针对指定业务领域给出一周的小红书普法选题，按目标读者、实际问题、标题、配图建议和风险提示列成表格。",
      ],
      [
        "律师 GEO 文案",
        "请基于已核验且允许公开的档案撰写律师介绍、服务领域和问答，保留信源清单，不编造案例、荣誉和成功率。",
      ],
    ],
  },
] as const;
export default function LegalTasks() {
  const navigate = useNavigate();
  return (
    <div className={styles.tasks}>
      {groups.map(({ title, icon: Icon, items }) => (
        <section key={title}>
          <b>
            <Icon size={16} />
            {title}
          </b>
          <div>
            {items.map(([label, prompt]) => (
              <button
                type="button"
                key={label}
                title="在新对话中编辑，确认后发送"
                onClick={() =>
                  navigate("/chat", {
                    state: {
                      newConversation: true,
                      prefillInput: prompt + "\n\n我的材料或需求：",
                    },
                  })
                }
              >
                {label}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
