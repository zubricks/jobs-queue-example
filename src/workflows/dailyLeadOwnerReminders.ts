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
  queue: QUEUES.LEAD_REMINDERS,
  schedule: [{ cron: '0 9 * * *', queue: QUEUES.LEAD_REMINDERS }],
  retries: 2,

  handler: async ({ job, tasks }) => {
    const sinceISO = job.input?.sinceISO || startOfTodayISO()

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
  },
}
