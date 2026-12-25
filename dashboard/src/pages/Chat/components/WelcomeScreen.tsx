import { useTranslation } from "react-i18next";
import styles from "../index.module.less";

export interface WelcomeQuickCard {
  title: string;
  description: string;
  prompt: string;
  color: string;
  icon_name?: string | null;
  icon_url?: string | null;
  expertName?: string;
}

interface WelcomeScreenProps {
  onPromptClick: (text: string, options?: { prefill?: boolean }) => void;
  agentName?: string | null;
  welcomeSuffix?: string | null;
  isTeam?: boolean;
}

export default function WelcomeScreen({
  onPromptClick,
  agentName,
  welcomeSuffix,

  isTeam = false,
}: WelcomeScreenProps) {
  const { t } = useTranslation();
  const actions = [
    [
      "合同审查",
      "识别风险与缺失条款",
      "请审查我提供的合同，按风险等级列出涉及条款、缺失内容及修改建议。合同材料：",
    ],
    [
      "案例检索",
      "梳理争议焦点与关键词",
      "请根据以下案情提炼争议焦点和检索关键词，仅引用有可核验来源的案例。案情：",
    ],
    [
      "整理资料",
      "上传并管理案件资料",
      "请按时间、当事人、证据来源整理以下案件资料，并标出待补充材料：",
    ],
    [
      "办案 Skill",
      "使用标准化工作流程",
      "请梳理以下案件的办理流程、关键期限和材料清单：",
    ],
  ];
  return (
    <div className={styles.welcome}>
      <div className={styles.welcomeInner}>
        <div className={styles.welcomeHeading}>
          <h1 className={styles.welcomeTitle}>
            {isTeam
              ? t("chatWelcome.teamHeading", {
                  name: agentName || t("chatWelcome.teamNameFallback"),
                })
              : "你好，我是小筑"}
          </h1>
          <p className={styles.welcomeSubtitle}>
            {(isTeam && welcomeSuffix) ||
              "我可以协助你处理文件、审查合同、检索案例和运行办案 Skill。"}
          </p>
          {!isTeam && (
            <div className={styles.legalActions}>
              {actions.map(([title, hint, prompt]) => (
                <button
                  type="button"
                  key={title}
                  onClick={() => onPromptClick(prompt, { prefill: true })}
                >
                  <strong>{title}</strong>
                  <span>{hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
