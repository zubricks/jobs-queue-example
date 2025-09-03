import type { GlobalConfig } from 'payload'

const LeadRouting: GlobalConfig = {
  slug: 'lead-routing',
  label: 'Lead Routing',
  fields: [
    {
      name: 'owners',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      required: true,
      admin: { description: 'Users eligible to receive new leads (round-robin).' },
    },
    {
      name: 'cursor',
      type: 'number',
      admin: { readOnly: true, description: 'Round-robin pointer (managed by hooks).' },
      defaultValue: -1,
    },
  ],
}

export default LeadRouting
