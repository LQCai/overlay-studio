import { useEffect, useMemo, useState } from "react";
import { stageFilled } from "../pipeline/progress";
import { buildPrompt, nextStageOf } from "../pipeline/prompt";
import { STATUS_TEXT } from "../pipeline/status";
import { graphSelectionToFormFocus, nodeLabel, updateIdeaText } from "../pipeline/graphModel";
import { stageSoftHints } from "../pipeline/writing";
import { STAGES, WRITING_STAGE_IDS, type PipelineDoc, type StageId } from "../pipeline/types";
import type { PipelineStatus } from "../pipeline/usePipelineFile";
import { PipelineGraph } from "./PipelineGraph";
import { StageForm } from "./PipelineForms";
import {
  AiImportDialog,
  Teleprompter,
  TopicInbox,
  WritingItemBar,
  WritingReviewPanel,
  voiceoverPreviewText,
} from "./PipelineWritingTools";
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
  const [promptFrom, setPromptFrom] = useState<StageId | null>(null);
  const [copied, setCopied] = useState(false);
  const [selectedGraphId, setSelectedGraphId] = useState<string | null>(null);
  const [ideaDraft, setIdeaDraft] = useState("");
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [softHints, setSoftHints] = useState<string[]>([]);

  const tabs = STAGES.filter((s) => WRITING_STAGE_IDS.includes(s.id));
  const active = WRITING_STAGE_IDS.includes(stage) ? stage : "topic";
  const idx = tabs.findIndex((s) => s.id === active);
  const current = tabs[idx];
  const prev = idx > 0 ? tabs[idx - 1] : null;
  const next = idx < tabs.length - 1 ? tabs[idx + 1] : null;
  const target = nextStageOf(active);
  const hasGraph = active === "proof" || active === "script";

  const graphFocus = useMemo(() => {
    if (!doc || !selectedGraphId || !hasGraph) return null;
    const node = doc.graph?.nodes.find((n) => n.id === selectedGraphId);
    if (!node) return null;
    return graphSelectionToFormFocus(selectedGraphId, nodeLabel(doc, node), active);
  }, [doc, selectedGraphId, active, hasGraph]);

  const formStage: StageId = graphFocus?.stage ?? active;
  const formTab = tabs.find((s) => s.id === formStage) ?? current;
  const prompt = useMemo(
    () => (doc && promptFrom === active ? buildPrompt(doc, active) : ""),
    [doc, active, promptFrom],
  );

  const selectedIdea =
    graphFocus?.kind === "idea" ? doc?.graph?.nodes.find((n) => n.id === graphFocus.nodeId) : null;

  useEffect(() => {
    setSelectedGraphId(null);
  }, [active]);

  useEffect(() => {
    setIdeaDraft(selectedIdea?.text ?? "");
  }, [selectedIdea?.id, selectedIdea?.text]);

  const goStage = (nextStage: StageId) => {
    setPromptFrom(null);
    setCopied(false);
    if (doc) setSoftHints(stageSoftHints(doc, nextStage));
    onStage(nextStage);
  };

  const saveIdea = () => {
    if (!doc || !selectedIdea) return;
    onChange(updateIdeaText(doc, selectedIdea.id, ideaDraft));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      /* ignore */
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
        <span className="pl-page-title">写稿</span>
        <span className={`pl-status is-${status}`}>{STATUS_TEXT[status]}</span>
        {(status === "conflict" || status === "error") && (
          <button className="pl-btn" onClick={onReload}>
            重新载入
          </button>
        )}
      </header>
      {message && <div className="pl-msg">{message}</div>}

      {!doc ? (
        <div className="pl-page-empty">{status === "loading" ? "载入中…" : "没有打开工程"}</div>
      ) : (
        <div className={`pl-page-body${hasGraph ? " is-graph is-split" : " is-form"}`}>
          <nav className="pl-nav pl-nav--page">
            {tabs.map((s, i) => (
              <button
                key={s.id}
                className={`pl-tab ${active === s.id ? "is-on" : ""} ${stageFilled(doc, s.id) ? "is-done" : ""}`}
                onClick={() => goStage(s.id)}
                title={s.hint}
              >
                <i>{i + 1}</i>
                {s.title}
              </button>
            ))}
          </nav>

          <WritingItemBar
            doc={doc}
            projectName={projectName}
            onChange={onChange}
            onClose={onClose}
            onOpenPrompt={() => setPromptFrom(promptFrom === active ? null : active)}
            onOpenTeleprompter={() => setTeleprompterOpen(true)}
            onOpenImport={() => setImportOpen(true)}
          />

          {softHints.length > 0 && (
            <ul className="pl-soft-hints">
              {softHints.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}

          {prompt && (
            <section className="pl-prompt pl-prompt--compact">
              <div className="pl-prompt-head">
                <b>给「{STAGES.find((s) => s.id === target)?.title}」的提示词</b>
                <span className="pl-flex" />
                <button className="pl-btn pl-btn--primary" onClick={() => void copy()}>
                  {copied ? "已复制" : "复制"}
                </button>
              </div>
              <textarea className="pl-area pl-prompt-area" rows={6} readOnly value={prompt} />
            </section>
          )}

          <h2 className="pl-step-inline">
            {current.title}
            <span className="pl-hint"> — {current.hint}</span>
          </h2>

          <div
            className={`pl-stage-workspace${hasGraph ? "" : " is-form"}${hasGraph && selectedGraphId ? " is-node-focus" : ""}`}
          >
            {hasGraph && (
              <PipelineGraph
                doc={doc}
                stage={active}
                onChange={onChange}
                selectedId={selectedGraphId}
                onSelectNode={setSelectedGraphId}
              />
            )}
            <aside className="pl-stage-form-pane" aria-label="编辑区">
              {hasGraph && formStage !== active && (
                <p className="pl-form-cross-hint">
                  正在编辑「{formTab.title}」
                  <button type="button" className="pl-link-btn" onClick={() => goStage(formStage)}>
                    切过去
                  </button>
                </p>
              )}

              {selectedIdea && (
                <textarea
                  className="pl-area"
                  rows={3}
                  placeholder="构思便利贴"
                  value={ideaDraft}
                  onChange={(e) => setIdeaDraft(e.target.value)}
                  onBlur={saveIdea}
                />
              )}

              <WritingReviewPanel doc={doc} onChange={onChange} onGoStage={goStage} />

              {active === "topic" && (
                <TopicInbox
                  onApply={(title, note) =>
                    onChange({ ...doc, topic: { ...doc.topic, title, note: note || doc.topic.note } })
                  }
                />
              )}

              <StageForm
                key={formStage}
                doc={doc}
                stage={formStage}
                onChange={onChange}
                srtCount={srtCount}
                cardCount={cardCount}
                graphFocus={graphFocus}
                compact
                nodeFocusOnly={hasGraph && Boolean(selectedGraphId)}
              />
            </aside>
          </div>

          <footer className="pl-stage-nav">
            {prev ? (
              <button className="pl-btn" onClick={() => goStage(prev.id)}>
                ← {prev.title}
              </button>
            ) : (
              <span />
            )}
            <span className="pl-flex" />
            {next ? (
              <button className="pl-btn pl-btn--primary" onClick={() => goStage(next.id)}>
                {next.title} →
              </button>
            ) : (
              <button className="pl-btn pl-btn--primary" onClick={onClose}>
                去编辑台
              </button>
            )}
          </footer>

          <AiImportDialog
            open={importOpen}
            doc={doc}
            stage={active}
            onClose={() => setImportOpen(false)}
            onApply={(nextDoc, go) => {
              onChange(nextDoc);
              onStage(go);
            }}
          />
          <Teleprompter
            open={teleprompterOpen}
            text={voiceoverPreviewText(doc)}
            onClose={() => setTeleprompterOpen(false)}
          />
        </div>
      )}
    </div>
  );
}