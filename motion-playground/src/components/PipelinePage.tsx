import { useMemo, useState } from "react";
import { STAGE_GUIDE } from "../pipeline/guide";
import { stageFilled } from "../pipeline/progress";
import { buildPrompt, nextStageOf } from "../pipeline/prompt";
import { STATUS_TEXT } from "../pipeline/status";
import {
  STAGES,
  WRITING_STAGE_IDS,
  type GateId,
  type PipelineDoc,
  type StageId,
} from "../pipeline/types";
import type { PipelineStatus } from "../pipeline/usePipelineFile";
import { GateStrip } from "./PipelineGates";
import { StageForm } from "./PipelineForms";
import "../pipeline/pipeline.css";

interface PipelinePageProps {
  projectName: string;
  doc: PipelineDoc | null;
  status: PipelineStatus;
  message: string | null;
  onChange: (next: PipelineDoc) => void;
  onReload: () => void;
  onClose: () => void;
  stage: StageId;
  onStage: (stage: StageId) => void;
  srtCount: number;
  cardCount: number;
}

/**
 * 写作五段的独立页面:选题 → 观点 → 观点证明 → 脚本 → 口播稿。
 * 写成整页而不是抽屉,是因为这五段要边看边写,不该被时间轴和参数面板挤在右边。
 * 每一段的表单按 dbs skills 的创作顺序排:先回答 Skill 里的问题,再填表;关卡只放和这一段相关的那一道。
 */
export function PipelinePage({
  projectName,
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
}: PipelinePageProps) {
  // 提示词是给下一段用的,所以记的是「在哪一段打开的」;换了段就自动收起
  const [promptFrom, setPromptFrom] = useState<StageId | null>(null);
  const [copied, setCopied] = useState(false);
  const tabs = STAGES.filter((s) => WRITING_STAGE_IDS.includes(s.id));
  const active = WRITING_STAGE_IDS.includes(stage) ? stage : "topic";
  const idx = tabs.findIndex((s) => s.id === active);
  const current = tabs[idx];
  const prev = idx > 0 ? tabs[idx - 1] : null;
  const next = idx < tabs.length - 1 ? tabs[idx + 1] : null;
  const target = nextStageOf(active);
  const guide = STAGE_GUIDE[active];
  const gateIds: readonly GateId[] =
    active === "script" || active === "voiceover" ? ["G2"] : active === "topic" ? [] : ["G1"];
  const prompt = useMemo(
    () => (doc && promptFrom === active ? buildPrompt(doc, active) : ""),
    [doc, active, promptFrom],
  );

  const goStage = (nextStage: StageId) => {
    setPromptFrom(null);
    setCopied(false);
    onStage(nextStage);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      // 非安全上下文下剪贴板 API 不可用,退回到选中 + execCommand
      const area = document.querySelector<HTMLTextAreaElement>(".pl-prompt-area");
      area?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="pl-page">
      <header className="pl-page-head">
        <span className="pl-page-brand">
          OVERLAY<em>/</em>STUDIO
        </span>
        <b>{projectName}</b>
        <span className="pl-page-title">写作流程</span>
        <span className={`pl-status is-${status}`}>{STATUS_TEXT[status]}</span>
        {(status === "conflict" || status === "error") && (
          <button className="pl-btn" onClick={onReload}>
            重新载入
          </button>
        )}
        <span className="pl-flex" />
        <button className="pl-btn pl-btn--primary" onClick={onClose}>
          回到编辑台
        </button>
      </header>
      {message && <div className="pl-msg">{message}</div>}

      {!doc ? (
        <div className="pl-page-empty">{status === "loading" ? "载入中…" : "没有打开工程"}</div>
      ) : (
        <div className="pl-page-body">
          <nav className="pl-nav pl-nav--page">
            {tabs.map((s, i) => {
              const done = stageFilled(doc, s.id);
              return (
                <button
                  key={s.id}
                  className={`pl-tab ${active === s.id ? "is-on" : ""} ${done ? "is-done" : ""}`}
                  onClick={() => goStage(s.id)}
                  title={s.hint}
                >
                  <i>{i + 1}</i>
                  {s.title}
                  {done && <span className="pl-tab-ok">✓</span>}
                </button>
              );
            })}
          </nav>

          <div className="pl-page-main">
            <div className="pl-page-stage">
              <div>
                <span className="pl-step-kicker">
                  第 {idx + 1} 步 / 共 {tabs.length} 步
                </span>
                <h2>{current.title}</h2>
                <p>{current.hint}</p>
              </div>
              {target && (
                <button
                  className="pl-btn"
                  onClick={() => setPromptFrom(promptFrom === active ? null : active)}
                  aria-expanded={promptFrom === active}
                >
                  {promptFrom === active ? "收起提示词" : "整理成提示词"}
                </button>
              )}
            </div>

            {guide && (
              <details className="pl-guide" key={`guide-${active}`}>
                <summary className="pl-guide-head">
                  <b>这一段按 dbs 怎么想</b>
                  <code>{guide.from}</code>
                </summary>
                <ul>
                  {guide.asks.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </details>
            )}

            {prompt && (
              <section className="pl-prompt">
                <div className="pl-prompt-head">
                  <b>给下一段「{STAGES.find((s) => s.id === target)?.title}」的提示词</b>
                  <span className="pl-hint">已填的内容会跟着改,复制出去让 AI 生成下一段</span>
                  <span className="pl-flex" />
                  <button className="pl-btn pl-btn--primary" onClick={() => void copy()}>
                    {copied ? "已复制" : "复制"}
                  </button>
                </div>
                <textarea className="pl-area pl-prompt-area" rows={16} readOnly value={prompt} />
              </section>
            )}

            {gateIds.length > 0 && (
              <GateStrip key={active} doc={doc} onChange={onChange} gateIds={gateIds} defaultOpen={false} />
            )}
            <div className="pl-body pl-body--page">
              <StageForm
                doc={doc}
                stage={active}
                onChange={onChange}
                srtCount={srtCount}
                cardCount={cardCount}
              />
            </div>

            <footer className="pl-stage-nav">
              {prev ? (
                <button className="pl-btn" onClick={() => goStage(prev.id)}>
                  ← 上一步:{prev.title}
                </button>
              ) : (
                <span className="pl-hint">从选题开始,一段一段往右走</span>
              )}
              <span className="pl-flex" />
              {next ? (
                <button className="pl-btn pl-btn--primary" onClick={() => goStage(next.id)}>
                  下一步:{next.title} →
                </button>
              ) : (
                <button className="pl-btn pl-btn--primary" onClick={onClose}>
                  写完了,回到编辑台
                </button>
              )}
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
