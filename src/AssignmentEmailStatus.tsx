'use client'

import type { UIFieldClientComponent } from 'payload'
import { useDocumentInfo } from '@payloadcms/ui'

export const AssignmentEmailStatus: UIFieldClientComponent = () => {
  const { data } = useDocumentInfo()
  const sentAt = data?.lastAssignmentEmailAt as string | undefined
  const to = data?.lastAssignmentEmailTo as string | undefined
  const messageId = data?.lastAssignmentEmailMessageId as string | undefined
  const sent = Boolean(sentAt && to)

  return (
    <div
      style={{
        padding: 12,
        border: '1px solid var(--theme-elevation-150)',
        borderRadius: 4,
        marginBottom: 15,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span
          aria-hidden
          style={{
            display: 'inline-block',
            width: 8,
            height: 8,
            borderRadius: 9999,
            background: sent ? 'var(--theme-success-500)' : 'var(--theme-elevation-350)',
          }}
        />
        <strong>{sent ? 'Assignment email sent' : 'No assignment email recorded'}</strong>
      </div>
      <div style={{ fontSize: 12, lineHeight: 1.5 }}>
        <div>
          <strong>Recipient:</strong> {to || '—'}
        </div>
        <div>
          <strong>Sent at:</strong> {sentAt ? new Date(sentAt).toLocaleString() : '—'}
        </div>
        {messageId && (
          <div>
            <strong>Message ID:</strong> {messageId}
          </div>
        )}
      </div>
    </div>
  )
}
