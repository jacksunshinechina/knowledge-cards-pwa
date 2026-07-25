import {
  getKnowledgePointAnswer,
  getKnowledgePointLabel,
} from '../domain/quiz'
import {
  getRoundStatistics,
  type RoundAnswer,
} from '../domain/studyRound'
import { StorageNotice } from './StorageNotice'

interface ResultScreenProps {
  readonly answers: readonly RoundAnswer[]
  readonly onRestart: () => void
  readonly onHome: () => void
  readonly storageWarning: string | null
}

export function ResultScreen({
  answers,
  onRestart,
  onHome,
  storageWarning,
}: ResultScreenProps) {
  const statistics = getRoundStatistics(answers)
  const wrongAnswers = answers.filter(
    (answer) =>
      answer.question.kind === 'base' && !answer.isCorrect,
  )

  return (
    <section className="result-screen" aria-labelledby="result-title">
      <div className="result-heading">
        <p className="eyebrow">本轮完成</p>
        <h1 id="result-title">练习结果</h1>
        <p>
          稳稳记住每一个知识点，比追求速度更重要。
        </p>
      </div>

      <dl className="score-grid" aria-label="本轮成绩">
        <div>
          <dt>基础题答对</dt>
          <dd>
            {statistics.baseCorrectCount}
            <span> / {statistics.baseQuestionCount}</span>
          </dd>
        </div>
        <div>
          <dt>基础题正确率</dt>
          <dd>{statistics.baseAccuracy}<span>%</span></dd>
        </div>
        <div>
          <dt>重练题数</dt>
          <dd>{statistics.retryQuestionCount}</dd>
        </div>
        <div>
          <dt>已重新答对</dt>
          <dd>{statistics.retrainedCorrectCount}<span> 项</span></dd>
        </div>
      </dl>

      <dl className="round-details" aria-label="本轮详情">
        <div>
          <dt>实际作答</dt>
          <dd>{statistics.actualAnswerCount} 题</dd>
        </div>
        <div>
          <dt>涉及到期知识点</dt>
          <dd>{statistics.dueKnowledgeCount} 项</dd>
        </div>
      </dl>

      <section className="review-card" aria-labelledby="review-title">
        <div className="review-heading">
          <h2 id="review-title">本轮回顾</h2>
          <span>{wrongAnswers.length} 个待巩固知识点</span>
        </div>

        {wrongAnswers.length > 0 ? (
          <ul className="wrong-answer-list">
            {wrongAnswers.map(({ question }) => (
              <li key={question.knowledgeKey}>
                <span>{getKnowledgePointLabel(question)}</span>
                <strong>{getKnowledgePointAnswer(question)}</strong>
              </li>
            ))}
          </ul>
        ) : statistics.actualAnswerCount === 0 ? (
          <p className="perfect-score">
            本轮知识点已过滤，没有需要统计的作答。
          </p>
        ) : (
          <p className="perfect-score">全部答对，做得很好！</p>
        )}
      </section>

      <div className="result-actions">
        <button className="primary-button" type="button" onClick={onRestart}>
          再练一轮
        </button>
        <button className="secondary-button" type="button" onClick={onHome}>
          返回首页
        </button>
      </div>

      <StorageNotice message={storageWarning} />
    </section>
  )
}
