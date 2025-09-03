import type { Payload, PayloadRequest } from 'payload'

type SeedOpts = {
  payload: Payload
  req: PayloadRequest
}

export async function seedLeads({ payload, req }: SeedOpts) {
  const log = payload.logger
  log.info('— Seeding leads...')

  // 0) Clear existing leads (skip if you don't want that)
  await payload.db.deleteMany({ collection: 'leads', req, where: {} })

  // 1) Try to find a Contact form to link to (optional)
  let contactFormId: string | undefined
  try {
    const forms = await payload.find({
      collection: 'forms',
      where: { title: { like: 'contact' } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    contactFormId = forms.docs[0]?.id
  } catch {
    // no-op
  }

  // 2) Helpers
  const names = [
    'Alex Morgan',
    'Sam Carter',
    'Jamie Lee',
    'Taylor Brooks',
    'Jordan Diaz',
    'Riley Chen',
    'Casey Patel',
    'Morgan Quinn',
    'Avery Park',
    'Cameron Fox',
    'Parker Reed',
    'Drew Santos',
    'Reese Nolan',
    'Hayden Kim',
    'Skyler Shah',
    'Rowan Blake',
    'Quinn Avery',
    'Elliot Cruz',
    'Sage Turner',
    'Harper Wells',
  ]
  const companies = [
    'Acme Co',
    'Globex',
    'Initech',
    'Umbrella',
    'Soylent',
    'Stark Labs',
    'Hooli',
    'Wonka Industries',
    'Aperture',
    'Monarch',
    'Wayne Tech',
    'Tyrell',
    'Cyberdyne',
    'Gringotts',
    'Vandelay',
    'Pied Piper',
    'Black Mesa',
    'Massive Dynamic',
    'Oscorp',
    'Dinoco',
  ]
  const sizes = /** as const */ ['small', 'medium', 'large'] as const

  const pick = <T>(arr: readonly T[], i: number) => arr[i % arr.length]
  const emailFromName = (n: string, i: number) =>
    `${n.toLowerCase().replace(/[^a-z]/g, '.')}.${i}@example.test`

  const now = Date.now()
  const days = (n: number) => n * 86_400_000

  // Make 12 clearly "stale" (updated 21–60 days ago) and 8 "fresh" (1–10 days)
  const plan = Array.from({ length: 20 }).map((_, i) => {
    const isStale = i < 12
    const updatedAgo = isStale ? 21 + (i % 40) : 1 + (i % 10) // days
    const createdAgo = updatedAgo + (i % 5) + 1 // ensure createdAt <= updatedAt
    return {
      isStale,
      updatedAt: new Date(now - days(updatedAgo)),
      createdAt: new Date(now - days(createdAgo)),
    }
  })

  // 3) Create leads, then backdate timestamps via DB layer (no hooks)
  for (let i = 0; i < 20; i++) {
    const name = names[i]
    const email = emailFromName(name, i + 1)
    const company = companies[i]
    const companySize = pick(sizes, i)
    const status = i % 3 === 0 ? 'active' : 'new'

    // Create (hooks run here—fine, we’ll backdate after with db update)
    const lead = await payload.create({
      collection: 'leads',
      data: {
        name,
        email,
        company,
        companySize, // 'small' | 'medium' | 'large'
        message: `Hello from ${company}! We’re interested in a demo.`,
        status, // your select: 'new' | 'active' | 'stale'
        form: contactFormId, // optional
      },
      depth: 0,
      overrideAccess: true,
      context: { disableRevalidate: true },
    })

    // Force timestamps into the past without triggering hooks
    const { createdAt, updatedAt } = plan[i]
    await payload.db.updateOne({
      collection: 'leads',
      req,
      where: { id: { equals: lead.id } },
      data: {
        // Payload timestamps
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString(),
      },
    })
  }

  log.info('— Seeded 20 leads (12 stale, 8 fresh)')
}
