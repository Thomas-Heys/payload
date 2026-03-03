import type { Payload } from 'payload'

import path from 'path'
import { fileURLToPath } from 'url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { NextRESTClient } from '../__helpers/shared/NextRESTClient.js'

import { devUser } from '../credentials.js'
import { initPayloadInt } from '../__helpers/shared/initPayloadInt.js'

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
    it('should demonstrate that payload.update by ID returns a single doc, not { docs: [...] }', async () => {
      const job = await payload.jobs.queue({
        task: 'SimpleTask',
        input: { message: 'test' },
      })

      const updatedById = await payload.update({
        collection: 'payload-jobs',
        id: job.id,
        data: {},
      })

      // update-by-ID returns a single document — NOT an object with .docs
      // This is the root cause of the bug in updateJobs():
      // it force-casts to ManyOptions and accesses result.docs, which is undefined
      expect(updatedById).toBeDefined()
      expect(updatedById.id).toEqual(job.id)
      expect((updatedById as any).docs).toBeUndefined()

      await payload.delete({ collection: 'payload-jobs', id: job.id })
    })

    it('should run a job to completion when runHooks is true', async () => {
      const job = await payload.jobs.queue({
        task: 'SimpleTask',
        input: { message: 'hello' },
      })

      await payload.jobs.runByID({ id: job.id })

      const completedJob = await payload.findByID({
        collection: 'payload-jobs',
        id: job.id,
      })

      // With runHooks: true, updateJob internally hits the buggy branch
      // (updateJob.ts:62-77) where result.docs is undefined.
      // The job may still "complete" because getUpdateJobFunction.ts:24 falls
      // back to the stale job object, but task output won't be properly reflected.
      expect(completedJob.completedAt).toBeDefined()

      await payload.delete({ collection: 'payload-jobs', id: job.id })
    })
  })
})
