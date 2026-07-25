import { useEffect, useRef, useState } from 'react'
import { HomeScreen } from '../components/HomeScreen'
import { NetworkStatusNotice } from '../components/NetworkStatusNotice'
import { PwaUpdatePrompt } from '../components/PwaUpdatePrompt'
import {
  ResultScreen,
} from '../components/ResultScreen'
import { QuizScreen } from '../components/QuizScreen'
import { regions } from '../data/regions'
import {
  DEFAULT_ROUND_SIZE,
} from '../domain/quiz'
import { createKnowledgeUnits } from '../domain/knowledge'
import {
  getProgressSummary,
  recordStudyResult,
  type ProgressItem,
} from '../domain/progress'
import {
  appendRetryAtRoundEnd,
  createRetryQuestion,
  generatePrioritizedQuizRound,
  type RoundAnswer,
  type StudyQuestion,
} from '../domain/studyRound'
import {
  loadProgress,
  saveProgress,
} from '../storage/progressStorage'
import {
  applyProgressImport,
  type ImportCommitResult,
} from '../storage/progressImport'
import './App.css'

type AppScreen = 'home' | 'quiz' | 'result'
const knowledgeUnits = createKnowledgeUnits(regions)

export function App() {
  const [loadedProgress] = useState(() => loadProgress(regions))
  const [screen, setScreen] = useState<AppScreen>('home')
  const [progress, setProgress] = useState(loadedProgress.document)
  const [storageCanSave, setStorageCanSave] = useState(
    loadedProgress.canSave,
  )
  const [storageWarning, setStorageWarning] = useState<string | null>(
    loadedProgress.warning,
  )
  const [summaryNow, setSummaryNow] = useState(() => new Date())
  const [round, setRound] = useState<readonly StudyQuestion[]>([])
  const [questionIndex, setQuestionIndex] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null)
  const [answers, setAnswers] = useState<readonly RoundAnswer[]>([])
  const [currentProgressItem, setCurrentProgressItem] =
    useState<ProgressItem | null>(null)
  const answerLocked = useRef(false)

  useEffect(() => {
    const refreshCurrentDate = () => setSummaryNow(new Date())
    let midnightTimer: number

    const scheduleMidnightRefresh = () => {
      const now = new Date()
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
        0,
      )
      midnightTimer = window.setTimeout(() => {
        refreshCurrentDate()
        scheduleMidnightRefresh()
      }, Math.max(1_000, nextMidnight.getTime() - now.getTime()))
    }

    scheduleMidnightRefresh()
    window.addEventListener('focus', refreshCurrentDate)
    document.addEventListener('visibilitychange', refreshCurrentDate)

    return () => {
      window.clearTimeout(midnightTimer)
      window.removeEventListener('focus', refreshCurrentDate)
      document.removeEventListener('visibilitychange', refreshCurrentDate)
    }
  }, [])

  function startRound() {
    const now = new Date()
    answerLocked.current = false
    setSummaryNow(now)
    setRound(
      generatePrioritizedQuizRound(
        regions,
        progress,
        now,
        DEFAULT_ROUND_SIZE,
      ),
    )
    setQuestionIndex(0)
    setSelectedAnswer(null)
    setAnswers([])
    setCurrentProgressItem(null)
    setScreen('quiz')
  }

  function selectAnswer(answer: string) {
    const question = round[questionIndex]

    if (answerLocked.current || selectedAnswer !== null || !question) {
      return
    }

    answerLocked.current = true
    const isCorrect = answer === question.correctAnswer
    const studyResult = recordStudyResult(progress, {
      regionId: question.region.id,
      field: question.knowledgeField,
      isCorrect,
      isRetry: question.kind === 'retry',
      now: new Date(),
    })

    setProgress(studyResult.document)
    setCurrentProgressItem(studyResult.item)
    setSelectedAnswer(answer)
    setAnswers((currentAnswers) => [
      ...currentAnswers,
      {
        question,
        selectedAnswer: answer,
        isCorrect,
      },
    ])

    if (!isCorrect && question.kind === 'base') {
      const retry = createRetryQuestion(question, regions)
      setRound((currentRound) =>
        appendRetryAtRoundEnd(currentRound, retry),
      )
    }

    if (storageCanSave) {
      const saveResult = saveProgress(studyResult.document)

      if (!saveResult.isSaved) {
        setStorageWarning(saveResult.warning)
      }
    }
  }

  function goToNextQuestion() {
    if (selectedAnswer === null) {
      return
    }

    if (questionIndex === round.length - 1) {
      setScreen('result')
      return
    }

    answerLocked.current = false
    setQuestionIndex((currentIndex) => currentIndex + 1)
    setSelectedAnswer(null)
    setCurrentProgressItem(null)
  }

  function returnHome() {
    answerLocked.current = false
    setSummaryNow(new Date())
    setScreen('home')
    setRound([])
    setQuestionIndex(0)
    setSelectedAnswer(null)
    setAnswers([])
    setCurrentProgressItem(null)
  }

  function importProgress(
    importedProgress: typeof progress,
  ): ImportCommitResult {
    const result = applyProgressImport(
      progress,
      importedProgress,
      true,
    )

    if (result.isImported) {
      setProgress(result.progress)
      setSummaryNow(new Date())
      setStorageCanSave(true)
      setStorageWarning(null)
    }

    return result
  }

  const currentQuestion = round[questionIndex]
  const progressSummary = getProgressSummary(
    progress,
    knowledgeUnits,
    summaryNow,
  )

  return (
    <main className="app-shell">
      {screen === 'home' && (
        <HomeScreen
          onStart={startRound}
          progressSummary={progressSummary}
          storageWarning={storageWarning}
          progress={progress}
          onConfirmImport={importProgress}
        />
      )}
      {screen === 'quiz' && currentQuestion && (
        <QuizScreen
          question={currentQuestion}
          questionNumber={questionIndex + 1}
          totalQuestions={round.length}
          selectedAnswer={selectedAnswer}
          progressItem={currentProgressItem}
          storageWarning={storageWarning}
          onSelectAnswer={selectAnswer}
          onNext={goToNextQuestion}
        />
      )}
      {screen === 'result' && (
        <ResultScreen
          answers={answers}
          onRestart={startRound}
          onHome={returnHome}
          storageWarning={storageWarning}
        />
      )}
      <div className="app-notice-stack">
        <NetworkStatusNotice />
        <PwaUpdatePrompt />
      </div>
    </main>
  )
}
