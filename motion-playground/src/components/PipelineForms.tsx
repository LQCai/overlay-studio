import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { GraphFormFocus } from "../pipeline/graphModel";
import { composeVoiceoverText, syncVoiceoverFromSegments } from "../pipeline/writing";
import { CONTENT_FORMS, CONTENT_FORM_SOURCE, findContentForm } from "../pipeline/content-forms";
import { FRAMEWORKS, findFramework } from "../pipeline/frameworks";
import { checkDraft, reviewClaim } from "../pipeline/flowcheck";
import { EVIDENCE_KINDS, GOALS, MATERIALS, OPENINGS, ROLES } from "../pipeline/options";
import {
  newId,
  type EvidenceKind,
  type MaterialKind,
  type OpeningType,
  type PipelineDoc,
  type ProofItem,
  type ScriptSegment,
  type SegmentRole,
  type StageId,
} from "../pipeline/types";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="pl-field">
      <span className="pl-label">{label}</span>
      {hint && <span className="pl-hint">{hint}</span>}
      {children}
    </label>
  );
}

/** 段落功能:按槽位或模板标签给一个默认值,人不改也能看 */
const autoRoleForSlot = (slotId: string): SegmentRole | undefined =>
  slotId === "hook" || slotId === "result" ? "opening" : slotId === "close" ? "ending" : undefined;

const autoRoleForStep = (label: string): SegmentRole =>
  label.startsWith("开头") ? "opening" : label.startsWith("结尾") ? "ending" : "argument";

const materialState = (n: number) =>
  n >= 3
    ? "够撑一个开头了(dbs-hook:3 类以上)"
    : n > 0
      ? "偏少,开头的冲击力会受限;再翻翻数据和故事"
      : "还没盘。dbs-hook:没有素材写不出好开头,先回去补";

const ADVANCED_LABELS: Partial<Record<StageId, string>> = {
  topic: "高级：内容形式 / JTBD / 素材 / 逻辑链",
  viewpoint: "高级：红线与边界",
  proof: "高级：证据类型 / 缺口 / 写法提示",
  script: "高级：框架 / 开场 / 段落槽位",
};

interface StageFormProps {
  doc: PipelineDoc;
  stage: StageId;
  onChange: (next: PipelineDoc) => void;
  srtCount: number;
  cardCount: number;
  graphFocus?: GraphFormFocus | null;
  /** 主流精简：核心字段优先，方法论进「高级」。写作页默认 true。 */
  compact?: boolean;
  nodeFocusOnly?: boolean;
}

