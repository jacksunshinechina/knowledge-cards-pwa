import type { ProgressDocument } from '../domain/progress'
import {
  replaceProgressAtomically,
  type SaveProgressResult,
} from './progressStorage'

export interface ImportCommitResult {
  readonly progress: ProgressDocument
  readonly isImported: boolean
  readonly message: string
}

export type ProgressWriter = (
  document: ProgressDocument,
) => SaveProgressResult

export function applyProgressImport(
  currentProgress: ProgressDocument,
  importedProgress: ProgressDocument,
  isConfirmed: boolean,
  writer: ProgressWriter = replaceProgressAtomically,
): ImportCommitResult {
  if (!isConfirmed) {
    return {
      progress: currentProgress,
      isImported: false,
      message: '导入已取消。',
    }
  }

  const saveResult = writer(importedProgress)

  if (!saveResult.isSaved) {
    return {
      progress: currentProgress,
      isImported: false,
      message: saveResult.warning ?? '导入失败，原有学习进度已保留。',
    }
  }

  return {
    progress: importedProgress,
    isImported: true,
    message: '学习进度导入成功。',
  }
}
