import { DEFAULT_ROUND_SIZE } from '../domain/quiz'
import type {
  ProgressDocument,
  ProgressSummary,
} from '../domain/progress'
import type { ImportCommitResult } from '../storage/progressImport'
import { BackupPanel } from './BackupPanel'
import { InstallInstructions } from './InstallInstructions'
import { StorageNotice } from './StorageNotice'

interface HomeScreenProps {
  readonly onStart: () => void
  readonly progressSummary: ProgressSummary
  readonly storageWarning: string | null
  readonly progress: ProgressDocument
  readonly onConfirmImport: (
    progress: ProgressDocument,
  ) => ImportCommitResult
}

export function HomeScreen({
  onStart,
  progressSummary,
  storageWarning,
  progress,
  onConfirmImport,
}: HomeScreenProps) {
  return (
    <section className="home-screen" aria-labelledby="home-title">
      <div className="home-copy">
        <p className="eyebrow">中国省级行政区学习</p>
        <h1 id="home-title">知识卡</h1>
        <p className="home-intro">
          认识中国34个省级行政区的名称、简称和省级行政中心。
        </p>

        <div className="round-summary" aria-label="练习说明">
          <span>每轮 {DEFAULT_ROUND_SIZE} 题</span>
          <span aria-hidden="true">·</span>
          <span>四种题型混合</span>
        </div>

      </div>

      <section className="progress-summary" aria-labelledby="progress-title">
        <div className="progress-summary-heading">
          <div>
            <p className="eyebrow">长期学习进度</p>
            <h2 id="progress-title">总体掌握度</h2>
          </div>
          <strong>{progressSummary.masteryPercent}%</strong>
        </div>

        <progress
          value={progressSummary.masteryPercent}
          max={100}
          aria-label={`总体掌握度${progressSummary.masteryPercent}%`}
        />

        <dl className="progress-facts">
          <div className="progress-fact--accent">
            <dt>今日待复习</dt>
            <dd>{progressSummary.dueCount}</dd>
          </div>
          <div>
            <dt>尚未学习</dt>
            <dd>{progressSummary.unlearnedCount}</dd>
          </div>
          <div>
            <dt>已开始学习</dt>
            <dd>{progressSummary.studiedCount}</dd>
          </div>
          <div>
            <dt>熟练掌握</dt>
            <dd>{progressSummary.masteredCount}</dd>
          </div>
          <div>
            <dt>知识点总数</dt>
            <dd>{progressSummary.totalCount}</dd>
          </div>
        </dl>
      </section>

      <div className="home-primary-action">
        <button
          className="primary-button start-button"
          type="button"
          onClick={onStart}
        >
          开始学习
        </button>
        <StorageNotice message={storageWarning} />
      </div>

      <BackupPanel
        currentProgress={progress}
        onConfirmImport={onConfirmImport}
      />

      <InstallInstructions />
    </section>
  )
}