/** 一段一张表单。页面和抽屉共用,两边不会各写一份而走样。 */
export function StageForm({
  doc,
  stage,
  onChange,
  srtCount,
  cardCount,
  graphFocus,
  compact = false,
  nodeFocusOnly = false,
}: StageFormProps) {
  const [pro, setPro] = useState(false);
  const advancedLabel = compact ? ADVANCED_LABELS[stage] : undefined;
  const simple = compact && !(pro && advancedLabel);
  const proofItems = doc.proof.items.filter(
    (it) => !nodeFocusOnly || graphFocus?.kind !== "proofItem" || graphFocus.ref === it.id,
  );
  const scriptSegments = doc.script.segments.filter(
    (seg) => !nodeFocusOnly || graphFocus?.kind !== "segment" || graphFocus.ref === seg.id,
  );
  const fw = useMemo(() => findFramework(doc.script.frameworkId), [doc.script.frameworkId]);
  const form = useMemo(() => findContentForm(doc.topic.contentForm), [doc.topic.contentForm]);
  const patch = <K extends keyof PipelineDoc>(key: K, value: PipelineDoc[K]) =>
    onChange({ ...doc, [key]: value } as PipelineDoc);

  const setSegment = (id: string, next: Partial<ScriptSegment>) =>
    patch("script", {
      ...doc.script,
      segments: doc.script.segments.map((s) => (s.id === id ? { ...s, ...next } : s)),
    });
  const addSegment = () =>
    patch("script", {
      ...doc.script,
      segments: [
        ...doc.script.segments,
        {
          id: newId("seg"),
          slotId: "",
          title: "",
          task: "",
          question: "",
          nextQuestion: "",
          why: "",
          draft: "",
        },
      ],
    });
  const removeSegment = (id: string) =>
    patch("script", { ...doc.script, segments: doc.script.segments.filter((s) => s.id !== id) });
  const moveSegment = (i: number, delta: number) => {
    const next = [...doc.script.segments];
    const j = i + delta;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    patch("script", { ...doc.script, segments: next });
  };
  const fillFromFramework = () => {
    if (!fw) return;
    const bySlot = new Map(doc.script.segments.map((s) => [s.slotId, s]));
    const bound = fw.slots.map((slot) => {
      const old = bySlot.get(slot.id);
      return old
        ? { ...old, title: old.title || slot.name, task: old.task || slot.task, role: old.role ?? autoRoleForSlot(slot.id) }
        : {
            id: newId("seg"),
            slotId: slot.id,
            title: slot.name,
            task: slot.task,
            question: "",
            nextQuestion: "",
            why: "",
            role: autoRoleForSlot(slot.id),
            draft: "",
          };
    });
    // 没绑槽位的自由段原样留在后面:框架是骨架,不是牢笼。
    const free = doc.script.segments.filter((s) => !s.slotId);
    patch("script", { ...doc.script, segments: [...bound, ...free] });
  };
  // 按选题定下的内容形式,把话术模板铺成段落。同名的段落复用,已经写的字不丢。
  const fillFromContentForm = () => {
    if (!form) return;
    const labels = new Set(form.steps.map((s) => s.label));
    const byTitle = new Map(doc.script.segments.map((s) => [s.title, s]));
    const made = form.steps.map((step) => {
      const old = byTitle.get(step.label);
      if (old)
        return {
          ...old,
          task: old.task || step.pattern,
          role: old.role ?? autoRoleForStep(step.label),
        };
      return {
        id: newId("seg"),
        slotId: "",
        title: step.label,
        task: step.pattern,
        question: "",
        nextQuestion: "",
        why: `按内容形式「${form.name}」的话术模板`,
        role: autoRoleForStep(step.label),
        draft: "",
      };
    });
    const rest = doc.script.segments.filter((s) => !labels.has(s.title));
    patch("script", { ...doc.script, segments: [...rest, ...made] });
  };

  const setItem = (id: string, next: Partial<ProofItem>) =>
    patch("proof", {
      ...doc.proof,
      items: doc.proof.items.map((it) => (it.id === id ? { ...it, ...next } : it)),
    });
  const addItem = () =>
    patch("proof", {
      ...doc.proof,
      items: [...doc.proof.items, { id: newId("ev"), claim: "", source: "", kind: "observation", verified: false }],
    });
  const removeItem = (id: string) =>
    patch("proof", { ...doc.proof, items: doc.proof.items.filter((it) => it.id !== id) });

  const toggleMaterial = (id: MaterialKind) => {
    const has = doc.topic.materials.includes(id);
    patch("topic", {
      ...doc.topic,
      materials: has ? doc.topic.materials.filter((m) => m !== id) : [...doc.topic.materials, id],
    });
  };
  const claimHits = stage === "viewpoint" ? reviewClaim(doc.viewpoint.claim) : [];
  const voHits = stage === "voiceover" ? checkDraft(doc.voiceover.text).slice(0, 5) : [];

  const focusId = useMemo(() => {
    if (!graphFocus || graphFocus.kind === "idea" || graphFocus.kind === "stage") return null;
    if (graphFocus.kind === "proofItem" && graphFocus.ref) return `pl-focus-proof-${graphFocus.ref}`;
    if (graphFocus.kind === "segment" && graphFocus.ref) return `pl-focus-segment-${graphFocus.ref}`;
    if (graphFocus.kind === "topic") return "pl-focus-topic";
    if (graphFocus.kind === "viewpoint") return "pl-focus-viewpoint";
    if (graphFocus.kind === "voiceover") return "pl-focus-voiceover";
    return null;
  }, [graphFocus]);

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(focusId);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusId, stage]);

  const focusClass = (hit: boolean) => (hit ? " is-graph-focus" : "");

  return (
    <>
      {advancedLabel && (
        <button
          type="button"
          className="pl-btn pl-btn--ghost pl-pro-toggle"
          aria-expanded={pro}
          onClick={() => setPro((v) => !v)}
        >
          {pro ? "收起高级字段" : advancedLabel}
        </button>
      )}

      {stage === "topic" && (
        <div id="pl-focus-topic" className={`pl-focus-anchor${focusClass(graphFocus?.kind === "topic")}`}>
          <Field label="这期讲什么" hint="一句话标题">
            <input
              className="pl-input"
              placeholder="例:为什么最近闲鱼新发的链接,曝光都是 0?"
              value={doc.topic.title}
              onChange={(e) => patch("topic", { ...doc.topic, title: e.target.value })}
            />
          </Field>

          {simple && (
            <Field label="补充" hint="可选：给谁看、素材从哪来">
              <textarea
                className="pl-area"
                rows={2}
                value={doc.topic.note}
                onChange={(e) => patch("topic", { ...doc.topic, note: e.target.value })}
              />
            </Field>
          )}

          {!simple && (
          <>
          <section className="pl-section">
            <div className="pl-section-head">
              <b>内容形式</b>
              <span className="pl-hint">{CONTENT_FORM_SOURCE};选一种当这一期的口播骨架</span>
            </div>
            <div className="pl-formpick" role="radiogroup" aria-label="内容形式">
              {CONTENT_FORMS.map((f) => {
                const on = doc.topic.contentForm === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    title={on ? "再点一次取消" : f.logic}
                    className={`pl-formpick-item ${on ? "is-on" : ""}`}
                    onClick={() =>
                      patch("topic", { ...doc.topic, contentForm: on ? undefined : f.id })
                    }
                  >
                    <b>{f.name}</b>
                    <span>{f.scenes.join(" · ")}</span>
                  </button>
                );
              })}
            </div>
            {form ? (
              <div className="pl-formdetail">
                <div className="pl-formdetail-row">
                  <b>适合场景</b> {form.scenes.join(" / ")}
                </div>
                <div className="pl-formdetail-row">
                  <b>核心逻辑</b> {form.logic}
                </div>
                <div className="pl-formdetail-row">
                  <b>话术模板</b>
                </div>
                <ol className="pl-formdetail-steps">
                  {form.steps.map((s) => (
                    <li key={s.label}>
                      <b>{s.label}</b>
                      {s.pattern}
                    </li>
                  ))}
                </ol>
                <div className="pl-formdetail-row pl-formdetail-example">
                  <b>示例</b>
                  {form.example}
                </div>
              </div>
            ) : (
              <div className="pl-hint">还没选。10 种各自标了适合场景,选了之后脚本段会带上它的话术模板。</div>
            )}
          </section>

          <section className="pl-section">
            <div className="pl-section-head">
              <b>观众的任务</b>
              <span className="pl-hint">dbs-jtbd:当我处于 [情境],想要 [推进的进展],以便 [得到的结果]</span>
            </div>
            <div className="pl-jtbd">
              <label className="pl-jtbd-row">
                <span className="pl-jtbd-k">当</span>
                <input
                  className="pl-input"
                  placeholder="观众的具体处境,不写人群标签。例:新链接发出去 24 小时,曝光停在个位数"
                  value={doc.topic.situation}
                  onChange={(e) => patch("topic", { ...doc.topic, situation: e.target.value })}
                />
              </label>
              <label className="pl-jtbd-row">
                <span className="pl-jtbd-k">想要</span>
                <input
                  className="pl-input"
                  placeholder="推进的进展,写成变化。例:分清是链接被审核了,还是流量池变小了"
                  value={doc.topic.progress}
                  onChange={(e) => patch("topic", { ...doc.topic, progress: e.target.value })}
                />
              </label>
              <label className="pl-jtbd-row">
                <span className="pl-jtbd-k">以便</span>
                <input
                  className="pl-input"
                  placeholder="得到的结果。例:知道下一步该改主图还是再等 24 小时"
                  value={doc.topic.outcome}
                  onChange={(e) => patch("topic", { ...doc.topic, outcome: e.target.value })}
                />
              </label>
            </div>
            {(doc.topic.situation.trim() || doc.topic.progress.trim() || doc.topic.outcome.trim()) && (
              <p className="pl-jtbd-preview">
                当{doc.topic.situation.trim() || "……"},想要{doc.topic.progress.trim() || "……"},以便
                {doc.topic.outcome.trim() || "……"}。
              </p>
            )}
          </section>

          <section className="pl-section">
            <div className="pl-section-head">
              <b>开头素材盘点</b>
              <span className="pl-hint">dbs-hook:五类里占 3 类以上,才撑得起一个抓人的开头</span>
            </div>
            <div className="pl-materials">
              {MATERIALS.map((m) => {
                const on = doc.topic.materials.includes(m.id);
                return (
                  <label key={m.id} className={`pl-material ${on ? "is-on" : ""}`}>
                    <input type="checkbox" checked={on} onChange={() => toggleMaterial(m.id)} />
                    <span>
                      <b>{m.name}</b>
                      <em>{m.desc}</em>
                    </span>
                  </label>
                );
              })}
            </div>
            <div className={`pl-materials-state ${doc.topic.materials.length >= 3 ? "is-ok" : ""}`}>
              已备 {doc.topic.materials.length} / 5 类 · {materialState(doc.topic.materials.length)}
            </div>
          </section>

          <Field label="备注" hint="给谁看、为什么现在做这一期、素材出处">
            <textarea
              className="pl-area"
              rows={4}
              value={doc.topic.note}
              onChange={(e) => patch("topic", { ...doc.topic, note: e.target.value })}
            />
          </Field>
          </>
          )}
        </div>
      )}

      {stage === "viewpoint" && (
        <div
          id="pl-focus-viewpoint"
          className={`pl-focus-anchor${focusClass(graphFocus?.kind === "viewpoint")}`}
        >
          <Field label="核心观点" hint={simple ? "全片只留这一句" : "一篇只留一个核心主张"}>
            <textarea
              className="pl-area"
              rows={3}
              value={doc.viewpoint.claim}
              onChange={(e) => patch("viewpoint", { ...doc.viewpoint, claim: e.target.value })}
            />
          </Field>
          {claimHits.length > 0 && (
            <ul className="pl-flowhints">
              {claimHits.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
          <div className="pl-field">
            <span className="pl-label">看完希望观众</span>
            {!simple && <span className="pl-hint">选一个主要动作</span>}
            <div className="pl-chips" role="radiogroup" aria-label="观众看完做什么">
              {GOALS.map((g) => {
                const on = doc.viewpoint.goal === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`pl-chip ${on ? "is-on" : ""}`}
                    onClick={() =>
                      patch("viewpoint", { ...doc.viewpoint, goal: on ? undefined : g.id })
                    }
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </div>
          {!simple && (
            <Field label="红线" hint="不能说的话、没核实的数字">
              <textarea
                className="pl-area"
                rows={4}
                value={doc.viewpoint.redlines}
                onChange={(e) => patch("viewpoint", { ...doc.viewpoint, redlines: e.target.value })}
              />
            </Field>
          )}
        </div>
      )}

      {stage === "proof" && (
        <>
          {!simple && (
            <div className="pl-note">每条写清说法和来源；能核实就勾选。</div>
          )}
          {proofItems.map((it) => (
            <div
              className={`pl-card${focusClass(graphFocus?.kind === "proofItem" && graphFocus.ref === it.id)}`}
              key={it.id}
              id={`pl-focus-proof-${it.id}`}
            >
              <Field label={simple ? "说法" : "这条证据支撑哪个说法"}>
                <input
                  className="pl-input"
                  placeholder="你准备在片子里怎么讲"
                  value={it.claim}
                  onChange={(e) => setItem(it.id, { claim: e.target.value })}
                />
              </Field>
              <Field label="来源">
                <input
                  className="pl-input"
                  placeholder="公告 / 实测 / 访谈"
                  value={it.source}
                  onChange={(e) => setItem(it.id, { source: e.target.value })}
                />
              </Field>
              <div className="pl-row">
                {!simple && (
                  <select
                    className="pl-input"
                    value={it.kind}
                    onChange={(e) => setItem(it.id, { kind: e.target.value as EvidenceKind })}
                  >
                    {EVIDENCE_KINDS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                )}
                <label className="pl-check">
                  <input
                    type="checkbox"
                    checked={it.verified}
                    onChange={(e) => setItem(it.id, { verified: e.target.checked })}
                  />
                  已核实
                </label>
                <span className="pl-flex" />
                <button className="pl-btn pl-btn--ghost" onClick={() => removeItem(it.id)}>
                  删掉
                </button>
              </div>
            </div>
          ))}
          <button className="pl-btn" onClick={addItem}>
            + 证据
          </button>
          {!simple && (
            <Field label="还缺什么">
              <textarea
                className="pl-area"
                rows={3}
                value={doc.proof.gaps}
                onChange={(e) => patch("proof", { ...doc.proof, gaps: e.target.value })}
              />
            </Field>
          )}
        </>
      )}

      {stage === "script" && (
        <>
          {!simple && (
          <>
          <div className="pl-row">
            <Field label="内容框架" hint="不选也能写:自由分段,关卡不拦">
              <select
                className="pl-input"
                value={doc.script.frameworkId ?? ""}
                onChange={(e) => patch("script", { ...doc.script, frameworkId: e.target.value || undefined })}
              >
                <option value="">不选框架(自由分段)</option>
                {FRAMEWORKS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="开场类型">
              <select
                className="pl-input"
                value={doc.script.openingType ?? ""}
                onChange={(e) =>
                  patch("script", {
                    ...doc.script,
                    openingType: (e.target.value || undefined) as OpeningType | undefined,
                  })
                }
              >
                <option value="">没定</option>
                {OPENINGS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {form && (
            <div className="pl-formref">
              <div className="pl-formref-head">
                <b>内容形式 · {form.name}</b>
                <span className="pl-hint">{form.logic}</span>
                <span className="pl-flex" />
                <button type="button" className="pl-btn" onClick={fillFromContentForm}>
                  按内容形式套模板
                </button>
              </div>
              <ol className="pl-formdetail-steps">
                {form.steps.map((s) => (
                  <li key={s.label}>
                    <b>{s.label}</b>
                    {s.pattern}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {fw && (
            <div className="pl-note">
              <b>{fw.name}</b> {fw.summary}
              <button className="pl-btn" onClick={fillFromFramework}>
                按框架生成段落
              </button>
            </div>
          )}
          </>
          )}

          {scriptSegments.map((seg, i) => {
            const fullIndex = doc.script.segments.findIndex((s) => s.id === seg.id);
            const segIndex = fullIndex >= 0 ? fullIndex : i;
            const slot = fw?.slots.find((s) => s.id === seg.slotId);
            const prevQuestion =
              segIndex > 0 ? doc.script.segments[segIndex - 1].nextQuestion.trim() : "";
            const draftHits = checkDraft(seg.draft);
            return (
              <div
                className={`pl-card${focusClass(graphFocus?.kind === "segment" && graphFocus.ref === seg.id)}`}
                key={seg.id}
                id={`pl-focus-segment-${seg.id}`}
              >
                <div className="pl-row">
                  <span className="pl-idx">{segIndex + 1}</span>
                  <input
                    className="pl-input"
                    placeholder="段名"
                    value={seg.title}
                    onChange={(e) => setSegment(seg.id, { title: e.target.value })}
                  />
                  {!simple && (
                    <select
                      className="pl-input"
                      value={seg.slotId}
                      onChange={(e) => setSegment(seg.id, { slotId: e.target.value })}
                    >
                      <option value="">不绑槽位</option>
                      {fw?.slots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button className="pl-btn pl-btn--ghost" onClick={() => moveSegment(segIndex, -1)}>
                    ↑
                  </button>
                  <button className="pl-btn pl-btn--ghost" onClick={() => moveSegment(segIndex, 1)}>
                    ↓
                  </button>
                  <button className="pl-btn pl-btn--ghost" onClick={() => removeSegment(seg.id)}>
                    删
                  </button>
                </div>

                <Field label={simple ? "口播草稿" : "草稿"}>
                  <textarea
                    className="pl-area"
                    rows={simple ? 8 : 4}
                    value={seg.draft}
                    onChange={(e) => setSegment(seg.id, { draft: e.target.value })}
                  />
                </Field>

                {!simple && slot && (
                  <div className="pl-ref">
                    <div>
                      <b>任务</b> {slot.task} · <b>占比</b> {slot.share}
                    </div>
                    <div>
                      <b>句式</b> {slot.pattern}
                    </div>
                    <div>
                      <b>原句</b>({slot.source}) {slot.example}
                    </div>
                    <div className="pl-anti">
                      <b>反例</b> {slot.antiExample}
                    </div>
                  </div>
                )}
                {!simple && !slot && seg.task && (
                  <div className="pl-ref">
                    <div>
                      <b>句式</b> {seg.task}
                    </div>
                  </div>
                )}

                {!simple && (
                  <>
                {!seg.slotId && (
                  <Field label="偏离槽位的原因">
                    <input
                      className="pl-input"
                      value={seg.why}
                      onChange={(e) => setSegment(seg.id, { why: e.target.value })}
                    />
                  </Field>
                )}
                {prevQuestion && (
                  <div className="pl-continue">
                    <span className="pl-hint">上段遗留:{prevQuestion}</span>
                    {prevQuestion !== seg.question.trim() && (
                      <button
                        type="button"
                        className="pl-btn pl-btn--ghost"
                        onClick={() => setSegment(seg.id, { question: prevQuestion })}
                      >
                        承接
                      </button>
                    )}
                  </div>
                )}
                <Field label="本段回答的问题">
                  <input
                    className="pl-input"
                    value={seg.question}
                    onChange={(e) => setSegment(seg.id, { question: e.target.value })}
                  />
                </Field>
                {segIndex < doc.script.segments.length - 1 && (
                  <Field label="留给下一段的问题">
                    <input
                      className="pl-input"
                      value={seg.nextQuestion}
                      onChange={(e) => setSegment(seg.id, { nextQuestion: e.target.value })}
                    />
                  </Field>
                )}
                  </>
                )}
                {draftHits.length > 0 && (
                  <ul className="pl-flowhints">
                    {draftHits.map((h, k) => (
                      <li key={k}>{h}</li>
                    ))}
                  </ul>
                )}
                {!simple && seg.draft.trim().length >= 10 && draftHits.length === 0 && (
                  <div className="pl-hint pl-hint--ok">口播体检通过</div>
                )}
                {!simple && segIndex === 0 && (
                  <details className="pl-hook">
                    <summary>开头自检 6 项</summary>
                    <ul className="pl-issues">
                      <li>独立性:不看标题,能理解吗?</li>
                      <li>Hook:前 5 秒有抓手吗?数据 / 金句 / 反差 / 痛点</li>
                      <li>悬念:有没有直接给答案?</li>
                      <li>可信度:为什么听你讲?</li>
                      <li>口播友好:能直接念出来吗?不自问自答、不书面语</li>
                      <li>匹配度:开头承诺的,正文能兑现吗?</li>
                    </ul>
                  </details>
                )}
              </div>
            );
          })}
          <button className="pl-btn" onClick={addSegment}>
            + 段落
          </button>
        </>
      )}

      {stage === "voiceover" && (
        <div
          id="pl-focus-voiceover"
          className={`pl-focus-anchor${focusClass(graphFocus?.kind === "voiceover")}`}
        >
          <div className="pl-row">
            <span className="pl-hint">段落合成 {composeVoiceoverText(doc).length} 字</span>
            <span className="pl-flex" />
            <button type="button" className="pl-btn" onClick={() => onChange(syncVoiceoverFromSegments(doc))}>
              从段落合成
            </button>
          </div>
          <Field label="全文口播" hint="可直接提词器念">
            <textarea
              className="pl-area pl-area--tall"
              rows={simple ? 12 : 18}
              value={doc.voiceover.text}
              onChange={(e) => patch("voiceover", { text: e.target.value })}
            />
          </Field>
          {voHits.length > 0 && (
            <ul className="pl-flowhints">
              {voHits.map((h, k) => (
                <li key={k}>{h}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {stage === "subtitle" && (
        <>
          <div className="pl-note">
            字幕是唯一的时间真相,时间不在这里改。当前工程:<b>{srtCount}</b> 条字幕。
          </div>
          <Field label="备注" hint="哪句对不上、哪句要重录">
            <textarea
              className="pl-area"
              rows={6}
              value={doc.subtitle.note}
              onChange={(e) => patch("subtitle", { note: e.target.value })}
            />
          </Field>
        </>
      )}

      {stage === "arrange" && (
        <>
          <div className="pl-note">
            卡片在时间轴上配,这里只记想法。当前工程:<b>{cardCount}</b> 张卡。
          </div>
          <Field label="备注" hint="哪一段配什么卡、哪张卡要重做">
            <textarea
              className="pl-area"
              rows={6}
              value={doc.arrange.note}
              onChange={(e) => patch("arrange", { note: e.target.value })}
            />
          </Field>
        </>
      )}

      {stage === "publish" && (
        <>
          <Field label="标题" hint="30 字以内">
            <input
              className="pl-input"
              value={doc.publish.title}
              onChange={(e) => patch("publish", { ...doc.publish, title: e.target.value })}
            />
          </Field>
          <Field label="备选标题" hint="一行一个">
            <textarea
              className="pl-area"
              rows={3}
              value={doc.publish.altTitles}
              onChange={(e) => patch("publish", { ...doc.publish, altTitles: e.target.value })}
            />
          </Field>
          <Field label="简介">
            <textarea
              className="pl-area"
              rows={5}
              value={doc.publish.description}
              onChange={(e) => patch("publish", { ...doc.publish, description: e.target.value })}
            />
          </Field>
          <Field label="标签">
            <input
              className="pl-input"
              value={doc.publish.tags}
              onChange={(e) => patch("publish", { ...doc.publish, tags: e.target.value })}
            />
          </Field>
          <Field label="评论区引导" hint="让观众留言的那一句">
            <textarea
              className="pl-area"
              rows={3}
              value={doc.publish.commentPrompt}
              onChange={(e) => patch("publish", { ...doc.publish, commentPrompt: e.target.value })}
            />
          </Field>
        </>
      )}

      {stage === "review" && (
        <>
          <Field label="发布日期">
            <input
              className="pl-input"
              value={doc.review.publishedAt}
              onChange={(e) => patch("review", { ...doc.review, publishedAt: e.target.value })}
            />
          </Field>
          <Field label="播放量" hint="先记数,别凭印象">
            <input
              className="pl-input"
              value={doc.review.plays}
              onChange={(e) => patch("review", { ...doc.review, plays: e.target.value })}
            />
          </Field>
          <Field label="下期改什么" hint="哪一槽没填好、哪个开场没留住人">
            <textarea
              className="pl-area"
              rows={8}
              value={doc.review.notes}
              onChange={(e) => patch("review", { ...doc.review, notes: e.target.value })}
            />
          </Field>
        </>
      )}
    </>
  );
}
