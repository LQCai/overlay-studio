/**
 * 流水线文件的读写:切工程时载入,改了之后 800ms 落盘。
 *
 * 冲突(409)不自动重试:磁盘上那份可能是别的窗口或别的工具刚写的,自动盖掉等于丢东西。
 * 交给用户点「重新载入」。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { emptyPipeline, parsePipeline, type PipelineDoc } from "./types";

export type PipelineStatus = "idle" | "loading" | "ready" | "saving" | "conflict" | "error";

export interface PipelineFileState {
  doc: PipelineDoc | null;
  status: PipelineStatus;
  message: string | null;
  setDoc: (next: PipelineDoc) => void;
  reload: () => void;
}

const SAVE_MS = 800;

export function usePipelineFile(projectId?: string): PipelineFileState {
  const [doc, setDocState] = useState<PipelineDoc | null>(null);
  const [status, setStatus] = useState<PipelineStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const docRef = useRef<PipelineDoc | null>(null);
  /** 上次落盘那版的指纹;跟当前不一样就是有改动没写出去 */
  const savedRef = useRef<string | null>(null);
  const mtimeRef = useRef<number | null>(null);
  const inFlight = useRef(false);
  const timer = useRef<number | null>(null);

  const load = useCallback(async (id: string) => {
    setStatus("loading");
    setMessage(null);
    try {
      const r = await fetch(`/api/pipeline?projectId=${encodeURIComponent(id)}`);
      const d = await r.json().catch(() => null);
      if (d?.ok) {
        const parsed = parsePipeline(d.doc);
        if (!parsed.doc) {
          setStatus("error");
          setMessage(parsed.error ?? "流水线文件读不出来");
          return;
        }
        docRef.current = parsed.doc;
        setDocState(parsed.doc);
        savedRef.current = JSON.stringify(parsed.doc);
        mtimeRef.current = typeof d.mtime === "number" ? d.mtime : null;
        setStatus("ready");
      } else if (d?.empty) {
        // 新工程还没有流水线:给一份空的,但不当成「有改动」—— 免得一打开就写一个空文件。
        const fresh = emptyPipeline(id);
        docRef.current = fresh;
        setDocState(fresh);
        savedRef.current = JSON.stringify(fresh);
        mtimeRef.current = null;
        setStatus("ready");
      } else {
        setStatus("error");
        setMessage(d?.error ?? `HTTP ${r.status}`);
      }
    } catch (e) {
      setStatus("error");
      setMessage(String(e));
    }
  }, []);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    if (!projectId) {
      docRef.current = null;
      setDocState(null);
      setStatus("idle");
      return;
    }
    void load(projectId);
  }, [projectId, load]);

  const flush = useCallback(async () => {
    const current = docRef.current;
    if (!current || !projectId || inFlight.current) return;
    if (JSON.stringify(current) === savedRef.current) return;
    inFlight.current = true;
    setStatus("saving");
    try {
      const r = await fetch(`/api/pipeline?projectId=${encodeURIComponent(projectId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc: current, expectedMtime: mtimeRef.current, projectId }),
      });
      const d = await r.json().catch(() => null);
      if (r.status === 409) {
        setStatus("conflict");
        setMessage(d?.error ?? "磁盘上的流水线变了");
        return;
      }
      if (!d?.ok) throw new Error(d?.error ?? `HTTP ${r.status}`);
      savedRef.current = JSON.stringify(current);
      mtimeRef.current = typeof d.mtime === "number" ? d.mtime : null;
      setStatus("ready");
      setMessage(null);
    } catch (e) {
      setStatus("error");
      setMessage(String(e));
    } finally {
      inFlight.current = false;
    }
  }, [projectId]);

  const schedule = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      void flush();
    }, SAVE_MS);
  }, [flush]);

  const setDoc = useCallback((next: PipelineDoc) => {
    docRef.current = next;
    setDocState(next);
  }, []);

  useEffect(() => {
    // 冲突和报错时不再自动存:那正是会盖掉别人的时候。
    if (!doc || (status !== "ready" && status !== "saving")) return;
    if (JSON.stringify(doc) === savedRef.current) return;
    schedule();
  }, [doc, status, schedule]);

  useEffect(() => {
    const onHide = () => {
      const current = docRef.current;
      if (!current || !projectId || JSON.stringify(current) === savedRef.current) return;
      void fetch(`/api/pipeline?projectId=${encodeURIComponent(projectId)}`, {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc: current, expectedMtime: mtimeRef.current, projectId }),
      });
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [projectId]);

  return {
    doc,
    status,
    message,
    setDoc,
    reload: () => projectId && void load(projectId),
  };
}
