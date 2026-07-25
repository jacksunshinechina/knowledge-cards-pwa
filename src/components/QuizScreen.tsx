import type { QuizQuestion } from '../domain/quiz'
import { KnowledgeCard } from './KnowledgeCard'

interface QuizScreenProps {
  readonly question: QuizQuestion
  readonly questionNumber: number
  readonly totalQuestions: number
  readonly selectedAnswer: string | null
  readonly onSelectAnswer: (answer: string) => void
  readonly onNext: () => void
}

function getOptionState(
  option: string,
  question: QuizQuestion,
  selectedAnswer: string | null,
): string {
  if (selectedAnswer === null) {
    return ''
  }

  if (option === question.correctAnswer) {
    return ' answer-option--correct'
  }

  if (option === selectedAnswer) {
    return ' answer-option--incorrect'
  }

  return ' answer-option--quiet'
}

export function QuizScreen({
  question,
  questionNumber,
  totalQuestions,
  selectedAnswer,
  onSelectAnswer,
  onNext,
}: QuizScreenProps) {
  const isAnswered = selectedAnswer !== null
  const isCorrect = selectedAnswer === question.correctAnswer
  const isLastQuestion = questionNumber === totalQuestions
  const feedbackId = `feedback-${questionNumber}`

  return (
    <section className="quiz-screen" aria-labelledby="question-title">
      <header className="quiz-header">
        <div className="brand-lockup" aria-label="知识卡">
          <span className="brand-mark" aria-hidden="true">知</span>
          <span>知识卡</span>
        </div>
        <span className="question-count">
          第 {questionNumber} / {totalQuestions} 题
        </span>
      </header>

      <progress
        className="quiz-progress"
        value={questionNumber}
        max={totalQuestions}
        aria-label={`练习进度：第${questionNumber}题，共${totalQuestions}题`}
      />

      <div className="question-card">
        <p className="question-instruction">{question.instruction}</p>
        <h2 id="question-title">{question.prompt}</h2>

        <div
          className="answer-grid"
          role="group"
          aria-label="答案选项"
          aria-describedby={isAnswered ? feedbackId : undefined}
        >
          {question.options.map((option, index) => (
            <button
              className={`answer-option${getOptionState(option, question, selectedAnswer)}`}
              type="button"
              key={option}
              disabled={isAnswered}
              aria-pressed={selectedAnswer === option}
              onClick={() => onSelectAnswer(option)}
            >
              <span className="option-letter" aria-hidden="true">
                {String.fromCharCode(65 + index)}
              </span>
              <span>{option}</span>
            </button>
          ))}
        </div>
      </div>

      {isAnswered && (
        <div className="feedback-panel">
          <div
            id={feedbackId}
            className={`answer-feedback ${
              isCorrect ? 'answer-feedback--correct' : 'answer-feedback--incorrect'
            }`}
            role="status"
            aria-live="polite"
          >
            <strong>{isCorrect ? '回答正确' : '再记一下'}</strong>
            {!isCorrect && (
              <span>
                正确答案是 <b>{question.correctAnswer}</b>
              </span>
            )}
          </div>

          <KnowledgeCard question={question} />

          <button className="primary-button next-button" type="button" onClick={onNext}>
            {isLastQuestion ? '查看本轮结果' : '下一题'}
          </button>
        </div>
      )}
    </section>
  )
}
