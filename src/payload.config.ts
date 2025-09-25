// storage-adapter-import-placeholder
import { mongooseAdapter } from '@payloadcms/db-mongodb'

import sharp from 'sharp' // sharp-import
import path from 'path'
import { buildConfig, PayloadRequest } from 'payload'
import { fileURLToPath } from 'url'

import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { Users } from './collections/Users'
import { Footer } from './Footer/config'
import { Header } from './Header/config'
import { plugins } from './plugins'
import { defaultLexical } from '@/fields/defaultLexical'
import { getServerSideURL } from './utilities/getURL'
import { Leads } from './collections/Leads'
import LeadRouting from 'LeadRouting'
import { SendOwnerDigest } from './tasks/sendOwnerDigest'
import { CollectNewLeads } from './tasks/collectNewLeads'
import { QUEUES } from './jobs/queues'
import { DailyLeadOwnerReminders } from './workflows/dailyLeadOwnerReminders'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    components: {
      // The `BeforeLogin` component renders a message that you see while logging into your admin panel.
      // Feel free to delete this at any time. Simply remove the line below.
      beforeLogin: ['@/components/BeforeLogin'],
      // The `BeforeDashboard` component renders the 'welcome' block that you see after logging into your admin panel.
      // Feel free to delete this at any time. Simply remove the line below.
      beforeDashboard: ['@/components/BeforeDashboard'],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    user: Users.slug,
    livePreview: {
      breakpoints: [
        {
          label: 'Mobile',
          name: 'mobile',
          width: 375,
          height: 667,
        },
        {
          label: 'Tablet',
          name: 'tablet',
          width: 768,
          height: 1024,
        },
        {
          label: 'Desktop',
          name: 'desktop',
          width: 1440,
          height: 900,
        },
      ],
    },
  },
  // This config helps us configure global or default features that the other editors can inherit
  editor: defaultLexical,
  db: mongooseAdapter({
    url: process.env.DATABASE_URI || '',
  }),
  collections: [Pages, Posts, Media, Categories, Users, Leads],
  cors: [getServerSideURL()].filter(Boolean),
  globals: [Header, Footer, LeadRouting],
  plugins: [
    ...plugins,
    // storage-adapter-placeholder
  ],
  secret: process.env.PAYLOAD_SECRET,
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  jobs: {
    deleteJobOnComplete: false,
    access: {
      run: ({ req }: { req: PayloadRequest }): boolean => {
        // Allow logged in users to execute this endpoint (default)
        if (req.user) return true

        // If there is no logged in user, then check
        // for the Vercel Cron secret to be present as an
        // Authorization header:
        const authHeader = req.headers.get('authorization')
        return authHeader === `Bearer ${process.env.CRON_SECRET}`
      },
    },
    tasks: [SendOwnerDigest, CollectNewLeads],
    addParentToTaskLog: true,
    workflows: [DailyLeadOwnerReminders],
    autoRun: [{ cron: '*/1 * * * *', queue: QUEUES.LEAD_REMINDERS, limit: 25 }],
    jobsCollectionOverrides: ({ defaultJobsCollection }) => {
      defaultJobsCollection.admin ||= {}
      defaultJobsCollection.admin.hidden = false
      return defaultJobsCollection
    },
  },
  // manually run for testing only
  onInit: async (payload) => {
    // Safety: only do this when you explicitly ask for it
    if (process.env.JOBS_RUN_LEAD_REMINDERS !== '1') return

    // e.g., start-of-today so you don’t re-notify older leads
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const sinceISO = startOfToday.toISOString()

    // 1) Queue the workflow once (no waitUntil → due immediately)
    const job = await payload.jobs.queue({
      workflow: 'dailyLeadOwnerReminders',
      input: { sinceISO },
      queue: QUEUES.LEAD_REMINDERS,
    })
    payload.logger.info({ jobId: job?.id, sinceISO }, 'Queued dailyLeadOwnerReminders (manual)')

    // 2) (Optional) Run the queue right now so you see emails instantly
    if (process.env.JOBS_RUN_IMMEDIATELY === '1') {
      const result = await payload.jobs.run({
        queue: QUEUES.LEAD_REMINDERS,
        limit: 25,
      })
      payload.logger.info({ result }, 'Ran lead-reminders queue once on init')
    }
  },
})
