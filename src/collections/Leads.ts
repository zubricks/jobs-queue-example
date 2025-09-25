import type { CollectionConfig } from 'payload'
import { pickLeadOwner } from '@/utilities/pickLeadOwner'

export const Leads: CollectionConfig = {
  slug: 'leads',
  admin: { useAsTitle: 'company' },
  fields: [
    { name: 'name', type: 'text' },
    { name: 'email', type: 'email' },
    { name: 'company', type: 'text' },
    { name: 'message', type: 'textarea' },
    {
      name: 'assignmentEmailStatus',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: {
          Field: '/AssignmentEmailStatus#AssignmentEmailStatus',
        },
      },
    },
    {
      name: 'lastAssignmentEmailAt',
      label: 'Assignment Email Sent',
      type: 'date',
      admin: { position: 'sidebar' },
    },
    {
      name: 'lastAssignmentEmailTo',
      label: 'Sent To',
      type: 'email',
      admin: { position: 'sidebar' },
    },
    {
      name: 'lastAssignmentEmailMessageId',
      label: 'Message ID',
      type: 'text',
      admin: { position: 'sidebar' },
    },
    {
      name: 'lastReminderEmailAt',
      label: 'Last Reminder Email',
      type: 'date',
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'reminderEmailCount',
      label: 'Reminder Count',
      type: 'number',
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'companySize',
      type: 'select',
      options: [
        { label: '1 < 10', value: 'small' },
        { label: '10 < 30', value: 'medium' },
        { label: '30 < 50', value: 'large' },
      ],
      admin: { description: 'Employees' },
    },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { label: 'New', value: 'new' },
        { label: 'Active', value: 'active' },
        { label: 'Stale', value: 'stale' },
      ],
      defaultValue: 'new',
      admin: {
        position: 'sidebar',
      },
    },
    { name: 'form', type: 'relationship', relationTo: 'forms' },
    /// ADD UI FIELD TO SHOW THAT EMAIL HAS BEEN SENT
    {
      name: 'leadOwner',
      label: 'Lead Owner',
      type: 'relationship',
      relationTo: 'users',
      admin: {
        position: 'sidebar',
      },
    },
    { name: 'assignedAt', type: 'date' },
    { name: 'assignedBy', type: 'relationship', relationTo: 'users' },
  ],
  hooks: {
    beforeChange: [
      // Auto-assign on create if no owner was provided
      async ({ data, req, operation, originalDoc }) => {
        if (operation === 'create' && !data.leadOwner) {
          const ownerId = await pickLeadOwner(req)
          if (ownerId) {
            data.leadOwner = ownerId
            data.assignedAt = new Date().toISOString()
            if (req.user?.id) data.assignedBy = req.user.id
          }
        }

        // If owner changed on update, stamp metadata
        if (operation === 'update') {
          const prev = originalDoc?.leadOwner?.id ?? originalDoc?.leadOwner
          const next = (data.leadOwner as any)?.id ?? data.leadOwner
          if (next && next !== prev) {
            data.assignedAt = new Date().toISOString()
            if (req.user?.id) data.assignedBy = req.user.id
          }
        }

        return data
      },
    ],

    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (req?.context?.skipAssignmentEmail) return // 👈 guard

        const log = req.payload.logger

        // Compare previous vs next owner (works for both create + update)
        const prevOwnerId = previousDoc?.leadOwner?.id ?? previousDoc?.leadOwner
        const nextOwnerId = doc.leadOwner?.id ?? doc.leadOwner

        if (!nextOwnerId || nextOwnerId === prevOwnerId) {
          log?.debug?.(
            { leadId: doc.id, prevOwnerId, nextOwnerId },
            'leadOwner unchanged; skip email',
          )
          return
        }

        // Fetch the owner to get their email
        let owner: any
        try {
          owner = await req.payload.findByID({
            collection: 'users',
            id: String(nextOwnerId),
            depth: 0,
            overrideAccess: true, // ensure readable even from public flows
          })
        } catch (err) {
          log.error({ err, leadId: doc.id, ownerId: nextOwnerId }, 'Failed to load lead owner')
          return
        }

        const to = (owner as any)?.email?.trim?.()
        if (!to) {
          log.warn({ leadId: doc.id, ownerId: nextOwnerId }, 'Owner has no email — skipping send')
          return
        }

        const subject = `New lead assigned: ${doc.name || doc.email || doc.id}`
        const lines = [
          `You've been assigned a new lead.`,
          `Name: ${doc.name ?? '—'}`,
          `Email: ${doc.email ?? '—'}`,
          `Company: ${doc.company ?? '—'}`,
          `Company Size: ${doc.companySize ?? '—'}`,
          `Assigned At: ${doc.assignedAt ?? new Date().toISOString()}`,
          `Lead: ${process.env.SERVER_URL ?? ''}/admin/collections/leads/${doc.id}`,
        ]
        const text = lines.join('\n')

        // Server-only mailer (dynamic import so the Admin bundle never sees nodemailer)
        const { sendEmail, verifyMailer } = await import('@/utilities/mailer')

        // Optional: verify SMTP in dev to surface bad creds immediately
        if (process.env.NODE_ENV !== 'production' && typeof verifyMailer === 'function') {
          try {
            await verifyMailer()
            log?.debug?.(
              { host: process.env.SMTP_HOST, from: process.env.MAIL_FROM },
              'SMTP verified',
            )
          } catch (err) {
            log.warn(
              { err, host: process.env.SMTP_HOST },
              'SMTP verify failed (will try to send anyway)',
            )
          }
        }

        try {
          const info: any = await sendEmail({ to, subject, text })

          // Persist metadata for the sidebar UI field
          await req.payload.update({
            collection: 'leads',
            id: doc.id,
            data: {
              lastAssignmentEmailAt: new Date().toISOString(),
              lastAssignmentEmailTo: to,
              lastAssignmentEmailMessageId: info?.messageId ?? info?.id ?? undefined,
            },
            overrideAccess: true,
          })

          log.info(
            {
              leadId: doc.id,
              to,
              messageId: info?.messageId,
              accepted: info?.accepted,
              rejected: info?.rejected,
              response: info?.response,
            },
            'Assignment email sent',
          )
        } catch (err) {
          log.error({ err, leadId: doc.id, to }, 'Assignment email failed')
        }
      },
    ],
  },
  timestamps: true,
}
