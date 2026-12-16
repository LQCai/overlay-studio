import { useState } from "react";
import type { WorkspaceMeta } from "../overlay/workspace";

interface Props {
  projects: WorkspaceMeta[];
  activeId?: string;
  ready: boolean;
  onCreate: (name: string) => void;
  onOpen: (projectId: string, path?: string) => void;
  onReveal: (projectId: string, path?: string) => void;
  onRename: (projectId: string, name: string) => void | Promise<void>;
  onDemo: () => void;
}

function fmtWhen(ms?: number) {
  if (!ms) return "";
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

/** 应用首页:有工程时启动会直接进上次那个,这里是「返回首页」看到的工程总览。 */
export function StudioHome({ projects, activeId, ready, onCreate, onOpen, onReveal, onRename, onDemo }: Props) {
  const [name, setName] = useState("未命名工程");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const run = async (fn: () => void) => {
    setBusy(true);
    setError("");
    try {
      await Promise.resolve(fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="studio-home">
      <header className="home-hero">
        <div className="home-brand">
          OVERLAY<em>/</em>STUDIO
          <span>本地动效编辑台</span>
        </div>
        <h1>把口播字幕，变成可编辑的动效编排</h1>
        <p className="home-lede">
          导入 SRT → 生成或导入编排 → 叠上口播视频 → 导出透明 MOV。
          <br />
          每一步都能在编辑台里继续微调，不需要重新走一遍流程。
        </p>
        <div className="home-actions">
          <form
            className="home-create"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = name.trim();
              if (!clean) return;
              void run(() => onCreate(clean));
            }}
          >
            <label htmlFor="home-project-name">新工程名称</label>
            <div className="home-create-row">
              <input
                id="home-project-name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                placeholder="未命名工程"
              />
              <button
                className="tb-btn tb-btn--primary"
                type="submit"
                disabled={!ready || busy || !name.trim()}
              >
                创建并进入向导
              </button>
            </div>
          </form>
          <button className="tb-btn" disabled={!ready || busy} onClick={() => void run(onDemo)}>
            试试内置示例
          </button>
        </div>
        {error && <p className="home-error" role="alert">{error}</p>}
      </header>

      <section className="home-projects">
        <div className="home-section-head">
          <h2>本地工程</h2>
          <span>{ready ? `${projects.length} 个` : "读取中…"}</span>
        </div>
        {!ready ? (
          <p className="home-empty">正在读取本地工程…</p>
        ) : projects.length === 0 ? (
          <div className="home-empty">
            <strong>还没有工程</strong>
            <span>填一个名字点「创建并进入向导」，或者直接载入内置示例看看效果。</span>
          </div>
        ) : (
          <ul className="home-grid">
            {projects.map((p) => {
              const active = activeId === p.projectId;
              const editing = editingId === p.projectId;
              const startRename = () => {
                setEditName(p.projectName);
                setEditingId(p.projectId);
                setError("");
              };
              const submitRename = () => {
                const clean = editName.trim();
                if (!clean || clean === p.projectName) {
                  setEditingId(null);
                  return;
                }
                void run(async () => {
                  await onRename(p.projectId, clean);
                  setEditingId(null);
                });
              };
              return (
                <li key={p.path || p.projectId} className={`home-card${active ? " is-active" : ""}`}>
                  <div className="home-card-head">
                    {editing ? (
                      <form
                        className="home-card-rename"
                        onSubmit={(e) => {
                          e.preventDefault();
                          submitRename();
                        }}
                      >
                        <input
                          autoFocus
                          aria-label="工程名称"
                          value={editName}
                          maxLength={80}
                          disabled={busy}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              e.preventDefault();
                              if (!busy) setEditingId(null);
                            }
                          }}
                        />
                      </form>
                    ) : (
                      <strong>{p.projectName}</strong>
                    )}
                    {active && <span className="home-badge">上次打开</span>}
                  </div>
                  <span className="home-card-path" title={p.path}>{p.folderName || "—"}</span>
                  <span className="home-card-time">{fmtWhen(p.updatedAt) || "—"}</span>
                  <div className="home-card-actions">
                    {editing ? (
                      <>
                        <button
                          className="tb-btn tb-btn--primary"
                          type="button"
                          disabled={busy || !editName.trim()}
                          onClick={submitRename}
                        >
                          保存
                        </button>
                        <button
                          className="tb-btn"
                          type="button"
                          disabled={busy}
                          onClick={() => setEditingId(null)}
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="tb-btn tb-btn--primary" onClick={() => void run(() => onOpen(p.projectId, p.path))}>
                          打开
                        </button>
                        <button className="tb-btn" onClick={() => void run(() => onReveal(p.projectId, p.path))}>
                          文件夹
                        </button>
                        <button className="tb-btn" disabled={busy} onClick={startRename}>
                          重命名
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="home-foot">
        工程保存在 <code>motion-playground/exports/projects/</code>，全部在本机，不上传。
      </footer>
    </div>
  );
}
