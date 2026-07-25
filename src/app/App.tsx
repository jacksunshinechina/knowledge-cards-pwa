import { useRef, useState } from 'react'
import { HomeScreen } from '../components/HomeScreen'
import {
  ResultScreen,
  type RoundAnswer,
} from '../components/ResultScreen'
import { QuizScreen } from '../components/QuizScreen'
import { regions } from '../data/regions'
import {
  DEFAULT_ROUND_SIZE,
  generateQuizRound,
  type QuizQuestion,
} from '../domain/quiz'
import './App.css'

type AppScreen = 'home' | 'quiz' | 'result'

export function App() {
  const [screen, setScreen] = useState<AppScreen>('home')
  const [round, setRound] = useState<readonly QuizQuestion[]>([])
  const [questionIndex, setQuestionIndex] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null)
  const [answers, setAnswers] = useState<readonly RoundAnswer[]>([])
  const answerLocked = useRef(false)

  function startRound() {
    answerLocked.current = false
    setRound(generateQuizRound(regions, DEFAULT_ROUND_SIZE))
    setQuestionIndex(0)
    setSelectedAnswer(null)
    setAnswers([])
    setScreen('quiz')
  }

  function selectAnswer(answer: string) {
    const question = round[questionIndex]

    if (answerLocked.current || selectedAnswer !== null || !question) {
      return
    }

    answerLocked.current = true
    setSelectedAnswer(answer)
    setAnswers((currentAnswers) => [
      ...currentAnswers,
      {
        question,
        selectedAnswer: answer,
        isCorrect: answer === question.correctAnswer,
      },
    ])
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
  }

  function returnHome() {
    answerLocked.current = false
    setScreen('home')
    setRound([])
    setQuestionIndex(0)
    setSelectedAnswer(null)
    setAnswers([])
  }

  const currentQuestion = round[questionIndex]

  return (
    <main className="app-shell">
      {screen === 'home' && <HomeScreen onStart={startRound} />}
      {screen === 'quiz' && currentQuestion && (
        <QuizScreen
          question={currentQuestion}
          questionNumber={questionIndex + 1}
          totalQuestions={round.length}
          selectedAnswer={selectedAnswer}
          onSelectAnswer={selectAnswer}
          onNext={goToNextQuestion}
        />
      )}
      {screen === 'result' && (
        <ResultScreen
          answers={answers}
          onRestart={startRound}
          onHome={returnHome}
        />
      )}
    </main>
  )
}
