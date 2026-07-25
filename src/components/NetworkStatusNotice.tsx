import {
  useEffect,
  useState,
} from 'react'
import {
  getInitialNetworkNotice,
  subscribeToNetworkStatus,
  type NetworkNotice,
} from '../pwa/networkStatus'

function initialNotice(): NetworkNotice | null {
  return getInitialNetworkNotice(
    typeof navigator === 'undefined' ? undefined : navigator,
  )
}

export function NetworkStatusNotice() {
  const [notice, setNotice] = useState<NetworkNotice | null>(
    initialNotice,
  )

  useEffect(
    () =>
      subscribeToNetworkStatus(
        typeof window === 'undefined' ? undefined : window,
        setNotice,
      ),
    [],
  )

  useEffect(() => {
    if (notice !== 'online') {
      return undefined
    }

    const timer = window.setTimeout(() => setNotice(null), 4_000)
    return () => window.clearTimeout(timer)
  }, [notice])

  if (notice === null) {
    return null
  }

  return (
    <aside
      className={`network-notice network-notice--${notice}`}
      aria-live="polite"
    >
      <p>
        {notice === 'offline'
          ? '当前处于离线状态，学习进度仍会保存在本机'
          : '网络已恢复'}
      </p>
      <button
        className="notice-dismiss"
        type="button"
        aria-label="关闭网络状态提示"
        onClick={() => setNotice(null)}
      >
        关闭
      </button>
    </aside>
  )
}
