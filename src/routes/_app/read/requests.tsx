import * as stylex from '@stylexjs/stylex'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { titleHead } from '@/brand'
import { Card } from '@/components/Card'
import { Notice } from '@/components/Notice'
import { RequestGroups, RequestRow } from '@/components/RequestGroups'
import { Gate } from '@/seerr/Gate'
import { ProgressLine } from '@/components/Standing'
import { TextField } from '@/components/TextField'
import { useSeerr } from '@/seerr/queries'
import { thumbnail } from '@/suwayomi/api'
import { chapters, mangaGroup, mangaProgress } from '@/suwayomi/labels'
import { suwayomiQueries } from '@/suwayomi/queries'
import { list } from '@/theme/list'
import { space } from '@/theme/tokens.stylex'

export const Route = createFileRoute('/_app/read/requests')({
  head: () => titleHead('Requests'),
  component: RequestsPage,
})

// The request service checks the Seerr session, so this page needs one like the Watch side.
function RequestsPage() {
  const session = useSeerr()
  if (session === undefined) return null
  if (session.state !== 'signedIn') return <Gate state={session.state} />
  return <RequestList />
}

// Requested manga is read in the library as its chapters arrive.
const MANGA_LINK = { to: '/read/manga' } as const

function RequestList() {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 400)
    return () => clearTimeout(timer)
  }, [input])
  const search = useQuery({ ...suwayomiQueries.search(query), enabled: query.length >= 2 })
  const requests = useQuery(suwayomiQueries.requests())
  const entries = (requests.data ?? []).map((m) => {
    const bar = mangaProgress(m)
    const group = mangaGroup(m)
    return {
      key: String(m.id),
      group,
      content:
        group === 'here' ? (
          <Card
            link={MANGA_LINK}
            image={{ url: thumbnail(m.id) }}
            name={m.title}
            subtitle={chapters(m.chapters)}
          />
        ) : (
          <RequestRow link={MANGA_LINK} poster={thumbnail(m.id)} name={m.title} meta={m.source}>
            {bar ? <ProgressLine {...bar} /> : 'Finding chapters'}
          </RequestRow>
        ),
    }
  })

  return (
    <div {...stylex.props(list.page, styles.page)}>
      <header {...stylex.props(list.head)}>
        <h1 {...stylex.props(list.title)}>Requests</h1>
        {requests.data && <span {...stylex.props(list.faint)}>{requests.data.length}</span>}
      </header>
      <TextField
        label="Find manga to request"
        placeholder="Search titles…"
        value={input}
        onChange={setInput}
      />
      {query.length >= 2 && (
        <section aria-label="Search results" aria-live="polite">
          {search.isError ? (
            <Notice title="Couldn’t search manga" onRetry={() => void search.refetch()} />
          ) : search.isPending ? (
            <Notice title="Searching manga…" />
          ) : search.data?.length === 0 ? (
            <Notice title="No titles found" />
          ) : (
            <div {...stylex.props(styles.results)}>
              {search.data?.map((m) => (
                <Card
                  key={m.id}
                  link={{ to: '/read/request/$id', params: { id: m.id } }}
                  image={{ url: thumbnail(m.id) }}
                  name={m.title}
                  subtitle={`${m.source}${m.inLibrary ? ' · Requested' : ''}`}
                />
              ))}
            </div>
          )}
        </section>
      )}
      <h2>Requested manga</h2>
      {requests.isError ? (
        <Notice title="Couldn’t load the requests" onRetry={() => void requests.refetch()} />
      ) : requests.data?.length === 0 ? (
        <Notice title="Nothing requested yet" />
      ) : (
        <RequestGroups entries={entries} />
      )}
    </div>
  )
}

const styles = stylex.create({
  page: {
    maxWidth: 960,
  },
  results: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
    gap: space.lg,
    marginBottom: space.xl,
  },
})
