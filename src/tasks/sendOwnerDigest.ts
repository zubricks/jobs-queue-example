import type { TaskConfig } from 'payload'

export const SendOwnerDigest: TaskConfig<'sendOwnerDigest'> = {
  slug: 'sendOwnerDigest',
  inputSchema: [
    { name: 'ownerId', type: 'text', required: true },
    { name: 'email', type: 'text', required: true }, // keep it simple: text
    { name: 'leadIds', type: 'json', required: true },
  ],
  outputSchema: [{ name: 'result', type: 'text', required: true }],
  handler: async ({ input, req }) => {
    const { ownerId, email, leadIds } = input
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return { output: { result: 'skipped' } }
    }
    // Ensure leadIds is string[]
    const leadIdsTyped: string[] = leadIds as string[]

    const base = process.env.SERVER_URL ?? ''
    const lines = [
      `You have ${leadIdsTyped.length} new lead(s):`,
      ...leadIdsTyped.map((id) => `• ${base}/admin/collections/leads/${id}`),
    ]
    const subject = `Daily lead reminder: ${leadIds.length} new`
    const text = lines.join('\n')

    const { sendEmail } = await import('@/utilities/mailer')
    const info: any = await sendEmail({ to: email, subject, text })

    for (const id of leadIdsTyped) {
      const lead = await req.payload
        .findByID({
          collection: 'leads',
          id,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => null)

      await req.payload.update({
        collection: 'leads',
        id,
        data: {
          lastReminderEmailAt: new Date().toISOString(),
          reminderEmailCount: ((lead as any)?.reminderEmailCount ?? 0) + 1,
        } as any,
        overrideAccess: true,
        req,
      })
    }

    return { output: { result: info?.messageId ? 'sent' : 'queued' } }
  },
}
