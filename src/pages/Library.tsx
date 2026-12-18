import { BookOpen, Search } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Card, Chip, Empty, Input, Notice, Page } from '../components/ui'
import { ARTICLES, CATEGORIES, type Article } from '../content/library'

const text = (a: Article) => [a.title, a.summary, ...a.blocks.flatMap((b) => [b.h ?? '', ...(b.p ?? []), ...(b.list ?? [])])].join(' ').toLowerCase()

export default function Library() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Article['category'] | ''>('')
  const ql = q.trim().toLowerCase()
  const list = ARTICLES.filter((a) => (!cat || a.category === cat) && (!ql || text(a).includes(ql)))
  return (
    <Page title="Knowledge library" subtitle="Beginner guides" back>
      <Notice className="mb-4">General educational information, not veterinary advice. For sick birds or medicines, ask a veterinarian.</Notice>
      <div className="relative mb-3">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search articles" className="pl-10" aria-label="Search articles" />
      </div>
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        <Chip active={!cat} onClick={() => setCat('')}>All</Chip>
        {CATEGORIES.map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{c}</Chip>)}
      </div>
      {list.length ? (
        <div className="space-y-2">
          {list.map((a) => (
            <Card key={a.id} onClick={() => nav(`/library/${a.id}`)}>
              <div className="text-xs font-medium text-amber">{a.category}</div>
              <div className="font-semibold">{a.title}</div>
              <div className="text-sm text-muted">{a.summary}</div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty icon={<BookOpen size={30} />} title="No articles match" />
      )}
    </Page>
  )
}
