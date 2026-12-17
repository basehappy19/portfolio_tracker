import { NextRequest, NextResponse } from 'next/server'
import {
  clearSummaryPdfCache,
  getProgramsDbSignature,
  readSummaryPdfBuffer,
  readSummaryPdfMeta,
  saveSummaryPdfCache,
} from '@/lib/summary-cache'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const optionsHash = req.nextUrl.searchParams.get('key') || ''
  const metaOnly = req.nextUrl.searchParams.get('meta') === '1'
  const asDownload = req.nextUrl.searchParams.get('download') === '1'

  const [dbSignature, meta] = await Promise.all([
    getProgramsDbSignature(),
    readSummaryPdfMeta(),
  ])

  if (!meta) {
    if (metaOnly) return NextResponse.json({ exists: false, reason: 'missing' })
    return NextResponse.json({ error: 'No cached PDF' }, { status: 404 })
  }

  // หากข้อมูลในฐานข้อมูลเปลี่ยนแปลง ให้ลบไฟล์แคชเก่าทิ้งทันที
  if (meta.dbSignature !== dbSignature) {
    await clearSummaryPdfCache()
    if (metaOnly) return NextResponse.json({ exists: false, reason: 'data_changed' })
    return NextResponse.json({ error: 'Cached PDF invalidated by data change' }, { status: 404 })
  }

  if (optionsHash && meta.optionsHash !== optionsHash) {
    if (metaOnly) return NextResponse.json({ exists: false, reason: 'options_changed' })
    return NextResponse.json({ error: 'Options changed' }, { status: 404 })
  }

  if (metaOnly) {
    const version = encodeURIComponent(meta.createdAt)
    return NextResponse.json({
      exists: true,
      filename: meta.filename,
      pageCount: meta.pageCount,
      createdAt: meta.createdAt,
      url: `/api/summary-pdf?key=${encodeURIComponent(meta.optionsHash)}&v=${version}`,
      downloadUrl: `/api/summary-pdf?key=${encodeURIComponent(meta.optionsHash)}&download=1&v=${version}`,
    })
  }

  const buf = await readSummaryPdfBuffer(meta.file)
  if (!buf) {
    await clearSummaryPdfCache()
    return NextResponse.json({ error: 'Cached PDF file missing' }, { status: 404 })
  }

  const disposition = asDownload ? 'attachment' : 'inline'
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${meta.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'no-store',
    },
  })
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData()
    const file = form.get('file')
    const optionsHash = String(form.get('optionsHash') || '').trim()
    const filename = String(form.get('filename') || `tcas-summary-${new Date().toISOString().slice(0, 10)}.pdf`).trim()
    const pageCount = Math.max(1, Number(form.get('pageCount') || 1))

    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: 'Missing PDF file' }, { status: 400 })
    }
    if (!optionsHash) {
      return NextResponse.json({ error: 'Missing optionsHash' }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const dbSignature = await getProgramsDbSignature()
    const meta = await saveSummaryPdfCache({
      buffer: Buffer.from(arrayBuffer),
      filename,
      pageCount,
      dbSignature,
      optionsHash,
    })

    const version = encodeURIComponent(meta.createdAt)
    return NextResponse.json({
      ok: true,
      filename: meta.filename,
      pageCount: meta.pageCount,
      createdAt: meta.createdAt,
      url: `/api/summary-pdf?key=${encodeURIComponent(meta.optionsHash)}&v=${version}`,
      downloadUrl: `/api/summary-pdf?key=${encodeURIComponent(meta.optionsHash)}&download=1&v=${version}`,
    })
  } catch (err) {
    console.error('Failed to cache summary PDF:', err)
    return NextResponse.json({ error: 'Failed to save PDF' }, { status: 500 })
  }
}

export async function DELETE() {
  await clearSummaryPdfCache()
  return NextResponse.json({ ok: true })
}
