export type NetworkNotice = 'offline' | 'online'

export interface NetworkEventSource {
  addEventListener(
    type: 'online' | 'offline',
    listener: () => void,
  ): void
  removeEventListener(
    type: 'online' | 'offline',
    listener: () => void,
  ): void
}

export interface NavigatorOnlineState {
  readonly onLine: boolean
}

export function getInitialNetworkNotice(
  navigatorState: NavigatorOnlineState | undefined,
): NetworkNotice | null {
  return navigatorState?.onLine === false ? 'offline' : null
}

export function subscribeToNetworkStatus(
  source: NetworkEventSource | undefined,
  onChange: (notice: NetworkNotice) => void,
): () => void {
  if (!source) {
    return () => undefined
  }

  const handleOffline = () => onChange('offline')
  const handleOnline = () => onChange('online')

  source.addEventListener('offline', handleOffline)
  source.addEventListener('online', handleOnline)

  return () => {
    source.removeEventListener('offline', handleOffline)
    source.removeEventListener('online', handleOnline)
  }
}
