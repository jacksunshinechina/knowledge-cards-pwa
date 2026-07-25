import { registerSW } from 'virtual:pwa-register'
import {
  PwaUpdateManager,
  type ServiceWorkerRegistrationCallbacks,
} from './updateManager'

const updateManager = new PwaUpdateManager(
  (callbacks: ServiceWorkerRegistrationCallbacks) =>
    registerSW(callbacks),
)

export function getPwaUpdateManager(): PwaUpdateManager {
  return updateManager
}
