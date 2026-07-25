import { useEffect, useRef, useState } from 'react'
import { regions } from '../data/regions'
import { getKnowledgeUnitDisplayName } from '../domain/knowledge'

interface TooEasyManagerProps {
  readonly unitIds: readonly string[]
  readonly onRestore: (unitId: string) => void
  readonly onRestoreAll: () => void
}

type PendingRestore =
  | { readonly kind: 'one'; readonly unitId: string; readonly label: string }
  | { readonly kind: 'all' }

export function TooEasyManager({
  unitIds,
  onRestore,
  onRestoreAll,
}: TooEasyManagerProps) {
  const [pending, setPending] = useState<PendingRestore | null>(null)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!pending) {
      return
    }

    cancelButtonRef.current?.focus()
  }, [pending])

  const entries = unitIds.flatMap((unitId) => {
    const label = getKnowledgeUnitDisplayName(unitId, regions)
    return label ? [{ unitId, label }] : []
  })

  function confirmRestore() {
    if (!pending) {
      return
    }

    if (pending.kind === 'all') {
      onRestoreAll()
    } else {
      onRestore(pending.unitId)
    }

    setPending(null)
  }

  return (
    <details className="too-easy-manager">
      <summary>
        <span>
          <span className="eyebrow">学习设置</span>
          <strong>太简单了（{entries.length}）</strong>
        </span>
        <span>管理</span>
      </summary>

      <div className="too-easy-content">
        {entries.length === 0 ? (
          <p className="too-easy-empty">
            还没有过滤知识点。答题时可将已经很熟悉的内容标记为“太简单了”。
          </p>
        ) : (
          <>
            <ul className="too-easy-list">
              {entries.map(({ unitId, label }) => (
                <li key={unitId}>
                  <span>{label}</span>
                  <button
                    className="text-button"
                    type="button"
                    onClick={() =>
                      setPending({ kind: 'one', unitId, label })
                    }
                  >
                    恢复
                  </button>
                </li>
              ))}
            </ul>
            <button
              className="secondary-button restore-all-button"
              type="button"
              onClick={() => setPending({ kind: 'all' })}
            >
              全部恢复
            </button>
          </>
        )}

        {pending && (
          <div
            className="too-easy-confirmation"
            role="dialog"
            aria-modal="true"
            aria-labelledby="restore-confirm-title"
          >
            <h3 id="restore-confirm-title">
              {pending.kind === 'all' ? '恢复全部知识点？' : `恢复${pending.label}？`}
            </h3>
            <p>
              恢复后会保留原有学习记录，并重新参与学习和复习。
            </p>
            <div>
              <button
                ref={cancelButtonRef}
                className="secondary-button"
                type="button"
                onClick={() => setPending(null)}
              >
                取消
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={confirmRestore}
              >
                确认恢复
              </button>
            </div>
          </div>
        )}
      </div>
    </details>
  )
}
