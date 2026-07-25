import {
  useEffect,
  useState,
} from 'react'
import { getPwaUpdateManager } from '../pwa/pwaClient'
import type { PwaUpdateState } from '../pwa/updateManager'

const updateManager = getPwaUpdateManager()

export function PwaUpdatePrompt() {
  const [state, setState] = useState<PwaUpdateState>(
    updateManager.getState(),
  )

  useEffect(() => {
    const unsubscribe = updateManager.subscribe(setState)
    updateManager.start()
    return unsubscribe
  }, [])

  if (state.status === 'idle') {
    return null
  }

  if (state.status === 'failed') {
    return (
      <aside
        className="pwa-notice pwa-notice--error"
        aria-live="polite"
        aria-label="应用更新提示"
      >
        <p>更新暂时无法完成，可以继续使用当前版本。</p>
        <button
          className="notice-dismiss"
          type="button"
          onClick={() => updateManager.dismiss()}
        >
          知道了
        </button>
      </aside>
    )
  }

  return (
    <aside
      className="pwa-notice"
      aria-live="polite"
      aria-label="应用更新提示"
    >
      <div>
        <strong>
          {state.status === 'updating' ? '正在更新' : '发现新版本'}
        </strong>
        <p>
          {state.status === 'updating'
            ? '准备完成后将刷新页面。'
            : '可以立即更新，也可以稍后再说。'}
        </p>
      </div>
      <div className="pwa-notice-actions">
        {state.status === 'available' && (
          <>
            <button
              className="secondary-button notice-button"
              type="button"
              onClick={() => updateManager.dismiss()}
            >
              稍后
            </button>
            <button
              className="primary-button notice-button"
              type="button"
              onClick={() => void updateManager.applyUpdate()}
            >
              立即更新
            </button>
          </>
        )}
      </div>
    </aside>
  )
}
