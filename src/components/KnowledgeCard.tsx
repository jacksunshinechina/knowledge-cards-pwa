import {
  formatAbbreviations,
  getReinforcementMessage,
  type QuizQuestion,
} from '../domain/quiz'
import type { ProgressItem } from '../domain/progress'
import { regionCategoryLabels } from '../domain/region'

interface KnowledgeCardProps {
  readonly question: QuizQuestion
  readonly progressItem: ProgressItem
}

function formatDueDate(dueAt: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
  }).format(new Date(dueAt))
}

export function KnowledgeCard({
  question,
  progressItem,
}: KnowledgeCardProps) {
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
        <div>
          <dt>复习等级</dt>
          <dd>{progressItem.level} / 5</dd>
        </div>
        <div>
          <dt>下次复习</dt>
          <dd>{formatDueDate(progressItem.dueAt)}</dd>
        </div>
      </dl>

      <p className="memory-tip">{getReinforcementMessage(question)}</p>
    </aside>
  )
}
