// utilities/pickLeadOwner.ts
import type { PayloadRequest } from 'payload'

export async function pickLeadOwner(req: PayloadRequest): Promise<string | undefined> {
  const routing = await req.payload.findGlobal({ slug: 'lead-routing' })
  const owners = (routing as any)?.owners ?? []

  if (!owners?.length) return undefined

  // owners may be IDs or populated docs
  const toId = (u: any) => (typeof u === 'string' ? u : u?.id)
  const ids: string[] = owners.map(toId).filter(Boolean)

  if (!ids.length) return undefined

  const current = typeof (routing as any)?.cursor === 'number' ? (routing as any).cursor : -1
  const nextIndex = (current + 1) % ids.length
  const nextOwnerId = ids[nextIndex]

  // persist new cursor
  await req.payload.updateGlobal({
    slug: 'lead-routing',
    data: { cursor: nextIndex },
  })

  return nextOwnerId
}
