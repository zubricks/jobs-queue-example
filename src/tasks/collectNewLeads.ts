import type { TaskConfig } from 'payload'

export const CollectNewLeads: TaskConfig<'collectNewLeads'> = {
  slug: 'collectNewLeads',
  inputSchema: [
    // ISO string (e.g., start-of-day) to avoid re-notifying within the same day
    { name: 'sinceISO', type: 'text', required: true },
  ],
  outputSchema: [
    // owners: [{ ownerId, email, leadIds: string[] }]
    { name: 'owners', type: 'json', required: true },
  ],
  handler: async ({ input, req }) => {
    const since = new Date(input.sinceISO)

    const { docs } = await req.payload.find({
      collection: 'leads',
      where: {
        status: { equals: 'new' },
        or: [
          { lastReminderEmailAt: { exists: false } },
          { lastReminderEmailAt: { less_than: since.toISOString() } },
        ],
      },
      depth: 0,
      limit: 1000, // adjust to your expected volume
      req,
    })

    // Group by owner and resolve owner emails
    const ownersMap = new Map<string, { email: string; ids: string[] }>()
    for (const lead of docs) {
      const ownerId = (lead as any)?.leadOwner?.id ?? (lead as any)?.leadOwner
      if (!ownerId) continue

      if (!ownersMap.has(String(ownerId))) {
        const owner = await req.payload
          .findByID({
            collection: 'users',
            id: String(ownerId),
            depth: 0,
            overrideAccess: true,
          })
          .catch(() => null)
        const email = (owner as any)?.email?.trim?.()
        if (!email) continue
        ownersMap.set(String(ownerId), { email, ids: [] })
      }
      ownersMap.get(String(ownerId))!.ids.push(String((lead as any).id))
    }

    const owners = [...ownersMap.entries()].map(([ownerId, v]) => ({
      ownerId,
      email: v.email,
      leadIds: v.ids,
    }))

    return { output: { owners } }
  },
}
