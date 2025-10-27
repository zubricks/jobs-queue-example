// Central place to name queues

// Queue = a lane/inbox (just a name like lead-reminders)
// Job = a ticket in that lane (“run workflow X with input Y”)
// Workflow/Task = the code to execute
// autoRun = the worker that pulls jobs from the lane and executes their target
// the queue doesn’t trigger workflows directly; the queue holds jobs. The runner pulls jobs and that’s what ends up executing the workflow (or task).

export const QUEUES = {
  DEFAULT: 'default',
  HOURLY: 'hourly',
  NIGHTLY: 'nightly',
} as const
