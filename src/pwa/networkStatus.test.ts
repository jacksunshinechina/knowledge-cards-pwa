import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  getInitialNetworkNotice,
  subscribeToNetworkStatus,
  type NetworkEventSource,
} from './networkStatus'

function createEventSource() {
  const listeners = new Map<string, () => void>()
  const source: NetworkEventSource = {
    addEventListener: vi.fn((type, listener) => {
      listeners.set(type, listener)
    }),
    removeEventListener: vi.fn((type) => {
      listeners.delete(type)
    }),
  }

  return {
    source,
    emit: (type: 'online' | 'offline') => listeners.get(type)?.(),
  }
}

describe('网络状态提示', () => {
  it('没有navigator时安全返回无提示', () => {
    expect(getInitialNetworkNotice(undefined)).toBeNull()
  })

  it('首次在离线环境打开时返回离线提示', () => {
    expect(getInitialNetworkNotice({ onLine: false })).toBe('offline')
  })

  it('离线和在线事件产生对应提示', () => {
    const fixture = createEventSource()
    const onChange = vi.fn()
    subscribeToNetworkStatus(fixture.source, onChange)

    fixture.emit('offline')
    fixture.emit('online')

    expect(onChange).toHaveBeenNthCalledWith(1, 'offline')
    expect(onChange).toHaveBeenNthCalledWith(2, 'online')
  })

  it('没有window事件源时不会崩溃', () => {
    const unsubscribe = subscribeToNetworkStatus(
      undefined,
      vi.fn(),
    )

    expect(() => unsubscribe()).not.toThrow()
  })

  it('取消订阅后网络事件不再改变界面状态', () => {
    const fixture = createEventSource()
    const onChange = vi.fn()
    const unsubscribe = subscribeToNetworkStatus(
      fixture.source,
      onChange,
    )

    unsubscribe()
    fixture.emit('offline')

    expect(onChange).not.toHaveBeenCalled()
  })
})
