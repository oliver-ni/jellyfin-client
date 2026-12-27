/** What is happening to a request, in the order a list shows them: closest to landing first. */
export const REQUEST_GROUPS = [
  'downloading',
  'upcoming',
  'missing',
  'pending',
  'done',
  'closed',
] as const
export type RequestGroup = (typeof REQUEST_GROUPS)[number]

export const REQUEST_GROUP_LABEL: Record<RequestGroup, string> = {
  downloading: 'Downloading now',
  upcoming: 'Waiting for next episode',
  missing: 'Missing',
  pending: 'Awaiting approval',
  done: 'In your library',
  closed: 'Declined',
}
