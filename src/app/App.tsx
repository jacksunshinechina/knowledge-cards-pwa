import { regions } from '../data/regions'
import './App.css'

export function App() {
  return (
    <main className="app-shell">
      <section className="status-card" aria-labelledby="app-title">
        <p className="eyebrow">阶段一 · 数据基线</p>
        <h1 id="app-title">知识卡</h1>
        <p className="summary">
          已载入 <strong>{regions.length}</strong> 个省级行政区。
        </p>
        <p className="note">学习功能将在下一阶段实现。</p>
      </section>
    </main>
  )
}
