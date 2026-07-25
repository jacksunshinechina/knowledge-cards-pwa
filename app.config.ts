const repositoryName = 'knowledge-cards-pwa'
const githubPagesBase = `/${repositoryName}/`

export const appConfig = {
  name: '知识卡',
  shortName: '知识卡',
  description: '面向初中生的中国省级行政区知识卡',
  repositoryName,
  basePath: githubPagesBase,
  pwaScope: githubPagesBase,
  pwaStartUrl: githubPagesBase,
  themeColor: '#0f766e',
  backgroundColor: '#f5fbfa',
} as const
