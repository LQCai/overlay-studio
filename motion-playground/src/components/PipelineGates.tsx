import { useMemo, useState } from "react";
import { runGates } from "../pipeline/gates";
import type { GateId, PipelineDoc } from "../pipeline/types";

interface Props {
  doc: PipelineDoc;
  onChange: (next: PipelineDoc) => void;
  /** 只显示这几道关:写作页看 G1/G2,抽屉看 G3。 */
  gateIds: readonly GateId[];
  /** 写作页默认收起,先把位置让给表单;抽屉里只有一道关,默认展开。 */
  defaultOpen?: boolean;
}

/** 关卡是软提示:列问题、可以跳过,但跳过要写理由。 */
export function GateStrip({ doc, onChange, gateIds, defaultOpen = true }: Props) {
  const gates = useMemo(() => runGates(doc), [doc]);
  const [open, setOpen] = useState(defaultOpen);

  const skip = (id: GateId, reason: string | undefined) => {
    const next = { ...doc.gateSkips };
    if (reason === undefined) delete next[id];
    else next[id] = reason;
    onChange({ ...doc, gateSkips: next });
  };

  return (
    <section className="pl-gates">
      {gates
        .filter((g) => gateIds.includes(g.id))
        .map((g) => (
          <div
            key={g.id}
            className={`pl-gate ${g.skipped ? "is-skipped" : g.issues.length ? "has-issues" : "is-ok"}`}
          >
            <div className="pl-gate-head">
              <button
                className="pl-gate-toggle"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                title={open ? "收起问题列表" : "展开问题列表"}
              >
                <b>{g.title}</b>
                <span className="pl-hint">{g.hint}</span>
                <span className="pl-gate-state">
                  {g.skipped ? "已跳过" : g.issues.length ? `${g.issues.length} 条待处理` : "通过"}
                </span>
                <span className="pl-chevron">{open ? "⌃" : "⌄"}</span>
              </button>
              <span className="pl-flex" />
              <button
                className="pl-btn pl-btn--ghost"
                onClick={() => skip(g.id, g.skipped === undefined ? "" : undefined)}
              >
                {g.skipped === undefined ? "跳过" : "恢复检查"}
              </button>
            </div>
            {g.skipped !== undefined && (
              <input
                className="pl-input"
                placeholder="为什么这一期不看这道关(空着等于没跳过)"
                value={g.skipped}
                onChange={(e) => skip(g.id, e.target.value)}
              />
            )}
            {open && !g.skipped && g.issues.length > 0 && (
              <ul className="pl-issues">
                {g.issues.map((it, i) => (
                  <li key={`${it.rule}-${i}`}>
                    <code>{it.rule}</code> {it.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
    </section>
  );
}
