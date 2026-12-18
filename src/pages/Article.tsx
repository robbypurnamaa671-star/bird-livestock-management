import { useNavigate, useParams } from 'react-router'
import { Card, Empty, Notice, Page } from '../components/ui'
import { ARTICLES } from '../content/library'

export default function Article() {
  const { id } = useParams()
  const nav = useNavigate()
  const a = ARTICLES.find((x) => x.id === id)
  if (!a) return <Page title="Article" back="/library"><Empty title="Article not found" /></Page>
  const i = ARTICLES.indexOf(a)
  const next = ARTICLES[(i + 1) % ARTICLES.length]
  return (
    <Page title={a.title} subtitle={a.category} back>
      <p className="mb-4 text-[15px] text-muted">{a.summary}</p>
      <article className="prose-art select-text">
        {a.blocks.map((b, k) => (
          <section key={k} className="mb-4">
            {b.h && <h2 className="mb-1.5 text-base font-semibold">{b.h}</h2>}
            {b.p?.map((p, j) => <p key={j}>{p}</p>)}
            {b.list && <ul>{b.list.map((l, j) => <li key={j}>{l}</li>)}</ul>}
          </section>
        ))}
      </article>
      <Notice tone="warn" className="mb-4">This is general information and does not replace advice from a veterinarian or your local livestock service.</Notice>
      <Card onClick={() => nav(`/library/${next.id}`, { replace: true })}>
        <div className="text-xs text-muted">Next article</div>
        <div className="font-semibold">{next.title}</div>
      </Card>
    </Page>
  )
}
