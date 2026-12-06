import type { ReactNode } from 'react'

export function FeaturePlaceholder({ title, description, actions }: {
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <section className="feature-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">My Cell</p>
          <h1>{title}</h1>
        </div>
        {actions}
      </div>
      <div className="empty-state">
        <div className="empty-state-icon" aria-hidden="true">MC</div>
        <h2>Modulo listo para implementar</h2>
        <p>{description}</p>
      </div>
    </section>
  )
}
