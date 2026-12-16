import { useEffect, useRef, useState } from "react";
import { revealProjectFolder, type WorkspaceMeta } from "../overlay/workspace";

interface Props {
  currentId?: string;
  currentPath?: string;
  currentName: string;
  projects: WorkspaceMeta[];
  onSwitch: (projectId: string, path: string) => void | Promise<void>;
  onCreate: (name: string) => void | Promise<void>;
  onRename: (projectId: string, name: string) => void | Promise<void>;
  onClose: () => void;
}

function fmtWhen(ms?: number) {
  if (!ms) return "";
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function isCurrent(p: WorkspaceMeta, currentId?: string, currentPath?: string) {
  if (currentPath && p.path) return p.path === currentPath;
  return Boolean(currentId && p.projectId === currentId);
}

export function ProjectSwitcher({
  currentId,
  currentPath,
  currentName,
  projects,
  onSwitch,
  onCreate,
  onRename,
  onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("未命名工程");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="project-dialog"
      aria-labelledby="switcher-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id="switcher-heading">本地工程</h2>
      <p className="project-switcher-current">
        当前：<strong>{currentName || "未命名工程"}</strong>
      </p>
      <ul className="project-switcher-list" aria-label="工程列表">
        {projects.length ? (
          projects.map((p) => {
            const active = isCurrent(p, currentId, currentPath);
            const editing = editingId === p.projectId;
            const startRename = () => {
              setEditName(p.projectName);
              setEditingId(p.projectId);
              setError("");
              setHint("");
            };
            const submitRename = async () => {
              const clean = editName.trim();
              if (!clean || clean === p.projectName) {
                setEditingId(null);
                return;
              }
              setBusy(true);
              setError("");
              setHint("");
              try {
                await onRename(p.projectId, clean);
                setEditingId(null);
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
              } finally {
                setBusy(false);
              }
            };
            return (
              <li key={p.path || p.projectId} className="project-switcher-row">
                {editing ? (
                  <form
                    className="project-switcher-rename"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitRename();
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
                    <button className="tb-btn tb-btn--primary" type="submit" disabled={busy || !editName.trim()}>
                      保存
                    </button>
                    <button className="tb-btn" type="button" disabled={busy} onClick={() => setEditingId(null)}>
                      取消
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className={`project-switcher-item${active ? " is-on" : ""}`}
                      disabled={busy}
                      onClick={async () => {
                        if (active || !p.path) return;
                        setBusy(true);
                        setError("");
                        try {
                          await onSwitch(p.projectId, p.path);
                          onClose();
                        } catch (e) {
                          setError(e instanceof Error ? e.message : String(e));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <span className="project-switcher-name">{p.projectName}</span>
                      <span className="project-switcher-folder">{p.folderName || "—"}</span>
                      <span className="project-switcher-meta">{fmtWhen(p.updatedAt)}</span>
                    </button>
                    <button
                      type="button"
                      className="project-switcher-open"
                      aria-label="重命名工程"
                      title="重命名工程"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        startRename();
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                        <path
                          fill="currentColor"
                          d="M13.4 3.6a1.5 1.5 0 0 1 2.1 0l.9.9a1.5 1.5 0 0 1 0 2.1l-8.6 8.6-3.3.7.7-3.3 8.2-9Zm1 1.4-1.2 1.2 1.6 1.6 1.2-1.2-1.6-1.6Zm-2.5 2.5-5.8 6.3-.4 1.6 1.6-.3 6.2-6-1.6-1.6Z"
                        />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="project-switcher-open"
                      aria-label="在资源管理器中打开工程文件夹"
                      title="在资源管理器中打开工程文件夹"
                      disabled={busy}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (!p.path) {
                          setError("该工程没有磁盘路径");
                          return;
                        }
                        setError("");
                        setHint("");
                        try {
                          await revealProjectFolder(p.projectId, p.path);
                          setHint("已在资源管理器中打开");
                        } catch (err) {
                          setError(err instanceof Error ? err.message : String(err));
                        }
                      }}
                    >
                      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                        <path
                          fill="currentColor"
                          d="M3 5.5A1.5 1.5 0 0 1 4.5 4H8l1.2 1.2H15.5A1.5 1.5 0 0 1 17 6.7v7.8A1.5 1.5 0 0 1 15.5 16h-11A1.5 1.5 0 0 1 3 14.5v-9Z"
                        />
                      </svg>
                    </button>
                  </>
                )}
              </li>
            );
          })
        ) : (
          <li className="project-switcher-empty">还没有工程文件夹，先新建一个。</li>
        )}
      </ul>
      <form
        className="project-switcher-new"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setBusy(true);
          setError("");
          try {
            await onCreate(name.trim());
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          新建工程
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="tb-btn tb-btn--primary" type="submit" disabled={busy || !name.trim()}>
          创建并打开
        </button>
      </form>
      {hint && <p className="project-switcher-hint">{hint}</p>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" className="tb-btn" disabled={busy} onClick={onClose}>
          关闭
        </button>
      </footer>
    </dialog>
  );
}