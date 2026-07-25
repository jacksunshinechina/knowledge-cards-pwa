import {
  formatAbbreviations,
  getReinforcementMessage,
  type QuizQuestion,
} from '../domain/quiz'
import { regionCategoryLabels } from '../domain/region'

interface KnowledgeCardProps {
  readonly question: QuizQuestion
}

export function KnowledgeCard({ question }: KnowledgeCardProps) {
  const { region } = question

  return (
    <aside className="knowledge-card" aria-labelledby="knowledge-card-title">
      <div className="knowledge-card-heading">
        <p>完整知识卡</p>
        <h3 id="knowledge-card-title">{region.name}</h3>
      </div>

      <dl className="knowledge-grid">
        <div>
          <dt>简称</dt>
          <dd>{formatAbbreviations(region.abbreviations)}</dd>
        </div>
        <div>
          <dt>省级行政中心</dt>
          <dd>{region.capital}</dd>
        </div>
        <div>
          <dt>类别</dt>
          <dd>{regionCategoryLabels[region.category]}</dd>
        </div>
      </dl>

      <p className="memory-tip">{getReinforcementMessage(question)}</p>
    </aside>
  )
}
