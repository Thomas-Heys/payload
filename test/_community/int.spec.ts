import type { Payload } from 'payload'

import path from 'path'
import { fileURLToPath } from 'url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { NextRESTClient } from '../__helpers/shared/NextRESTClient.js'

import { initPayloadInt } from '../__helpers/shared/initPayloadInt.js'
import { devUser } from '../credentials.js'

let payload: Payload
let token: string
let restClient: NextRESTClient

const { email, password } = devUser
const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

describe('_Community Tests', () => {
  beforeAll(async () => {
    const initialized = await initPayloadInt(dirname)
    ;({ payload, restClient } = initialized)

    const data = await restClient
      .POST('/users/login', {
        body: JSON.stringify({
          email,
          password,
        }),
      })
      .then((res) => res.json())

    token = data.token
  })

  afterAll(async () => {
    await payload.destroy()
  })

  describe('Bug: updateJobs returns undefined when runHooks is true and id is provided', () => {
    it('should show payload.update by ID has no .docs property — root cause of updateJobs bug', async () => {
      const job = await payload.jobs.queue({
        task: 'SimpleTask',
        input: { message: 'test' },
      })

      const updatedById = await payload.update({
        collection: 'payload-jobs',
        id: job.id,
        data: {},
      })

      // payload.update() by ID returns a single document, not { docs: [...] }.
      // updateJobs (updateJob.ts:72) force-casts to ManyOptions and accesses
      // result.docs — which is undefined on a single doc.
      expect(updatedById).toBeDefined()
      expect(updatedById.id).toEqual(job.id)
      expect((updatedById as any).docs).toBeUndefined()

      await payload.delete({ collection: 'payload-jobs', id: job.id })
    })

    it('should show runByID never executes the handler when runHooks is true — job left stuck', async () => {
      const job = await payload.jobs.queue({
        task: 'SimpleTask',
        input: { message: 'hello' },
      })

      const runResult = await payload.jobs.runByID({ id: job.id })

      const jobAfterRun = await payload.findByID({
        collection: 'payload-jobs',
        id: job.id,
      })

      // BUG: updateJob (runJobs/index.ts:202) returns undefined because
      // result.docs is undefined on a single-doc return. The runner sees
      // an empty jobs array and returns { noJobsRemaining: true } without
      // ever executing the handler. The job is left stuck permanently.
      expect(runResult.noJobsRemaining).toBe(true)
      expect(jobAfterRun.processing).toBe(true)
      expect(jobAfterRun.completedAt).toBeUndefined()

      await payload.delete({ collection: 'payload-jobs', id: job.id })
    })
  })
})
