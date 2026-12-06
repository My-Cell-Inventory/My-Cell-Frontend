import { formatCurrency } from '../../shared/utils/format'

export function DashboardPage() {
  const cards = [
    { label: 'Ventas de hoy', value: formatCurrency(2450000), detail: '32 ventas' },
    { label: 'Productos registrados', value: '1.248', detail: '18 pendientes' },
    { label: 'Stock bajo', value: '27', detail: 'Requieren compra' },
    { label: 'Caja actual', value: formatCurrency(860000), detail: 'Sin diferencias' },
  ]

  return (
    <section className="feature-page">
      <div className="page-heading">
        <div><p className="eyebrow">Resumen general</p><h1>Buenos dias</h1></div>
        <button className="primary-button compact" type="button">Nueva venta</button>
      </div>
      <div className="metric-grid">
        {cards.map((card) => (
          <article className="metric-card" key={card.label}>
            <p>{card.label}</p><strong>{card.value}</strong><span>{card.detail}</span>
          </article>
        ))}
      </div>
      <div className="dashboard-grid">
        <article className="panel"><div className="panel-heading"><h2>Ventas recientes</h2><button type="button">Ver todas</button></div></article>
        <article className="panel"><div className="panel-heading"><h2>Alertas</h2></div><ul className="alert-list"><li><b>Stock bajo</b><span>27 productos necesitan reposicion</span></li><li><b>Caja</b><span>La caja del dia no presenta diferencias</span></li></ul></article>
      </div>
    </section>
  )
}
