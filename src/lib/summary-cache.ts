import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'
import { prisma } from './db'

const CACHE_DIR = path.join(process.cwd(), '.cache', 'summary-pdf')
const META_FILE = path.join(CACHE_DIR, 'meta.json')

export type SummaryPdfMeta = {
  file: string
  filename: string
  pageCount: number
  dbSignature: string
  optionsHash: string
  createdAt: string
}

export async function getProgramsDbSignature(): Promise<string> {
  const rows = await prisma.program.findMany({
    select: {
      id: true,
      updatedAt: true,
      statusId: true,
      universityId: true,
      facultyId: true,
      majorId: true,
      roundId: true,
    },
    orderBy: { id: 'asc' },
  })
  const raw = rows
    .map(
      r =>
        `${r.id}:${r.updatedAt.toISOString()}:${r.statusId || ''}:${r.universityId}:${r.facultyId || ''}:${r.majorId || ''}:${r.roundId || ''}`
    )
    .join('|')
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24)
}

export async function clearSummaryPdfCache(): Promise<void> {
  try {
    const entries = await fs.readdir(CACHE_DIR)
    await Promise.all(
      entries.map(name => fs.unlink(path.join(CACHE_DIR, name)).catch(() => {}))
    )
  } catch {
    // directory does not exist yet
  }
}

export async function readSummaryPdfMeta(): Promise<SummaryPdfMeta | null> {
  try {
    const text = await fs.readFile(META_FILE, 'utf8')
    const meta = JSON.parse(text) as SummaryPdfMeta
    if (!meta?.file) return null
    const pdfPath = path.join(CACHE_DIR, path.basename(meta.file))
    await fs.access(pdfPath)
    return meta
  } catch {
    return null
  }
}

export async function readSummaryPdfBuffer(file: string): Promise<Buffer | null> {
  try {
    const pdfPath = path.join(CACHE_DIR, path.basename(file))
    return await fs.readFile(pdfPath)
  } catch {
    return null
  }
}

export async function saveSummaryPdfCache(params: {
  buffer: Buffer
  filename: string
  pageCount: number
  dbSignature: string
  optionsHash: string
}): Promise<SummaryPdfMeta> {
  await fs.mkdir(CACHE_DIR, { recursive: true })
  // ลบไฟล์เก่าทั้งหมดก่อนเก็บไฟล์ใหม่
  await clearSummaryPdfCache()

  const safeFile = `summary-${Date.now()}.pdf`
  const pdfPath = path.join(CACHE_DIR, safeFile)
  await fs.writeFile(pdfPath, params.buffer)

  const meta: SummaryPdfMeta = {
    file: safeFile,
    filename: params.filename,
    pageCount: params.pageCount,
    dbSignature: params.dbSignature,
    optionsHash: params.optionsHash,
    createdAt: new Date().toISOString(),
  }
  await fs.writeFile(META_FILE, JSON.stringify(meta, null, 2), 'utf8')
  return meta
}
