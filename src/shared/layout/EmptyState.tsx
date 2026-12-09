export function EmptyState({ message }: { message: string }) {
  return (
    <p className="navigation-empty-state" role="status">
      {message}
    </p>
  )
}
