import { PROGRESS_STEPS } from "../overlay/progress";

interface Props {
  done: boolean[];
  current: number;
  expanded: boolean;
  onToggle: () => void;
  /** 向导里可以点步骤跳转；编辑台只展示状态，避免和已有按钮重复。 */
  onSelect?: (step: number) => void;
  variant?: "wizard" | "studio";
}

/**
 * 一条常驻的工程进度。折叠后只留下「n/4 + 分段条 + 当前步」，
 * 展开才显示每步的状态文字；所有导入/导出动作仍归各自的原有入口，这里不放操作按钮。
 */
export function ProjectProgress({
  done,
  current,
  expanded,
  onToggle,
  onSelect,
  variant = "studio",
}: Props) {
  const count = done.filter(Boolean).length;
  const currentStep = PROGRESS_STEPS[Math.min(Math.max(current, 0), PROGRESS_STEPS.length - 1)];
  return (
    <section className={`project-progress pp-${variant} ${expanded ? "is-expanded" : "is-collapsed"}`}>
      <button
        type="button"
        className="pp-toggle"
        onClick={onToggle}
        aria-expanded={expanded}
        title={expanded ? "收起进度，只保留进度条" : "展开进度，查看每一步状态"}
      >
        <span className="pp-label">{variant === "wizard" ? "创建进度" : "工程进度"}</span>
        <span className="pp-count">{count}/{done.length}</span>
        <span className="pp-track" aria-hidden="true">
          {done.map((ok, i) => (
            <i key={i} className={ok ? "is-done" : i === current ? "is-current" : ""} />
          ))}
        </span>
        <span className="pp-current">{currentStep.title}</span>
        <span className="pp-chevron">{expanded ? "⌃" : "⌄"}</span>
      </button>
      {expanded && (
        <div className="pp-steps">
          {PROGRESS_STEPS.map((step, i) => {
            const status = done[i] ? "已完成" : i === current ? "进行中" : "待完成";
            const cls = `pp-step${done[i] ? " is-done" : ""}${i === current ? " is-current" : ""}`;
            if (onSelect) {
              return (
                <button
                  key={step.title}
                  type="button"
                  className={cls}
                  onClick={() => onSelect(i)}
                  aria-current={i === current ? "step" : undefined}
                >
                  <span className="pp-no">{done[i] ? "✓" : i + 1}</span>
                  <span className="pp-text">
                    <b>{step.title}</b>
                    <small>{status}</small>
                  </span>
                </button>
              );
            }
            return (
              <span key={step.title} className={cls} aria-current={i === current ? "step" : undefined}>
                <span className="pp-no">{done[i] ? "✓" : i + 1}</span>
                <span className="pp-text">
                  <b>{step.title}</b>
                  <small>{status}</small>
                </span>
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}
