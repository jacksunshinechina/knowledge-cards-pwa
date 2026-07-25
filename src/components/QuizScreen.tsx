import { useEffect, useRef, useState } from 'react'
import type { ProgressItem } from '../domain/progress'
import type { QuizQuestion } from '../domain/quiz'
import type { StudyQuestion } from '../domain/studyRound'
import { KnowledgeCard } from './KnowledgeCard'
import { StorageNotice } from './StorageNotice'

interface QuizScreenProps {
  readonly question: StudyQuestion
  readonly questionNumber: number
  readonly totalQuestions: number
  readonly selectedAnswer: string | null
  readonly progressItem: ProgressItem | null
  readonly storageWarning: string | null
  readonly onSelectAnswer: (answer: string) => void
  readonly onNext: () => void
  readonly onMarkTooEasy: () => void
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
  progressItem,
  storageWarning,
  onSelectAnswer,
  onNext,
  onMarkTooEasy,
}: QuizScreenProps) {
  const [isConfirmingTooEasy, setIsConfirmingTooEasy] = useState(false)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  const isAnswered = selectedAnswer !== null
  const isCorrect = selectedAnswer === question.correctAnswer
  const isLastQuestion = questionNumber === totalQuestions
  const feedbackId = `feedback-${questionNumber}`

  useEffect(() => {
    setIsConfirmingTooEasy(false)
  }, [question.id])

  useEffect(() => {
    if (isConfirmingTooEasy) {
      cancelButtonRef.current?.focus()
    }
  }, [isConfirmingTooEasy])

  function confirmTooEasy() {
    setIsConfirmingTooEasy(false)
    onMarkTooEasy()
  }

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
        <p className="question-instruction">
          {question.kind === 'retry' && (
            <span className="retry-badge">错题重练</span>
          )}
          {question.instruction}
        </p>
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

        {!isAnswered && (
          <button
            className="too-easy-button"
            type="button"
            onClick={() => setIsConfirmingTooEasy(true)}
          >
            太简单了
          </button>
        )}
      </div>

      {isConfirmingTooEasy && (
        <div
          className="too-easy-question-confirmation"
          role="dialog"
          aria-modal="true"
          aria-labelledby="too-easy-confirm-title"
          aria-describedby="too-easy-confirm-description"
        >
          <h3 id="too-easy-confirm-title">跳过这个知识点？</h3>
          <p id="too-easy-confirm-description">
            确定将这个知识点标记为“太简单了”吗？以后学习和复习将跳过它，可在设置中恢复。
          </p>
          <div>
            <button
              ref={cancelButtonRef}
              className="secondary-button"
              type="button"
              onClick={() => setIsConfirmingTooEasy(false)}
            >
              取消
            </button>
            <button
              className="danger-button"
              type="button"
              onClick={confirmTooEasy}
            >
              确定跳过
            </button>
          </div>
        </div>
      )}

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
            {!isCorrect && question.kind === 'base' && (
              <span>本轮稍后会再练一次。</span>
            )}
          </div>

          {progressItem && (
            <KnowledgeCard
              question={question}
              progressItem={progressItem}
            />
          )}

          <button className="primary-button next-button" type="button" onClick={onNext}>
            {isLastQuestion ? '查看本轮结果' : '下一题'}
          </button>

          <StorageNotice message={storageWarning} />
        </div>
      )}
    </section>
  )
}
