// In Posts.hooks
import type { CollectionBeforeChangeHook } from 'payload'

export const requireApprovalBeforePublish: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
}) => {
  const nextStatus = data?._status
  const isPublishing = nextStatus === 'published'
  const editorialStatus = data?.editorialStatus ?? originalDoc?.editorialStatus

  if (isPublishing && editorialStatus !== 'approved') {
    // Optional: write a user-friendly reason into the doc (no error throw)
    // Return a modified payload that *keeps* previous status and annotates the reason.
    return {
      ...data,
      _status: originalDoc?._status ?? 'draft',
      publicationBlockedReason:
        'Publish blocked: Editorial Status must be “Approved” before publishing.',
    }

    // If you prefer hard failure instead of silent block, throw instead:
    // throw new PayloadError('Publish blocked: set Editorial Status to “Approved” first.')
  }

  return data
}
