import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import cx from "classnames";
import { Tooltip } from "antd";


import { useChatAgentProfile } from "../ChatAgentProfileContext";
import styles from "../index.module.less";

/** Shared message-row avatar size. */
export const MESSAGE_AVATAR_SIZE = 36;

interface MessageSenderProps extends ComponentPropsWithoutRef<"div"> {
  name: string;
  avatar: ReactNode;
}

/** Plain message-row avatar with a DOM target for Ant Design Tooltip. */
const MessageSender = forwardRef<HTMLDivElement, MessageSenderProps>(
  function MessageSender({ name, avatar, className, ...props }, ref) {
    const label = name.trim();
    return (
      <div
        ref={ref}
        aria-label={label || undefined}
        {...props}
        className={cx(styles.msgSender, className)}
      >
        <span className={styles.msgAvatarPlain} aria-hidden>
          {avatar}
        </span>
      </div>
    );
  },
);

export default MessageSender;

interface ExpertMessageAvatarProps {
  name?: string | null;
  color?: string | null;
  iconName?: string | null;
  iconUrl?: string | null;
  /** Hover label; defaults to ``name``. */
  tooltip?: string | null;
  /** Open this agent in the profile drawer (member vs team host). */
  profileAgentId?: string | null;
  /** ACP runner shown at the avatar's bottom-right. */
  managedRunner?: string | null;
  shared?: boolean;
  owned?: boolean;
  ownerName?: string | null;
}

export function ExpertMessageAvatar({
  profileAgentId,
}: ExpertMessageAvatarProps) {
  const profile = useChatAgentProfile();
  const label = "小筑";
  const canOpen = Boolean(profile?.canOpen);
  const avatar = (
    <img
      src={`${import.meta.env.BASE_URL}xz-avatar.png`}
      alt={label}
      width={MESSAGE_AVATAR_SIZE}
      height={MESSAGE_AVATAR_SIZE}
      style={{ display: "block", borderRadius: "50%" }}
      draggable={false}
    />
  );

  const node = canOpen ? (
    <button
      type="button"
      className={styles.msgSenderBtn}
      onClick={() => profile?.openAgentProfile(profileAgentId ?? undefined)}
      aria-label={label}
    >
      {avatar}
    </button>
  ) : (
    <div className={styles.msgSender} aria-label={label || undefined}>
      <span className={styles.msgAvatarPlain} aria-hidden>
        {avatar}
      </span>
    </div>
  );


  return (
    <Tooltip title={label} mouseEnterDelay={0.35}>
      {node}
    </Tooltip>
  );
}
