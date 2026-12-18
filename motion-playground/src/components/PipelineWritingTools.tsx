import { useEffect, useRef, useState } from "react";
import { mergeAiImport, parseAiImport, type AiImportTarget, importStageForTarget } from "../pipeline/aiImport";
import {
  composeVoiceoverText,
  exportWritingMarkdown,
  parseTopicFromMarkdown,
  readyToShootBlockers,
  reviewCheckState,
  setReviewManual,
  setWritingStatus,
  type ReviewCheckId,
} from "../pipeline/writing";
import type { PipelineDoc, StageId } from "../pipeline/types";

export function voiceoverPreviewText(doc: PipelineDoc) {
  return doc.voiceover.text.trim() || composeVoiceoverText(doc);
}

export function WritingItemBar({
  doc,
  projectName,
  onChange,
  onClose,
  onOpenPrompt,
  onOpenTeleprompter,
  onOpenImport,
}: {
  doc: PipelineDoc;
  projectName: string;
  onChange: (next: PipelineDoc) => void;
  onClose: () => void;
  onOpenPrompt: () => void;
  onOpenTeleprompter: () => void;
  onOpenImport: () => void;
}) {
  const status = doc.writing?.status ?? "draft";
  const title = doc.topic.title.trim() || projectName;

  const markReady = () => {
    const next = setWritingStatus(doc, "ready_to_shoot");
    if (next.writing?.status === "ready_to_shoot") onChange(next);
    else {
      const blockers = readyToShootBlockers(doc);
      if (blockers.length) window.alert(`还不能定稿：\n${blockers.join("\n")}`);
    }
  };

  return (
    <div className="pl-writing-bar">
      <b className="pl-writing-bar-title">{title}</b>
      <span className={`pl-writing-badge is-${status}`}>
        {status === "ready_to_shoot" ? "定稿·待开拍" : "草稿"}
      </span>
      <span className="pl-flex" />
      <div className="pl-writing-bar-actions">
        <button type="button" className="pl-btn" onClick={onOpenImport}>
          粘贴导入
        </button>
        <button type="button" className="pl-btn" onClick={onOpenPrompt}>
          提示词
        </button>
        <button type="button" className="pl-btn" onClick={onOpenTeleprompter}>
          提词器
        </button>
        <button
          type="button"
          className="pl-btn"
          onClick={() => void navigator.clipboard.writeText(exportWritingMarkdown(doc))}
        >
          导出 MD
        </button>
        {status === "ready_to_shoot" ? (
          <button type="button" className="pl-btn" onClick={() => onChange(setWritingStatus(doc, "draft"))}>
            改回草稿
          </button>
        ) : (
          <button type="button" className="pl-btn pl-btn--primary" onClick={markReady}>
            定稿
          </button>
        )}
        <button type="button" className="pl-btn" onClick={onClose}>
          编辑台
        </button>
      </div>
    </div>
  );
}

export function WritingReviewPanel({
  doc,
  onChange,
  onGoStage,
}: {
  doc: PipelineDoc;
  onChange: (next: PipelineDoc) => void;
  onGoStage: (s: StageId) => void;
}) {
  const rows = reviewCheckState(doc);
  const done = rows.filter((r) => r.ok).length;
  return (
    <details className="pl-review-panel">
      <summary>
        开拍前检查 {done}/{rows.length}
      </summary>
      <ul className="pl-review-list">
        {rows.map((r) => (
          <li key={r.id} className={r.ok ? "is-ok" : ""}>
            <label>
              <input
                type="checkbox"
                checked={r.ok}
                onChange={(e) => onChange(setReviewManual(doc, r.id as ReviewCheckId, e.target.checked))}
              />
              {r.label}
            </label>
            {!r.ok && (
              <button type="button" className="pl-btn pl-btn--ghost" onClick={() => onGoStage(r.stage)}>
                去补
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function TopicInbox({ onApply }: { onApply: (title: string, note: string) => void }) {
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const { title, note } = parseTopicFromMarkdown(await files[0].text());
    if (title) onApply(title, note);
  };
  return (
    <label className="pl-topic-inbox">
      <span>从 Markdown 导入选题</span>
      <input type="file" accept=".md,.txt" className="pl-file" onChange={(e) => void onFiles(e.target.files)} />
    </label>
  );
}

export function AiImportDialog({
  open,
  doc,
  stage,
  onClose,
  onApply,
}: {
  open: boolean;
  doc: PipelineDoc;
  stage: StageId;
  onClose: () => void;
  onApply: (next: PipelineDoc, go: StageId) => void;
}) {
  const defaultTarget: AiImportTarget =
    stage === "viewpoint" ? "viewpoint" : stage === "proof" ? "proof" : stage === "script" ? "script" : "voiceover";
  const [target, setTarget] = useState<AiImportTarget>(defaultTarget);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTarget(defaultTarget);
      setErr(null);
    }
  }, [open, defaultTarget]);

  if (!open) return null;

  return (
    <div className="pl-modal-backdrop" role="dialog" aria-modal="true">
      <div className="pl-modal">
        <h3>粘贴导入</h3>
        <select className="pl-input" value={target} onChange={(e) => setTarget(e.target.value as AiImportTarget)}>
          <option value="viewpoint">观点</option>
          <option value="proof">证据列表</option>
          <option value="script">脚本段落</option>
          <option value="voiceover">口播全文</option>
        </select>
        <textarea className="pl-area" rows={10} value={text} onChange={(e) => setText(e.target.value)} />
        {err && <p className="pl-msg">{err}</p>}
        <div className="pl-row">
          <button type="button" className="pl-btn" onClick={onClose}>
            取消
          </button>
          <span className="pl-flex" />
          <button
            type="button"
            className="pl-btn pl-btn--primary"
            onClick={() => {
              const parsed = parseAiImport(text, target);
              if (typeof parsed === "string") {
                setErr(parsed);
                return;
              }
              onApply(mergeAiImport(doc, target, parsed), importStageForTarget(target));
            }}
          >
            导入
          </button>
        </div>
      </div>
    </div>
  );
}

export function Teleprompter({
  open,
  text,
  onClose,
}: {
  open: boolean;
  text: string;
  onClose: () => void;
}) {
  const [speed, setSpeed] = useState(1.2);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const el = scroller.current;
      if (el) el.scrollTop += speed * 30 * ((now - last) / 1000);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, speed]);

  if (!open) return null;

  return (
    <div className="pl-teleprompter" role="dialog" aria-modal="true">
      <header className="pl-teleprompter-head">
        <label>
          速度
          <input type="range" min={0} max={3} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
        </label>
        <button type="button" className="pl-btn pl-btn--primary" onClick={onClose}>
          退出
        </button>
      </header>
      <div ref={scroller} className="pl-teleprompter-body">
        {text.trim() || "暂无口播正文"}
      </div>
    </div>
  );
}