import { DOWNSTREAM_STAGE_IDS, STAGES, type PipelineDoc, type StageId } from "../pipeline/types";
import { STATUS_TEXT } from "../pipeline/status";
import type { PipelineStatus } from "../pipeline/usePipelineFile";
import { GateStrip } from "./PipelineGates";
import { StageForm } from "./PipelineForms";
import "../pipeline/pipeline.css";

interface PipelinePanelProps {
  doc: PipelineDoc | null;
  status: PipelineStatus;
  message: string | null;
  onChange: (next: PipelineDoc) => void;
  onReload: () => void;
  onClose: () => void;
  /** 当前停在哪一段由外面持有:工程进度条点哪一段就跳哪一段。 */
  stage: StageId;
  onStage: (stage: StageId) => void;
  srtCount: number;
  cardCount: number;
}

/** 贴着成片和发布的四段:字幕对齐、编排、发布物料、复盘。写作五段在 PipelinePage。 */
export function PipelinePanel({
  doc,
  status,
  message,
  onChange,
  onReload,
  onClose,
  stage,
  onStage,
  srtCount,
  cardCount,
}: PipelinePanelProps) {
  if (!doc) return null;
  const tabs = STAGES.filter((s) => DOWNSTREAM_STAGE_IDS.includes(s.id));

  return (
    <div className="pl-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="pl-panel" aria-label="内容流水线">
        <header className="pl-head">
          <b>成片与发布</b>
          <span className={`pl-status is-${status}`}>{STATUS_TEXT[status]}</span>
          {(status === "conflict" || status === "error") && (
            <button className="pl-btn" onClick={onReload}>
              重新载入
            </button>
          )}
          <span className="pl-flex" />
          <button className="pl-btn pl-btn--ghost" onClick={onClose}>
            关闭
          </button>
        </header>
        {message && <div className="pl-msg">{message}</div>}

        <GateStrip doc={doc} onChange={onChange} gateIds={["G3"]} />

        <nav className="pl-nav">
          {tabs.map((s) => (
            <button
              key={s.id}
              className={`pl-tab ${stage === s.id ? "is-on" : ""}`}
              onClick={() => onStage(s.id)}
              title={s.hint}
            >
              <i>{STAGES.indexOf(s) + 1}</i>
              {s.title}
            </button>
          ))}
        </nav>

        <div className="pl-body">
          <StageForm doc={doc} stage={stage} onChange={onChange} srtCount={srtCount} cardCount={cardCount} />
        </div>
      </aside>
    </div>
  );
}
