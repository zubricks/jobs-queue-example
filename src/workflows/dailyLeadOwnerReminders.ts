// dailyLeadOwnerReminders.ts
import type { WorkflowConfig } from 'payload'
import { QUEUES } from '../jobs/queues'

const startOfTodayISO = () => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
}

export const DailyLeadOwnerReminders: WorkflowConfig<'dailyLeadOwnerReminders'> = {
  slug: 'dailyLeadOwnerReminders',
  inputSchema: [
    // make it optional; we’ll default if missing
    { name: 'sinceISO', type: 'text' },
  ],
  queue: QUEUES.NIGHTLY,
  schedule: [{ cron: '0 9 * * *', queue: QUEUES.NIGHTLY }],
  retries: 2,

  // Inline tasks live INSIDE the workflow handler:
  handler: async ({ job, tasks, inlineTask }) => {
    const sinceISO = job.input?.sinceISO || startOfTodayISO()

    // 1) Run predefined tasks
    const collected = await tasks.collectNewLeads('1', { input: { sinceISO } })
    const owners = collected.owners as Array<{
      ownerId: string
      email: string
      leadIds: string[]
    }>

    for (const o of owners) {
      await tasks.sendOwnerDigest(`digest-${o.ownerId}`, {
        input: { ownerId: o.ownerId, email: o.email, leadIds: o.leadIds },
      })
    }
    // 2) Run an INLINE task (not predefined; untyped job data)
    await inlineTask('slack-summary', {
      task: async () => {
        if (!process.env.SLACK_BOT_TOKEN) return { output: { ok: false } }

        const message = `📣 Daily lead reminders sent to ${owners.length} owners`
        const resp = await fetch('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.SLACK_BOT_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ channel: '#sales', text: message }),
        })

        const data = await resp.json().catch(() => ({}))
        if (!resp.ok || !data?.ok) {
          throw new Error(`Slack post failed: ${resp.status} ${data?.error ?? ''}`)
        }
        return { output: { ok: true } }
      },
    })
  },
}
