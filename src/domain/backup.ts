import { createKnowledgeUnits } from './knowledge'
import {
  getProgressSummary,
  isCanonicalIsoString,
  validateProgressDocument,
  type ProgressDocument,
  type ProgressSummary,
} from './progress'
import type { ProvinceLevelRegion } from './region'

export const BACKUP_SCHEMA_VERSION = 1
export const BACKUP_APP_ID = 'knowledge-cards-pwa'
export const MAX_BACKUP_FILE_SIZE_BYTES = 1_048_576

export interface ProgressBackup {
  readonly schemaVersion: 1
  readonly appId: 'knowledge-cards-pwa'
  readonly exportedAt: string
  readonly progress: ProgressDocument
}

export type BackupErrorCode =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'INVALID_JSON'
  | 'INVALID_TOP_LEVEL'
  | 'UNSUPPORTED_BACKUP_VERSION'
  | 'WRONG_APP'
  | 'INVALID_EXPORTED_AT'
  | 'MISSING_PROGRESS'
  | 'INVALID_PROGRESS'
  | 'DANGEROUS_KEY'

export type BackupParseResult =
  | {
      readonly isValid: true
      readonly backup: ProgressBackup
    }
  | {
      readonly isValid: false
      readonly code: BackupErrorCode
      readonly message: string
    }

export interface BackupPreview {
  readonly exportedAt: string
  readonly importedSummary: ProgressSummary
  readonly currentStudiedCount: number
}

const dangerousKeys = new Set(['__proto__', 'prototype', 'constructor'])

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }

  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function containsDangerousKey(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(containsDangerousKey)
  }

  if (!isPlainRecord(value)) {
    return false
  }

  return Object.entries(value).some(
    ([key, child]) => dangerousKeys.has(key) || containsDangerousKey(child),
  )
}

function invalid(
  code: BackupErrorCode,
  message: string,
): BackupParseResult {
  return { isValid: false, code, message }
}

export function createProgressBackup(
  progress: ProgressDocument,
  regions: readonly ProvinceLevelRegion[],
  now: Date,
): ProgressBackup {
  const validation = validateProgressDocument(progress, regions)

  if (!validation.isValid) {
    throw new Error('当前学习进度未通过校验，无法导出。')
  }

  if (!Number.isFinite(now.getTime())) {
    throw new Error('导出时间无效。')
  }

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appId: BACKUP_APP_ID,
    exportedAt: now.toISOString(),
    progress: validation.document,
  }
}

export function serializeProgressBackup(backup: ProgressBackup): string {
  return `${JSON.stringify(backup, null, 2)}\n`
}

function padNumber(value: number): string {
  return String(value).padStart(2, '0')
}

export function createBackupFileName(now: Date): string {
  if (!Number.isFinite(now.getTime())) {
    throw new Error('文件名时间无效。')
  }

  const date = [
    now.getFullYear(),
    padNumber(now.getMonth() + 1),
    padNumber(now.getDate()),
  ].join('-')
  const time = `${padNumber(now.getHours())}${padNumber(now.getMinutes())}`
  return `knowledge-cards-progress-${date}-${time}.json`
}

export function parseProgressBackup(
  text: string,
  regions: readonly ProvinceLevelRegion[],
  fileSizeBytes?: number,
): BackupParseResult {
  if (
    fileSizeBytes !== undefined &&
    fileSizeBytes > MAX_BACKUP_FILE_SIZE_BYTES
  ) {
    return invalid('FILE_TOO_LARGE', '备份文件超过1 MB，请选择正确的知识卡备份。')
  }

  if (text.trim().length === 0) {
    return invalid('EMPTY_FILE', '所选文件是空文件。')
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(text)
  } catch {
    return invalid('INVALID_JSON', '文件不是有效的JSON，内容可能已经损坏。')
  }

  if (!isPlainRecord(parsed)) {
    return invalid('INVALID_TOP_LEVEL', '备份文件顶层格式不正确。')
  }

  if (containsDangerousKey(parsed)) {
    return invalid('DANGEROUS_KEY', '备份文件包含不安全的对象键，已拒绝导入。')
  }

  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return invalid(
      'UNSUPPORTED_BACKUP_VERSION',
      '备份文件版本不受支持，请使用当前版本的知识卡备份。',
    )
  }

  if (parsed.appId !== BACKUP_APP_ID) {
    return invalid('WRONG_APP', '这不是“知识卡”的备份文件。')
  }

  if (!isCanonicalIsoString(parsed.exportedAt)) {
    return invalid('INVALID_EXPORTED_AT', '备份文件的导出时间无效。')
  }

  if (!Object.hasOwn(parsed, 'progress')) {
    return invalid('MISSING_PROGRESS', '备份文件缺少学习进度。')
  }

  const progressValidation = validateProgressDocument(parsed.progress, regions)

  if (!progressValidation.isValid) {
    return invalid('INVALID_PROGRESS', '备份中的学习进度已损坏或版本不受支持。')
  }

  return {
    isValid: true,
    backup: {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appId: BACKUP_APP_ID,
      exportedAt: parsed.exportedAt,
      progress: progressValidation.document,
    },
  }
}

export function createBackupPreview(
  backup: ProgressBackup,
  currentProgress: ProgressDocument,
  regions: readonly ProvinceLevelRegion[],
  now: Date,
): BackupPreview {
  const units = createKnowledgeUnits(regions)

  return {
    exportedAt: backup.exportedAt,
    importedSummary: getProgressSummary(backup.progress, units, now),
    currentStudiedCount: getProgressSummary(
      currentProgress,
      units,
      now,
    ).studiedCount,
  }
}
