import { useRef } from "react";
import { ProjectProgress } from "./ProjectProgress";
import { PROGRESS_STEPS } from "../overlay/progress";

interface Props {
  projectName: string;
  srtCount: number;
  cardCount: number;
  hasVideo: boolean;
  exported: boolean;
  /** 步骤状态在 App 里持有，进入编辑台后进度条接着显示。 */
  step: number;
  onStep: (step: number) => void;
  progressExpanded: boolean;
  onToggleProgress: () => void;
  busy: boolean;
  aiNote: string | null;
  aiReady: boolean;
  onImportSrt: (file: File | null) => void;
  onImportJson: (file: File | null) => void;
  onSyncAi: () => void;
  onPullAi: () => void;
  onVideo: (file: File | null) => void;
  onExport: () => void;
  onFinish: () => void;
  onHome: () => void;
}

/** 新建工程后的渐进式向导。四步都不强制:随时跳过，之后在编辑台里补齐。 */
export function ProjectWizard({
  projectName,
  srtCount,
  cardCount,
  hasVideo,
  exported,
  step,
  onStep,
  progressExpanded,
  onToggleProgress,
  busy,
  aiNote,
  aiReady,
  onImportSrt,
  onImportJson,
  onSyncAi,
  onPullAi,
  onVideo,
  onExport,
  onFinish,
  onHome,
}: Props) {
  const srtRef = useRef<HTMLInputElement>(null);
  const jsonRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const done = [srtCount > 0, cardCount > 0, hasVideo, exported];

  const clearInput = (ref: React.RefObject<HTMLInputElement | null>) => {
    if (ref.current) ref.current.value = "";
  };
  const next = () => (step < 3 ? onStep(step + 1) : onFinish());
  const prev = () => onStep(step - 1);

  return (
    <div className="wizard">
      <header className="wizard-head">
        <div className="home-brand">
          OVERLAY<em>/</em>STUDIO
          <span>新建工程</span>
        </div>
        <h1>{projectName}</h1>
        <p>按这四步走一遍就能出片。每一步都可以跳过，之后在编辑台里随时补。</p>
        <ProjectProgress
          variant="wizard"
          steps={PROGRESS_STEPS}
          done={done}
          current={step}
          expanded={progressExpanded}
          onToggle={onToggleProgress}
          onSelect={onStep}
        />
      </header>

      <main className="wizard-body">
        {step === 0 && (
          <section className="wizard-panel">
            <h2>第 1 步 · 添加字幕</h2>
            <p>从剪辑软件导出带时间码的 .srt，或者把字幕文件直接拖进来。</p>
            <div className="wizard-actions">
              <button className="tb-btn tb-btn--primary" disabled={busy} onClick={() => srtRef.current?.click()}>
                选择 .srt 文件
              </button>
              <span className={`wizard-status${srtCount ? " is-ok" : ""}`}>
                {srtCount ? `已导入 ${srtCount} 条字幕` : "还没有字幕"}
              </span>
            </div>
            <p className="wizard-hint">字幕会随工程自动保存。没有字幕也能继续，之后在左栏「字幕稿」补。</p>
          </section>
        )}

        {step === 1 && (
          <section className="wizard-panel">
            <h2>第 2 步 · 生成或导入编排</h2>
            <p>编排就是「哪一张卡在什么时候出现」的清单。两条路选一条即可。</p>
            <div className="wizard-options">
              <div className="wizard-option">
                <h3>让 AI 生成</h3>
                <p>把字幕同步到工程交接区，让 AI 按字幕排第一版编排，再取回来。</p>
                <div className="wizard-actions">
                  <button className="tb-btn" disabled={busy || !srtCount} onClick={onSyncAi}>
                    同步字幕给 AI
                  </button>
                  <button className={`tb-btn${aiReady ? " tb-btn--primary" : ""}`} disabled={busy} onClick={onPullAi}>
                    取回 AI 编排{aiReady ? " · 有更新" : ""}
                  </button>
                </div>
                <p className="wizard-hint">
                  同步后，把工程文件夹交给 AI 工具，说「特效生成，这是我这期的 SRT」。
                </p>
                {aiNote && <p className="wizard-note" role="status">{aiNote}</p>}
              </div>
              <div className="wizard-option">
                <h3>导入现成编排</h3>
                <p>已经有 AI 生成的 JSON 或工程包？直接导入，可继续调整。</p>
                <div className="wizard-actions">
                  <button className="tb-btn" disabled={busy} onClick={() => jsonRef.current?.click()}>
                    选择 .json / .overlaypack
                  </button>
                </div>
              </div>
            </div>
            <p className={`wizard-status${cardCount ? " is-ok" : ""}`}>
              {cardCount ? `当前编排有 ${cardCount} 张卡片` : "还没有卡片"}
            </p>
          </section>
        )}

        {step === 2 && (
          <section className="wizard-panel">
            <h2>第 3 步 · 导入口播视频</h2>
            <p>导入你的原始口播，就能对着真实画面预览动效；运镜卡导出时也会用到它。</p>
            <div className="wizard-actions">
              <button className="tb-btn tb-btn--primary" disabled={busy} onClick={() => videoRef.current?.click()}>
                {hasVideo ? "换一条视频" : "选择视频"}
              </button>
              <span className={`wizard-status${hasVideo ? " is-ok" : ""}`}>
                {hasVideo ? "视频已就位" : "还没有视频"}
              </span>
            </div>
            <p className="wizard-hint">视频请用 H.264 编码；HEVC（H.265）在浏览器里会黑屏。</p>
          </section>
        )}

        {step === 3 && (
          <section className="wizard-panel">
            <h2>第 4 步 · 导出透明 MOV</h2>
            <p>导出只有动效的透明层，之后在剪映等软件里叠到口播上方，对齐第 0 帧即可。</p>
            <div className="wizard-actions">
              <button className="tb-btn tb-btn--primary" disabled={busy || !cardCount} onClick={onExport}>
                导出透明 MOV
              </button>
              <span className={`wizard-status${exported ? " is-ok" : ""}`}>
                {exported ? "已发起导出，进度在右下角" : cardCount ? "准备好就可以导出" : "先在第 2 步准备编排"}
              </span>
            </div>
            <p className="wizard-hint">导出需要本机装好 FFmpeg；首次使用还会下载渲染用的 Chromium。</p>
          </section>
        )}
      </main>

      <footer className="wizard-foot">
        <button className="wizard-home" onClick={onHome}>返回首页</button>
        <span className="wizard-foot-spacer" />
        {step > 0 && <button className="tb-btn" onClick={prev}>上一步</button>}
        {step < 3 && <button className="tb-btn" onClick={next}>跳过此步</button>}
        <button className="tb-btn tb-btn--primary" onClick={next}>
          {step === 3 ? "完成，进入编辑台" : "下一步"}
        </button>
      </footer>

      <input
        ref={srtRef}
        type="file"
        accept=".srt,text/plain"
        style={{ display: "none" }}
        onChange={(e) => {
          onImportSrt(e.target.files?.[0] ?? null);
          clearInput(srtRef);
        }}
      />
      <input
        ref={jsonRef}
        type="file"
        accept=".json,.overlaypack,application/json"
        style={{ display: "none" }}
        onChange={(e) => {
          onImportJson(e.target.files?.[0] ?? null);
          clearInput(jsonRef);
        }}
      />
      <input
        ref={videoRef}
        type="file"
        accept="video/*"
        style={{ display: "none" }}
        onChange={(e) => {
          onVideo(e.target.files?.[0] ?? null);
          clearInput(videoRef);
        }}
      />
    </div>
  );
}
