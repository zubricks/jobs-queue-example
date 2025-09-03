import type { TaskConfig } from 'payload'

export const flagStaleLeads: TaskConfig<'inline'> = {
  slug: 'inline',
  retries: 0, // or 2 if you want backoff/retries

  // Optional: declare output so the return type isn’t `never`
  outputSchema: [
    { name: 'flagged', type: 'number', required: true },
    { name: 'cutoffISO', type: 'text', required: true },
  ],

  handler: async ({ req }) => {
    const payload = req.payload
    const log = payload.logger

    const STALE_DAYS = Number(process.env.LEAD_STALE_DAYS ?? 14)
    const BATCH = Number(process.env.LEAD_STALE_BATCH ?? 100)
    const cutoffISO = new Date(Date.now() - STALE_DAYS * 86_400_000).toISOString()

    let page = 1
    let flagged = 0

    while (true) {
      const res = await payload.find({
        collection: 'leads',
        where: {
          and: [
            { updatedAt: { less_than: cutoffISO } },
            { status: { in: ['new', 'active'] } }, // only flip these to 'stale'
          ],
        },
        depth: 0,
        page,
        limit: BATCH,
        overrideAccess: true,
      })

      if (res.docs.length === 0) break

      for (const lead of res.docs) {
        await payload.update({
          collection: 'leads',
          id: lead.id,
          data: { status: 'stale' },
          overrideAccess: true,
        })
        flagged++
      }

      if (!res.hasNextPage) break
      page++
    }

    log.info({ flagged, cutoffISO }, 'flagStaleLeads: complete')
    return { output: { flagged, cutoffISO } }
  },
}
