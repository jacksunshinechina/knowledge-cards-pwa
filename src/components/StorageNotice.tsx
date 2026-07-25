interface StorageNoticeProps {
  readonly message: string | null
}

export function StorageNotice({ message }: StorageNoticeProps) {
  if (!message) {
    return null
  }

  return (
    <p className="storage-notice" role="status">
      {message}
    </p>
  )
}
