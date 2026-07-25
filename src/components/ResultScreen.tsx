import {
  getKnowledgePointAnswer,
  getKnowledgePointLabel,
  type QuizQuestion,
} from '../domain/quiz'

export interface RoundAnswer {
  readonly question: QuizQuestion
  readonly selectedAnswer: string
  readonly isCorrect: boolean
}

interface ResultScreenProps {
  readonly answers: readonly RoundAnswer[]
  readonly onRestart: () => void
  readonly onHome: () => void
}

export function ResultScreen({
  answers,
  onRestart,
  onHome,
}: ResultScreenProps) {
  const correctCount = answers.filter((answer) => answer.isCorrect).length
  const wrongAnswers = answers.filter((answer) => !answer.isCorrect)
  const accuracy =
    answers.length === 0 ? 0 : Math.round((correctCount / answers.length) * 100)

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
          <dt>答对</dt>
          <dd>
            {correctCount}<span> / {answers.length}</span>
          </dd>
        </div>
        <div>
          <dt>正确率</dt>
          <dd>{accuracy}<span>%</span></dd>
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
    </section>
  )
}
