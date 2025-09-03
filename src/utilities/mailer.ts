import nodemailer, { type SentMessageInfo } from 'nodemailer'

/**
 * Single shared transporter.
 * secure=false for 587 (STARTTLS), secure=true for 465 (SMTPS).
 */
const port = Number(process.env.SMTP_PORT ?? 587)
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port,
  secure: port === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  // Optional hardening:
  // tls: { rejectUnauthorized: true },
})

/** Optional: verify SMTP credentials/connection (useful in dev or on boot) */
export async function verifyMailer(): Promise<void> {
  await transporter.verify()
}

/** Options for sending a simple email */
export type SendEmailOptions = {
  to: string | string[]
  subject: string
  text?: string
  html?: string
  from?: string
  cc?: string | string[]
  bcc?: string | string[]
  replyTo?: string
  headers?: Record<string, string>
}

/**
 * Send an email. Returns Nodemailer SentMessageInfo with messageId / accepted / rejected.
 * Throwing bubbles up to your hook where you already catch & log.
 */
export async function sendEmail({
  to,
  subject,
  text,
  html,
  from = process.env.MAIL_FROM!,
  cc,
  bcc,
  replyTo,
  headers,
}: SendEmailOptions): Promise<SentMessageInfo> {
  if (!to) throw new Error('Missing "to"')
  if (!subject) throw new Error('Missing "subject"')
  if (!text && !html) {
    // Text fallback to avoid empty body
    text = ''
  }
  if (!from) {
    throw new Error('Missing "from" (set MAIL_FROM in env or pass from)')
  }

  return transporter.sendMail({
    from,
    to,
    cc,
    bcc,
    replyTo,
    subject,
    text,
    html,
    headers,
  })
}
