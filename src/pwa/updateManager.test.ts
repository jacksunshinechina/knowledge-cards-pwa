import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  PwaUpdateManager,
  type ServiceWorkerRegistrationCallbacks,
} from './updateManager'

function createFixture(
  updateImplementation: () => Promise<void> = async () => undefined,
) {
  let callbacks: ServiceWorkerRegistrationCallbacks | undefined
  const update = vi.fn(updateImplementation)
  const register = vi.fn(
    (receivedCallbacks: ServiceWorkerRegistrationCallbacks) => {
      callbacks = receivedCallbacks
      return update
    },
  )
  const manager = new PwaUpdateManager(register)

  return {
    manager,
    register,
    update,
    getCallbacks: () => callbacks,
  }
}

describe('PWA更新状态', () => {
  it('首次缓存完成不会错误显示为新版本', () => {
    const fixture = createFixture()
    fixture.manager.start()
    fixture.getCallbacks()?.onOfflineReady?.()

    expect(fixture.manager.getState().status).toBe('idle')
  })

  it('发现新版本后进入可更新状态', () => {
    const fixture = createFixture()
    fixture.manager.start()
    fixture.getCallbacks()?.onNeedRefresh?.()

    expect(fixture.manager.getState().status).toBe('available')
  })

  it('选择稍后不会调用更新函数', () => {
    const fixture = createFixture()
    fixture.manager.start()
    fixture.getCallbacks()?.onNeedRefresh?.()
    fixture.manager.dismiss()

    expect(fixture.manager.getState().status).toBe('idle')
    expect(fixture.update).not.toHaveBeenCalled()
  })

  it('用户确认后只调用一次更新函数', async () => {
    let resolveUpdate: (() => void) | undefined
    const update = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveUpdate = resolve
        }),
    )
    const fixture = createFixture(update)
    fixture.manager.start()
    fixture.getCallbacks()?.onNeedRefresh?.()

    const firstUpdate = fixture.manager.applyUpdate()
    const repeatedUpdate = fixture.manager.applyUpdate()

    expect(fixture.manager.getState().status).toBe('updating')
    expect(update).toHaveBeenCalledTimes(1)

    resolveUpdate?.()
    await Promise.all([firstUpdate, repeatedUpdate])
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('更新失败会返回可处理状态', async () => {
    const fixture = createFixture(
      vi.fn(async () => {
        throw new Error('update failed')
      }),
    )
    fixture.manager.start()
    fixture.getCallbacks()?.onNeedRefresh?.()

    await fixture.manager.applyUpdate()

    expect(fixture.manager.getState().status).toBe('failed')
  })

  it('重复启动不会重复注册Service Worker', () => {
    const fixture = createFixture()
    fixture.manager.start()
    fixture.manager.start()

    expect(fixture.register).toHaveBeenCalledTimes(1)
  })
})
