import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react'
import {
  createBackupPreview,
  parseProgressBackup,
  type BackupPreview,
  type ProgressBackup,
} from '../domain/backup'
import type { ProgressDocument } from '../domain/progress'
import { regions } from '../data/regions'
import {
  downloadProgressBackup,
  readBackupFile,
} from '../storage/backupFile'
import type { ImportCommitResult } from '../storage/progressImport'

interface BackupPanelProps {
  readonly currentProgress: ProgressDocument
  readonly onConfirmImport: (
    progress: ProgressDocument,
  ) => ImportCommitResult
}

interface PendingImport {
  readonly backup: ProgressBackup
  readonly preview: BackupPreview
}

interface OperationStatus {
  readonly kind: 'info' | 'success' | 'error'
  readonly message: string
}

function formatExportedAt(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export function BackupPanel({
  currentProgress,
  onConfirmImport,
}: BackupPanelProps) {
  const [pendingImport, setPendingImport] =
    useState<PendingImport | null>(null)
  const [status, setStatus] = useState<OperationStatus | null>(null)
  const [isReading, setIsReading] = useState(false)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!pendingImport) {
      return
    }

    cancelButtonRef.current?.focus()

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPendingImport(null)
        setStatus({ kind: 'info', message: '导入已取消。' })
      }
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [pendingImport])

  function exportProgress() {
    const result = downloadProgressBackup(
      currentProgress,
      regions,
      new Date(),
    )
    setStatus({
      kind: result.isSuccess ? 'success' : 'error',
      message: result.message,
    })
  }

  async function selectBackupFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''

    if (!file) {
      return
    }

    setPendingImport(null)
    setIsReading(true)
    setStatus({ kind: 'info', message: '正在读取备份文件……' })

    const fileResult = await readBackupFile(file)

    if (!fileResult.isSuccess) {
      setIsReading(false)
      setStatus({ kind: 'error', message: fileResult.message })
      return
    }

    const parseResult = parseProgressBackup(
      fileResult.text,
      regions,
      fileResult.size,
    )

    setIsReading(false)

    if (!parseResult.isValid) {
      setStatus({ kind: 'error', message: parseResult.message })
      return
    }

    setPendingImport({
      backup: parseResult.backup,
      preview: createBackupPreview(
        parseResult.backup,
        currentProgress,
        regions,
        new Date(),
      ),
    })
    setStatus(null)
  }

  function cancelImport() {
    setPendingImport(null)
    setStatus({ kind: 'info', message: '导入已取消。' })
  }

  function confirmImport() {
    if (!pendingImport) {
      return
    }

    const result = onConfirmImport(pendingImport.backup.progress)
    setStatus({
      kind: result.isImported ? 'success' : 'error',
      message: result.message,
    })

    if (result.isImported) {
      setPendingImport(null)
    }
  }

  return (
    <section className="backup-panel" aria-labelledby="backup-title">
      <div className="backup-heading">
        <div>
          <p className="eyebrow">本机数据</p>
          <h2 id="backup-title">备份与恢复</h2>
        </div>
        <span>JSON</span>
      </div>

      <p className="backup-description">
        导出一份学习进度文件，换设备或清理浏览器前可以留作备份。
      </p>

      <div className="backup-actions">
        <button
          className="secondary-button"
          type="button"
          onClick={exportProgress}
        >
          导出学习进度
        </button>

        <label
          className={`secondary-button file-picker${
            isReading ? ' file-picker--disabled' : ''
          }`}
        >
          <span>{isReading ? '正在读取…' : '导入学习进度'}</span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={isReading}
            aria-label="选择知识卡JSON备份文件"
            onChange={selectBackupFile}
          />
        </label>
      </div>

      {status && (
        <p
          className={`backup-status backup-status--${status.kind}`}
          role={status.kind === 'error' ? 'alert' : 'status'}
          aria-live={status.kind === 'error' ? 'assertive' : 'polite'}
        >
          {status.message}
        </p>
      )}

      {pendingImport && (
        <section
          className="import-confirmation"
          role="dialog"
          aria-labelledby="import-confirm-title"
          aria-describedby="import-confirm-warning"
        >
          <div className="import-confirm-heading">
            <p className="eyebrow">导入预览</p>
            <h3 id="import-confirm-title">确认覆盖学习进度？</h3>
          </div>

          <dl className="import-preview">
            <div>
              <dt>备份导出时间</dt>
              <dd>{formatExportedAt(pendingImport.preview.exportedAt)}</dd>
            </div>
            <div>
              <dt>备份中已学习</dt>
              <dd>{pendingImport.preview.importedSummary.studiedCount}</dd>
            </div>
            <div>
              <dt>备份中尚未学习</dt>
              <dd>{pendingImport.preview.importedSummary.unlearnedCount}</dd>
            </div>
            <div>
              <dt>备份中第5级</dt>
              <dd>{pendingImport.preview.importedSummary.masteredCount}</dd>
            </div>
            <div>
              <dt>太简单了</dt>
              <dd>{pendingImport.preview.importedSummary.filteredCount} 个</dd>
            </div>
            <div>
              <dt>备份总体掌握度</dt>
              <dd>{pendingImport.preview.importedSummary.masteryPercent}%</dd>
            </div>
            <div>
              <dt>当前本机已学习</dt>
              <dd>{pendingImport.preview.currentStudiedCount}</dd>
            </div>
          </dl>

          <p id="import-confirm-warning" className="import-warning">
            确认后，当前本机进度将被这份备份完整覆盖。不会合并两份进度。
          </p>

          <div className="import-confirm-actions">
            <button
              ref={cancelButtonRef}
              className="secondary-button"
              type="button"
              onClick={cancelImport}
            >
              取消
            </button>
            <button
              className="danger-button"
              type="button"
              onClick={confirmImport}
            >
              确认覆盖
            </button>
          </div>
        </section>
      )}
    </section>
  )
}
