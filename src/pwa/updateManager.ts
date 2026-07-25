export type PwaUpdateStatus =
  | 'idle'
  | 'available'
  | 'updating'
  | 'failed'

export interface PwaUpdateState {
  readonly status: PwaUpdateStatus
}

export interface ServiceWorkerRegistrationCallbacks {
  readonly onNeedRefresh?: () => void
  readonly onOfflineReady?: () => void
  readonly onRegisterError?: (error: unknown) => void
}

export type UpdateServiceWorker = () => Promise<void>

export type RegisterServiceWorker = (
  callbacks: ServiceWorkerRegistrationCallbacks,
) => UpdateServiceWorker

export type PwaUpdateListener = (
  state: PwaUpdateState,
) => void

export class PwaUpdateManager {
  private state: PwaUpdateState = { status: 'idle' }
  private readonly listeners = new Set<PwaUpdateListener>()
  private readonly registerServiceWorker: RegisterServiceWorker
  private hasStarted = false
  private updateServiceWorker: UpdateServiceWorker | null = null

  constructor(registerServiceWorker: RegisterServiceWorker) {
    this.registerServiceWorker = registerServiceWorker
  }

  getState(): PwaUpdateState {
    return this.state
  }

  subscribe(listener: PwaUpdateListener): () => void {
    this.listeners.add(listener)
    listener(this.state)

    return () => {
      this.listeners.delete(listener)
    }
  }

  start(): void {
    if (this.hasStarted) {
      return
    }

    this.hasStarted = true

    try {
      this.updateServiceWorker = this.registerServiceWorker({
        onNeedRefresh: () => {
          if (this.state.status !== 'updating') {
            this.setState({ status: 'available' })
          }
        },
        // 首次安装完成只表示应用已可离线使用，不是版本更新。
        onOfflineReady: () => undefined,
        onRegisterError: (error) => {
          if (import.meta.env.DEV) {
            console.error('Service Worker 注册失败', error)
          }
          this.setState({ status: 'failed' })
        },
      })
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Service Worker 初始化失败', error)
      }
      this.setState({ status: 'failed' })
    }
  }

  dismiss(): void {
    if (
      this.state.status === 'available'
      || this.state.status === 'failed'
    ) {
      this.setState({ status: 'idle' })
    }
  }

  async applyUpdate(): Promise<void> {
    if (
      this.state.status !== 'available'
      || this.updateServiceWorker === null
    ) {
      return
    }

    this.setState({ status: 'updating' })

    try {
      await this.updateServiceWorker()
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Service Worker 更新失败', error)
      }
      this.setState({ status: 'failed' })
    }
  }

  private setState(state: PwaUpdateState): void {
    this.state = state
    for (const listener of this.listeners) {
      listener(state)
    }
  }
}
