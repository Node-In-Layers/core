import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'mocha'
import { assert } from 'chai'
import { create } from '../../../src/globals/services.js'
import { validConfig1 } from '../../mocks.js'

describe('/src/globals/services.ts', () => {
  describe('#create()', () => {
    it('should return an object with loadConfig, getConstants, getRootLogger, and getGlobals', () => {
      const input = {
        environment: 'unit-test',
        workingDirectory: process.cwd(),
      }
      const instance = create(input)
      const actual = {
        loadConfig: typeof instance.loadConfig,
        getConstants: typeof instance.getConstants,
        getRootLogger: typeof instance.getRootLogger,
        getGlobals: typeof instance.getGlobals,
      }
      const expected = {
        loadConfig: 'function',
        getConstants: 'function',
        getRootLogger: 'function',
        getGlobals: 'function',
      }
      assert.deepEqual(actual, expected)
    })

    describe('#getConstants()', () => {
      it('should return the provided runtimeId, workingDirectory, and environment', () => {
        const input = {
          environment: 'unit-test',
          workingDirectory: '/tmp/app',
          runtimeId: 'rid-123',
        }
        const instance = create(input)
        const actual = instance.getConstants()
        const expected = {
          runtimeId: 'rid-123',
          workingDirectory: '/tmp/app',
          environment: 'unit-test',
        }
        assert.deepEqual(actual, expected)
      })

      it('should generate a runtimeId when none is provided', () => {
        const input = {
          environment: 'unit-test',
          workingDirectory: '/tmp/app',
        }
        const instance = create(input)
        const actual = instance.getConstants()
        assert.isString(actual.runtimeId)
        assert.isNotEmpty(actual.runtimeId)
      })
    })

    describe('#getGlobals()', () => {
      it('should invoke domain.globals.create() when domain defines globals', async () => {
        const instance = create({
          environment: 'unit-test',
          workingDirectory: '.',
        })
        const commonGlobals = {
          config: validConfig1(),
          rootLogger: instance.getRootLogger(),
          constants: instance.getConstants(),
        }
        const input = {
          name: 'app1',
          globals: {
            create: () => ({ g: 1 }),
          },
        } as any
        const actual = await instance.getGlobals(commonGlobals, input)
        const expected = { g: 1 }
        assert.deepEqual(actual, expected)
      })

      it('should resolve to an empty object when domain does not define globals', async () => {
        const instance = create({
          environment: 'unit-test',
          workingDirectory: '.',
        })
        const commonGlobals = {
          config: validConfig1(),
          rootLogger: instance.getRootLogger(),
          constants: instance.getConstants(),
        }
        const input = {
          name: 'app1',
        } as any
        const actual = await instance.getGlobals(commonGlobals, input)
        const expected = {}
        assert.deepEqual(actual, expected)
      })
    })

    describe('#loadConfig()', () => {
      it('should load and validate a config.<environment>.mjs file', async () => {
        const originalCwd = process.cwd()
        const tempDir = fs.mkdtempSync(
          path.join(os.tmpdir(), 'nil-globals-valid-')
        )
        const envName = 'unit-test'
        const configPath = path.join(tempDir, `config.${envName}.mjs`)
        const expected = validConfig1()
        fs.writeFileSync(
          configPath,
          `export default () => (${JSON.stringify(expected)})\n`,
          'utf8'
        )
        const instance = create({
          environment: envName,
          workingDirectory: tempDir,
        })
        const actual = await instance.loadConfig().finally(() => {
          process.chdir(originalCwd)
          fs.rmSync(tempDir, { recursive: true, force: true })
        })
        assert.deepEqual(actual, expected)
      })

      it('should throw when no matching config file exists for the environment', async () => {
        const originalCwd = process.cwd()
        const input = {
          environment: 'missing-env-for-unit-test',
          workingDirectory: originalCwd,
        }
        const instance = create(input)
        const actual = await instance
          .loadConfig()
          .then(() => undefined)
          .catch(error => error.message)
        const expected =
          'Could not find a config.missing-env-for-unit-test for mts, ts, mjs, or js.'
        assert.equal(actual, expected)
      })

      it('should fall back to module when loaded config module has no default export', async () => {
        const originalCwd = process.cwd()
        const tempDir = fs.mkdtempSync(
          path.join(os.tmpdir(), 'nil-globals-nodefault-')
        )
        const envName = 'no-default-export'
        const configPath = path.join(tempDir, `config.${envName}.mjs`)
        fs.writeFileSync(configPath, 'export const notDefault = 1\n', 'utf8')
        const instance = create({
          environment: envName,
          workingDirectory: tempDir,
        })
        const actual = await instance
          .loadConfig()
          .then(() => false)
          .catch(error => error instanceof TypeError)
          .finally(() => {
            process.chdir(originalCwd)
            fs.rmSync(tempDir, { recursive: true, force: true })
          })
        const expected = true
        assert.equal(actual, expected)
      })
    })
  })
})
