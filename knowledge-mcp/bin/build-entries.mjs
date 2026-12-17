import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const knowledgeDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/knowledge'
)
const manifestPath = path.join(knowledgeDir, 'manifest.json')
const outputPath = path.join(knowledgeDir, 'entries.json')

const fail = message => {
  console.error(message)
  process.exit(1)
}

const readJson = filePath => {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

const requireNonEmptyString = (value, label) => {
  if (typeof value !== 'string' || value.length === 0) {
    fail(`Manifest item is missing ${label}`)
  }
  return value
}

const loadManifest = () => {
  if (fs.existsSync(manifestPath) === false) {
    fail(`Missing knowledge manifest: ${manifestPath}`)
  }

  const manifest = readJson(manifestPath)
  if (Array.isArray(manifest) === false || manifest.length === 0) {
    fail('Knowledge manifest must be a non-empty array')
  }

  return manifest
}

const loadEntry = (item, seenIds) => {
  const id = requireNonEmptyString(item.id, 'id')
  if (seenIds.includes(id)) {
    fail(`Duplicate knowledge id: ${id}`)
  }

  const name = requireNonEmptyString(item.name, `name for ${id}`)
  const description = requireNonEmptyString(
    item.description,
    `description for ${id}`
  )
  const file = requireNonEmptyString(item.file, `file for ${id}`)
  if (Array.isArray(item.tags) === false) {
    fail(`Manifest item ${id} is missing tags`)
  }
  const tags = item.tags

  if (tags.some(tag => typeof tag !== 'string')) {
    fail(`Manifest item ${id} has a non-string tag`)
  }

  const markdownPath = path.join(knowledgeDir, file)
  if (fs.existsSync(markdownPath) === false) {
    fail(`Missing markdown file for ${id}: ${markdownPath}`)
  }

  const content = fs.readFileSync(markdownPath, 'utf8')
  if (content.trim().length === 0) {
    fail(`Markdown file is empty for ${id}: ${markdownPath}`)
  }

  return {
    id,
    name,
    description,
    content,
    tags,
  }
}

const buildEntries = () => {
  const manifest = loadManifest()
  const entries = manifest.reduce(
    (acc, item) => {
      const entry = loadEntry(item, acc.ids)
      return {
        ids: acc.ids.concat([entry.id]),
        entries: acc.entries.concat([entry]),
      }
    },
    { ids: [], entries: [] }
  ).entries

  fs.writeFileSync(outputPath, JSON.stringify(entries))
  console.info(`Wrote ${entries.length} knowledge entries to ${outputPath}`)
}

buildEntries()
