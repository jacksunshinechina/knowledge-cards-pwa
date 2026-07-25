import { DEFAULT_ROUND_SIZE } from '../domain/quiz'

interface HomeScreenProps {
  readonly onStart: () => void
}

export function HomeScreen({ onStart }: HomeScreenProps) {
  return (
    <section className="home-screen" aria-labelledby="home-title">
      <div className="home-copy">
        <p className="eyebrow">中国省级行政区学习</p>
        <h1 id="home-title">知识卡</h1>
        <p className="home-intro">
          认识中国34个省级行政区的名称、简称和省级行政中心。
        </p>

        <div className="round-summary" aria-label="练习说明">
          <span>每轮 {DEFAULT_ROUND_SIZE} 题</span>
          <span aria-hidden="true">·</span>
          <span>四种题型混合</span>
        </div>

        <button className="primary-button start-button" type="button" onClick={onStart}>
          开始学习
        </button>
      </div>

      <dl className="home-facts" aria-label="学习范围">
        <div>
          <dt>34</dt>
          <dd>省级行政区</dd>
        </div>
        <div>
          <dt>3</dt>
          <dd>核心知识</dd>
        </div>
        <div>
          <dt>4</dt>
          <dd>练习题型</dd>
        </div>
      </dl>
    </section>
  )
}
