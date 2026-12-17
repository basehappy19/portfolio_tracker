'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import toast from 'react-hot-toast'
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, ExternalLink, FileDown, GripVertical, ImageDown, Moon, RotateCcw, SlidersHorizontal, Sun, X } from 'lucide-react'
import { APPLIED_STATUSES } from '@/lib/insights'
import { getLocalLogo, getUniDomain, getUniColor, getUniAbbr, abbrFontScale } from '@/lib/university'

type Tone = 'green' | 'red' | 'amber' | 'blue' | 'slate' | 'purple' | 'faint'
type IconKind = 'check' | 'cross' | 'minus' | 'clock' | 'dots' | 'undo' | 'none'

type StatusCell = {
  kind: IconKind
  text: string
  tone: Tone
}

type RowStatus = {
  eligible: StatusCell
  result: StatusCell
  isEligible: boolean
  isPassed: boolean
}

type SummaryRow = {
  program: any
  meta: RowStatus
}

// A4 Portrait at 96dpi (210mm x 297mm)
const A4_WIDTH = 794
const A4_HEIGHT = 1123
const ROWS_PER_PAGE_OPTIONS = [5, 6, 7, 8, 10] as const

type DensitySpec = {
  rowH: number
  logo: number
  circle: number
  icon: number
  uniFs: number
  campusFs: number
  roundFs: number
  facFs: number
  majFs: number
  labelFs: number
  cellPadY: number
}

const DENSITY_BY_ROWS: Record<number, DensitySpec> = {
  5:  { rowH: 186, logo: 74, circle: 60, icon: 36, uniFs: 14,   campusFs: 13,   roundFs: 15.5, facFs: 16.5, majFs: 18,   labelFs: 14,   cellPadY: 14 },
  6:  { rowH: 154, logo: 64, circle: 54, icon: 32, uniFs: 13.5, campusFs: 12.5, roundFs: 15,   facFs: 15.5, majFs: 17,   labelFs: 13.5, cellPadY: 11 },
  7:  { rowH: 132, logo: 54, circle: 48, icon: 28, uniFs: 13,   campusFs: 12,   roundFs: 14.5, facFs: 15,   majFs: 16.5, labelFs: 13,   cellPadY: 9 },
  8:  { rowH: 115, logo: 48, circle: 44, icon: 26, uniFs: 12.5, campusFs: 11.5, roundFs: 14,   facFs: 14.5, majFs: 16,   labelFs: 12.5, cellPadY: 7 },
  10: { rowH: 92,  logo: 40, circle: 38, icon: 22, uniFs: 12,   campusFs: 11,   roundFs: 13,   facFs: 13.5, majFs: 15,   labelFs: 12,   cellPadY: 5 },
}

function hashString(input: string): string {
  let h1 = 0xdeadbeef ^ input.length
  let h2 = 0x41c6ce57 ^ input.length
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

function formatFaculty(raw?: string | null): string {
  const s = (raw || '').trim()
  if (!s) return ''
  if (/^(คณะ|วิทยาลัย|สำนักวิชา|สถาบัน|บัณฑิตวิทยาลัย)/.test(s)) return s
  return `คณะ${s}`
}

function formatMajor(raw?: string | null): string {
  const s = (raw || '').trim()
  if (!s) return ''
  if (/^(สาขาวิชา|สาขา|สำนักวิชา|วิทยาลัย|หลักสูตร)/.test(s)) return s
  return `สาขาวิชา${s}`
}

function splitUniversityCampus(raw?: string | null): { main: string; campus: string } {
  const s = (raw || '').trim()
  if (!s) return { main: '', campus: '' }
  const match = s.match(/^(.*?)\s+((?:วิทยาเขต|ศูนย์)\S.*|\([^)]+\))$/)
  if (match && match[1]) {
    return { main: match[1].trim(), campus: match[2].trim() }
  }
  return { main: s, campus: '' }
}

function resolveSummaryStatus(status: string, failedAfterInterview: boolean, university?: string | null): RowStatus {
  const noInterviewUni = Boolean(university && university.includes('วลัยลักษณ์'))
  const base = ((): RowStatus => {
    switch (status) {
      case 'ผ่านการคัดเลือก':
        return {
          eligible: { kind: 'check', text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
          result: { kind: 'check', text: 'ผ่านการคัดเลือก', tone: 'green' },
          isEligible: true,
          isPassed: true,
        }
      case 'สละสิทธิ์':
        return {
          eligible: { kind: 'check', text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
          result: { kind: 'undo', text: 'สละสิทธิ์', tone: 'purple' },
          isEligible: true,
          isPassed: true,
        }
      case 'สละสิทธิ์สัมภาษณ์':
        return {
          eligible: { kind: 'check', text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
          result: { kind: 'minus', text: 'สละสิทธิ์สัมภาษณ์', tone: 'slate' },
          isEligible: true,
          isPassed: false,
        }
      case 'รอประกาศผล':
      case 'ติดสัมภาษณ์':
        return {
          eligible: { kind: 'check', text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
          result: { kind: 'clock', text: 'รอประกาศผล', tone: 'amber' },
          isEligible: true,
          isPassed: false,
        }
      case 'ไม่ผ่านการคัดเลือก':
        if (failedAfterInterview) {
          return {
            eligible: { kind: 'check', text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
            result: { kind: 'cross', text: 'ไม่ผ่านสัมภาษณ์', tone: 'red' },
            isEligible: true,
            isPassed: false,
          }
        }
        return {
          eligible: { kind: 'cross', text: 'ไม่มีสิทธิ์สัมภาษณ์', tone: 'red' },
          result: { kind: 'none', text: '—', tone: 'faint' },
          isEligible: false,
          isPassed: false,
        }
      case 'ยื่นสมัครแล้ว':
        return {
          eligible: { kind: 'dots', text: 'รอประกาศรายชื่อ', tone: 'blue' },
          result: { kind: 'none', text: '—', tone: 'faint' },
          isEligible: false,
          isPassed: false,
        }
      default:
        return {
          eligible: { kind: 'minus', text: 'ยังไม่ยื่น', tone: 'slate' },
          result: { kind: 'none', text: '—', tone: 'faint' },
          isEligible: false,
          isPassed: false,
        }
    }
  })()

  if (noInterviewUni) {
    return {
      ...base,
      eligible: { kind: 'minus', text: 'ไม่มีสอบสัมภาษณ์', tone: 'slate' },
      isEligible: false,
    }
  }
  return base
}

function StatusIconSvg({ kind, size = 36 }: { kind: IconKind; size?: number }) {
  if (kind === 'check') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M5.5 14.5L11.2 20.2L22.5 8.5" stroke="currentColor" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (kind === 'cross') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M7.5 7.5L20.5 20.5M20.5 7.5L7.5 20.5" stroke="currentColor" strokeWidth="3.8" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'minus') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M6.5 14H21.5" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'clock') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <circle cx="14" cy="14" r="9.5" stroke="currentColor" strokeWidth="2.9" />
        <path d="M14 9V14.5L17.8 16.8" stroke="currentColor" strokeWidth="2.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (kind === 'dots') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <circle cx="7" cy="14" r="2.6" fill="currentColor" />
        <circle cx="14" cy="14" r="2.6" fill="currentColor" />
        <circle cx="21" cy="14" r="2.6" fill="currentColor" />
      </svg>
    )
  }
  if (kind === 'undo') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M9.5 10.5L5.5 14.5L9.5 18.5" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6 14.5H17C19.8 14.5 22 16.7 22 19.5V20" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    )
  }
  return null
}

function StatusCellView({ cell, iconSize }: { cell: StatusCell; iconSize: number }) {
  if (cell.kind === 'none') {
    return <span className="sum-status-dash">—</span>
  }
  return (
    <div className="sum-status-stack" data-tone={cell.tone}>
      <div className="sum-status-circle">
        <StatusIconSvg kind={cell.kind} size={iconSize} />
      </div>
      <span className="sum-status-label">{cell.text}</span>
    </div>
  )
}

function normalizeDateKey(raw?: string | null): string {
  if (!raw) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  if (/^\d{4}-\d{2}$/.test(raw)) return `${raw}-01`
  return ''
}

function getAnnouncementSortKey(p: any): string {
  return (
    normalizeDateKey(p.resultDate) ||
    normalizeDateKey(p.interviewEligibleDate) ||
    normalizeDateKey(p.interviewDate) ||
    normalizeDateKey(p.closeDate) ||
    ''
  )
}

function SummaryUniLogo({ university, logoUrl, size = 44 }: { university: string; logoUrl?: string | null; size?: number }) {
  const [imgError, setImgError] = useState(false)
  const localLogo = getLocalLogo(university)
  const domain = getUniDomain(university)
  const color = getUniColor(university)
  const abbr = getUniAbbr(university)

  const rawSrc = logoUrl || localLogo || (domain ? `https://www.google.com/s2/favicons?sz=128&domain=${domain}` : null)
  const proxyKey = encodeURIComponent(domain || abbr || 'uni')
  const src = rawSrc && /^https?:\/\//i.test(rawSrc)
    ? `/api/logo-proxy/${proxyKey}?url=${encodeURIComponent(rawSrc)}`
    : rawSrc

  const radius = Math.round(size * 0.24)
  const isFullBleed = rawSrc === '/kmutt.png'

  if (!src || imgError) {
    return (
      <div
        aria-hidden
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: color,
          flexShrink: 0,
          display: 'grid',
          placeItems: 'center',
          color: '#fff',
          fontFamily: 'var(--font-display)',
          fontWeight: 800,
          letterSpacing: -0.3,
          fontSize: Math.round(size * abbrFontScale(abbr.length)),
          lineHeight: 1,
          boxShadow: '0 4px 10px -2px rgba(0,0,0,0.16)',
        }}
      >
        {abbr}
      </div>
    )
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        flexShrink: 0,
        background: isFullBleed ? '#e64011' : '#ffffff',
        overflow: 'hidden',
        boxShadow: 'inset 0 0 0 1px rgba(20, 27, 52, 0.1), 0 4px 10px -3px rgba(0, 0, 0, 0.12)',
        display: 'grid',
        placeItems: 'center',
        padding: isFullBleed ? 0 : Math.round(size * 0.1),
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={university}
        width={size}
        height={size}
        crossOrigin="anonymous"
        style={{
          width: '100%',
          height: '100%',
          minWidth: 0,
          minHeight: 0,
          display: 'block',
          objectFit: isFullBleed ? 'cover' : 'contain',
        }}
        onError={() => setImgError(true)}
      />
    </div>
  )
}

function renderRowCells(p: any, meta: RowStatus, density: DensitySpec) {
  const facultyText = formatFaculty(p.faculty)
  const majorText = formatMajor(p.major)
  const uniParts = splitUniversityCampus(p.university)

  return (
    <>
      <td className="cell-uni">
        <div className="sum-uni-stack">
          <SummaryUniLogo university={p.university} logoUrl={p.logoUrl} size={density.logo} />
          <div className="sum-uni-name">
            <div>{uniParts.main}</div>
            {uniParts.campus && <div className="sum-uni-campus">{uniParts.campus}</div>}
          </div>
        </div>
      </td>
      <td className="cell-info">
        {p.round && <div className="sum-round-line">{p.round}</div>}
        {facultyText && <div className="sum-faculty-line">{facultyText}</div>}
        {majorText && <div className="sum-major-line">{majorText}</div>}
      </td>
      <td className="cell-status">
        <StatusCellView cell={meta.eligible} iconSize={density.icon} />
      </td>
      <td className="cell-status">
        <StatusCellView cell={meta.result} iconSize={density.icon} />
      </td>
    </>
  )
}

export default function SummaryView({ programs }: { programs: any[] }) {
  const pageRefs = useRef<(HTMLDivElement | null)[]>([])

  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null)
  const [rowsPerPage, setRowsPerPage] = useState<number>(5)
  const [pngTheme, setPngTheme] = useState<'light' | 'dark'>('light')
  const [title, setTitle] = useState('สรุปผลการยื่นสมัครรอบ Portfolio')
  const [showStats, setShowStats] = useState(true)
  const [showWatermark, setShowWatermark] = useState(true)
  const [watermarkText, setWatermarkText] = useState('base_happy19')
  const [includeUnapplied, setIncludeUnapplied] = useState(false)
  const [showCustomize, setShowCustomize] = useState(false)

  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set())
  const [failedAfterInterviewIds, setFailedAfterInterviewIds] = useState<Set<string>>(new Set())
  const [customOrder, setCustomOrder] = useState<string[] | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [cachedPdf, setCachedPdf] = useState<{ url: string; downloadUrl: string; filename: string; pageCount: number } | null>(null)
  const [pdfPreview, setPdfPreview] = useState<{ url: string; downloadUrl: string; filename: string; pageCount: number; isBlob?: boolean } | null>(null)

  const closePdfPreview = () => {
    setPdfPreview(prev => {
      if (prev?.isBlob) URL.revokeObjectURL(prev.url)
      return null
    })
  }

  useEffect(() => {
    if (!pdfPreview) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePdfPreview()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [pdfPreview])

  useEffect(() => {
    return () => {
      setPdfPreview(prev => {
        if (prev?.isBlob) URL.revokeObjectURL(prev.url)
        return null
      })
    }
  }, [])

  useEffect(() => {
    try {
      const saved = localStorage.getItem('summary_custom_order_v1')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) setCustomOrder(parsed)
      }
      const savedRpp = Number(localStorage.getItem('summary_rows_per_page_v1'))
      if (ROWS_PER_PAGE_OPTIONS.includes(savedRpp as (typeof ROWS_PER_PAGE_OPTIONS)[number])) {
        setRowsPerPage(savedRpp)
      }
    } catch {}
  }, [])

  const updateRowsPerPage = (n: number) => {
    setRowsPerPage(n)
    try { localStorage.setItem('summary_rows_per_page_v1', String(n)) } catch {}
  }

  const density = DENSITY_BY_ROWS[rowsPerPage] || DENSITY_BY_ROWS[5]

  const saveCustomOrder = (next: string[] | null) => {
    setCustomOrder(next)
    try {
      if (next) localStorage.setItem('summary_custom_order_v1', JSON.stringify(next))
      else localStorage.removeItem('summary_custom_order_v1')
    } catch {}
  }

  const candidatePrograms = useMemo(() => {
    const defaultSorted = programs
      .filter(p => includeUnapplied || APPLIED_STATUSES.includes(p.status))
      .sort((a, b) => {
        const ka = getAnnouncementSortKey(a)
        const kb = getAnnouncementSortKey(b)
        if (ka !== kb) {
          if (!ka) return 1
          if (!kb) return -1
          return kb.localeCompare(ka)
        }
        return (a.university || '').localeCompare(b.university || '', 'th')
      })

    if (!customOrder) return defaultSorted
    const rank = new Map(customOrder.map((id, i) => [id, i]))
    return [...defaultSorted].sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER
      const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER
      return ra - rb
    })
  }, [programs, includeUnapplied, customOrder])

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= candidatePrograms.length || fromIndex === toIndex) return
    const ids = candidatePrograms.map(p => p.id)
    const [moved] = ids.splice(fromIndex, 1)
    ids.splice(toIndex, 0, moved)
    saveCustomOrder(ids)
  }

  const visiblePrograms = useMemo(
    () => candidatePrograms.filter(p => !excludedIds.has(p.id)),
    [candidatePrograms, excludedIds]
  )

  const rows: SummaryRow[] = useMemo(
    () =>
      visiblePrograms.map(p => ({
        program: p,
        meta: resolveSummaryStatus(p.status, failedAfterInterviewIds.has(p.id), p.university),
      })),
    [visiblePrograms, failedAfterInterviewIds]
  )

  const stats = useMemo(() => {
    const total = rows.length
    const eligible = rows.filter(r => r.meta.isEligible).length
    const passed = rows.filter(r => r.meta.isPassed).length
    return { total, eligible, passed }
  }, [rows])

  // แบ่งหน้าตามจำนวนที่เลือก
  const pages: SummaryRow[][] = useMemo(() => {
    const out: SummaryRow[][] = []
    for (let i = 0; i < rows.length; i += rowsPerPage) {
      out.push(rows.slice(i, i + rowsPerPage))
    }
    return out
  }, [rows, rowsPerPage])

  const optionsHash = useMemo(() => {
    const payload = JSON.stringify({
      rowsPerPage,
      pngTheme,
      title,
      showStats,
      showWatermark,
      watermarkText: showWatermark ? watermarkText : '',
      includeUnapplied,
      ids: rows.map(r => r.program.id),
      failed: [...failedAfterInterviewIds].sort(),
    })
    return hashString(payload)
  }, [rowsPerPage, pngTheme, title, showStats, showWatermark, watermarkText, includeUnapplied, rows, failedAfterInterviewIds])

  // ตรวจสอบว่ามี PDF ที่สร้างไว้แล้วบนเซิร์ฟเวอร์ (และข้อมูลยังไม่เปลี่ยน) หรือไม่
  useEffect(() => {
    if (rows.length === 0) {
      setCachedPdf(null)
      return
    }
    let cancelled = false
    fetch(`/api/summary-pdf?key=${encodeURIComponent(optionsHash)}&meta=1`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (cancelled) return
        if (data?.exists && data.url) {
          setCachedPdf({
            url: data.url,
            downloadUrl: data.downloadUrl || data.url,
            filename: data.filename,
            pageCount: data.pageCount,
          })
        } else {
          setCachedPdf(null)
        }
      })
      .catch(() => { if (!cancelled) setCachedPdf(null) })
    return () => { cancelled = true }
  }, [optionsHash, rows.length, programs])

  const watermarkBg = useMemo(() => {
    const text = (watermarkText || '').trim()
    if (!showWatermark || !text) return undefined
    const safeText = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
    const fill = pngTheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(20,27,52,0.065)'
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="320"><text x="115" y="78" text-anchor="middle" fill="${fill}" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="20" letter-spacing="0.8" transform="rotate(-15 115 72)">${safeText}</text><text x="415" y="152" text-anchor="middle" fill="${fill}" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="20" letter-spacing="0.8" transform="rotate(-18 415 146)">${safeText}</text><text x="225" y="268" text-anchor="middle" fill="${fill}" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="20" letter-spacing="0.8" transform="rotate(-12 225 262)">${safeText}</text></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }, [showWatermark, watermarkText, pngTheme])

  const toggleExclude = (id: string) => {
    setExcludedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleFailedMode = (id: string) => {
    setFailedAfterInterviewIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleOpenOrBuildPdf = async () => {
    if (exporting || pages.length === 0) return

    // ถ้ามีไฟล์ PDF ล่าสุดเก็บบนเซิร์ฟเวอร์แล้ว เปิดดูได้ทันทีไม่ต้องสร้างใหม่
    if (cachedPdf) {
      setPdfPreview({ ...cachedPdf, isBlob: false })
      return
    }

    setExporting('pdf')
    const loading = toast.loading(`กำลังสร้างและบันทึก PDF (${pages.length} หน้า A4)…`)
    try {
      if (document.fonts?.ready) await document.fonts.ready
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
      const bgColor = pngTheme === 'dark' ? '#12172a' : '#ffffff'

      for (let i = 0; i < pages.length; i++) {
        const el = pageRefs.current[i]
        if (!el) continue
        const dataUrl = await toPng(el, {
          cacheBust: true,
          includeQueryParams: true,
          pixelRatio: 2,
          width: A4_WIDTH,
          height: A4_HEIGHT,
          backgroundColor: bgColor,
        })
        if (i > 0) pdf.addPage('a4', 'portrait')
        pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST')
      }

      const blob = pdf.output('blob')
      const filename = `tcas-summary-${new Date().toISOString().slice(0, 10)}.pdf`

      // อัปโหลดเก็บไว้บนเซิร์ฟเวอร์ (ฝั่งเซิร์ฟเวอร์จะลบไฟล์เก่าออกอัตโนมัติ)
      try {
        const fd = new FormData()
        fd.append('file', blob, filename)
        fd.append('optionsHash', optionsHash)
        fd.append('filename', filename)
        fd.append('pageCount', String(pages.length))
        const res = await fetch('/api/summary-pdf', { method: 'POST', body: fd })
        if (res.ok) {
          const saved = await res.json()
          const item = {
            url: saved.url,
            downloadUrl: saved.downloadUrl || saved.url,
            filename: saved.filename || filename,
            pageCount: saved.pageCount || pages.length,
          }
          setCachedPdf(item)
          setPdfPreview({ ...item, isBlob: false })
          toast.success(`สร้างและบันทึก PDF บนเซิร์ฟเวอร์แล้ว (${pages.length} หน้า)`, { id: loading })
          return
        }
      } catch (uploadErr) {
        console.error('Upload cached PDF failed, falling back to local blob:', uploadErr)
      }

      // fallback กรณีอัปโหลดไม่สำเร็จ
      const blobUrl = URL.createObjectURL(blob)
      setPdfPreview(prev => {
        if (prev?.isBlob) URL.revokeObjectURL(prev.url)
        return { url: blobUrl, downloadUrl: blobUrl, filename, pageCount: pages.length, isBlob: true }
      })
      toast.success(`พร้อมดูตัวอย่าง PDF (${pages.length} หน้า)`, { id: loading })
    } catch (err) {
      console.error(err)
      toast.error('สร้างไฟล์ PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', { id: loading })
    } finally {
      setExporting(null)
    }
  }

  const triggerPdfDownload = () => {
    if (!pdfPreview) return
    const a = document.createElement('a')
    a.href = pdfPreview.downloadUrl
    a.download = pdfPreview.filename
    a.click()
    toast.success(`ดาวน์โหลด ${pdfPreview.filename} แล้ว`)
  }

  const handleDownloadPngPages = async (onlyIndex?: number) => {
    if (exporting || pages.length === 0) return
    const targetIndices = onlyIndex != null ? [onlyIndex] : pages.map((_, i) => i)
    setExporting('png')
    const loading = toast.loading(
      targetIndices.length > 1
        ? `กำลังสร้างภาพ PNG ทั้งหมด ${targetIndices.length} หน้า…`
        : 'กำลังสร้างภาพ PNG…'
    )
    try {
      if (document.fonts?.ready) await document.fonts.ready
      const bgColor = pngTheme === 'dark' ? '#12172a' : '#ffffff'
      const dateStr = new Date().toISOString().slice(0, 10)

      for (let k = 0; k < targetIndices.length; k++) {
        const idx = targetIndices[k]
        const el = pageRefs.current[idx]
        if (!el) continue
        const dataUrl = await toPng(el, {
          cacheBust: true,
          includeQueryParams: true,
          pixelRatio: 2,
          width: A4_WIDTH,
          height: A4_HEIGHT,
          backgroundColor: bgColor,
        })
        const a = document.createElement('a')
        a.href = dataUrl
        a.download =
          pages.length > 1
            ? `tcas-summary-${dateStr}-page-${idx + 1}.png`
            : `tcas-summary-${dateStr}.png`
        a.click()
        if (k < targetIndices.length - 1) {
          await new Promise(r => setTimeout(r, 250))
        }
      }

      toast.success(
        targetIndices.length > 1
          ? `ดาวน์โหลดภาพ PNG ครบทั้ง ${targetIndices.length} หน้าแล้ว`
          : 'ดาวน์โหลดภาพ PNG แล้ว',
        { id: loading }
      )
    } catch (err) {
      console.error(err)
      toast.error('สร้างภาพ PNG ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', { id: loading })
    } finally {
      setExporting(null)
    }
  }

  return (
    <section className="sum-page" aria-label="สรุปผลการยื่นสมัคร">
      {/* Controls bar (ไม่อยู่ในไฟล์ส่งออก) */}
      <div className="sum-controls">
        <div className="sum-controls-top">
          <div>
            <h2 className="sum-controls-title">สรุปผลการยื่นสมัคร (ขนาด A4)</h2>
            <p className="sum-controls-sub">
              {customOrder ? 'เรียงตามลำดับที่กำหนดเอง' : 'เรียงตามมหาวิทยาลัยที่ประกาศผลใหม่สุด → เก่าสุด'}
              {pages.length > 0 && ` • หน้าละ ${rowsPerPage} มหาลัย (${pages.length} หน้า A4)`}
              {cachedPdf && ' • มีไฟล์ PDF พร้อมดูบนเซิร์ฟเวอร์'}
            </p>
          </div>
          <div className="sum-export-actions">
            <button
              className="btn"
              onClick={() => handleDownloadPngPages()}
              disabled={!!exporting || rows.length === 0}
            >
              <ImageDown size={16} />
              {exporting === 'png'
                ? 'กำลังสร้าง PNG…'
                : pages.length > 1
                  ? `ดาวน์โหลด PNG (${pages.length} หน้า)`
                  : 'ดาวน์โหลด PNG'}
            </button>
            <button
              className="btn btn-primary"
              onClick={handleOpenOrBuildPdf}
              disabled={!!exporting || rows.length === 0}
            >
              <FileDown size={16} />
              {exporting === 'pdf'
                ? 'กำลังสร้าง PDF…'
                : cachedPdf
                  ? 'เปิดดู PDF (พร้อมแล้ว)'
                  : 'สร้างและดูตัวอย่าง PDF'}
            </button>
          </div>
        </div>

        <div className="sum-controls-row">
          <div className="sum-field">
            <span className="sum-label">จำนวนต่อหน้า:</span>
            <select
              className="sum-select"
              value={rowsPerPage}
              onChange={e => updateRowsPerPage(Number(e.target.value))}
              aria-label="จำนวนมหาวิทยาลัยต่อหน้า"
            >
              {ROWS_PER_PAGE_OPTIONS.map(n => (
                <option key={n} value={n}>{n} มหาลัย / หน้า</option>
              ))}
            </select>
          </div>

          <div className="sum-field">
            <span className="sum-label">ธีมเอกสาร:</span>
            <div className="sum-seg">
              <button type="button" aria-pressed={pngTheme === 'light'} onClick={() => setPngTheme('light')}>
                <Sun size={13} /> สว่าง
              </button>
              <button type="button" aria-pressed={pngTheme === 'dark'} onClick={() => setPngTheme('dark')}>
                <Moon size={13} /> เข้ม
              </button>
            </div>
          </div>

          <label className="sum-check">
            <input type="checkbox" checked={showStats} onChange={e => setShowStats(e.target.checked)} />
            <span>แสดงตัวเลขสรุปด้านบน</span>
          </label>

          <label className="sum-check">
            <input type="checkbox" checked={showWatermark} onChange={e => setShowWatermark(e.target.checked)} />
            <span>ลายน้ำ</span>
          </label>

          {showWatermark && (
            <input
              type="text"
              className="sum-input sum-input-sm"
              value={watermarkText}
              onChange={e => setWatermarkText(e.target.value)}
              placeholder="ข้อความลายน้ำ"
              aria-label="ข้อความลายน้ำ"
            />
          )}

          <label className="sum-check">
            <input type="checkbox" checked={includeUnapplied} onChange={e => setIncludeUnapplied(e.target.checked)} />
            <span>รวมรายการที่ยังไม่ยื่น</span>
          </label>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowCustomize(v => !v)}
            aria-expanded={showCustomize}
          >
            <SlidersHorizontal size={14} />
            จัดลำดับ / ปรับหัวข้อ / คัดเลือก
            {showCustomize ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {showCustomize && (
          <div className="sum-drawer">
            <div className="sum-drawer-head">
              <label className="sum-drawer-title-field">
                <span>หัวข้อบนเอกสาร:</span>
                <input
                  type="text"
                  className="sum-input"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="สรุปผลการยื่นสมัครรอบ Portfolio"
                />
              </label>
              {customOrder && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    saveCustomOrder(null)
                    toast.success('รีเซ็ตกลับไปเรียงตามวันประกาศผลแล้ว')
                  }}
                >
                  <RotateCcw size={13} /> รีเซ็ตลำดับ
                </button>
              )}
            </div>

            {candidatePrograms.length > 0 && (
              <div className="sum-pick-list">
                {candidatePrograms.map((p, idx) => {
                  const checked = !excludedIds.has(p.id)
                  const isFailed = p.status === 'ไม่ผ่านการคัดเลือก'
                  const afterInterview = failedAfterInterviewIds.has(p.id)
                  return (
                    <div
                      key={p.id}
                      className="sum-pick-item"
                      draggable
                      data-dragging={dragIndex === idx}
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={e => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex != null) moveItem(dragIndex, idx)
                        setDragIndex(null)
                      }}
                      onDragEnd={() => setDragIndex(null)}
                    >
                      <span className="sum-drag-handle" title="ลากเพื่อสลับลำดับ" aria-hidden="true">
                        <GripVertical size={15} />
                      </span>
                      <span className="sum-pick-order">{idx + 1}</span>
                      <label className="sum-pick-label">
                        <input type="checkbox" checked={checked} onChange={() => toggleExclude(p.id)} />
                        <span>
                          <b>{p.university}</b>
                          {p.major ? ` — ${formatMajor(p.major)}` : p.faculty ? ` — ${formatFaculty(p.faculty)}` : ''}
                        </span>
                      </label>
                      <div className="sum-pick-actions">
                        {isFailed && checked && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => toggleFailedMode(p.id)}
                            title="สลับระหว่าง ไม่มีสิทธิ์สัมภาษณ์ กับ ไม่ผ่านสัมภาษณ์"
                          >
                            {afterInterview ? 'แสดงเป็น: ไม่ผ่านสัมภาษณ์' : 'แสดงเป็น: ไม่มีสิทธิ์สัมภาษณ์'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-icon"
                          onClick={() => moveItem(idx, idx - 1)}
                          disabled={idx === 0}
                          aria-label="เลื่อนขึ้น"
                          title="เลื่อนขึ้น"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-icon"
                          onClick={() => moveItem(idx, idx + 1)}
                          disabled={idx === candidatePrograms.length - 1}
                          aria-label="เลื่อนลง"
                          title="เลื่อนลง"
                        >
                          <ArrowDown size={14} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* A4 Pages Preview */}
      {rows.length === 0 ? (
        <div className="empty" style={{ marginTop: 20 }}>
          <h3>ยังไม่มีรายการสำหรับสรุปผล</h3>
          <p>
            {programs.length === 0
              ? 'เพิ่มโครงการที่ยื่นสมัครก่อน แล้วกลับมาดูตารางสรุปที่นี่'
              : 'ยังไม่มีโครงการที่ยื่นสมัครแล้ว ลองติ๊ก "รวมรายการที่ยังไม่ยื่น" เพื่อดูทั้งหมด'}
          </p>
        </div>
      ) : (
        <div className="sum-preview-scroll">
          <div className="sum-pages-stack">
            {pages.map((pageRows, pageIndex) => (
              <div key={pageIndex} className="sum-page-wrap">
                {pages.length > 1 && (
                  <div className="sum-page-bar">
                    <span className="sum-page-indicator">หน้า {pageIndex + 1} / {pages.length} (A4)</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleDownloadPngPages(pageIndex)}
                      disabled={!!exporting}
                    >
                      <ImageDown size={13} /> ดาวน์โหลด PNG หน้านี้
                    </button>
                  </div>
                )}
                <div
                  ref={el => { pageRefs.current[pageIndex] = el }}
                  className="sum-card sum-a4-page"
                  data-png-theme={pngTheme}
                  style={{
                    ['--sum-row-h' as any]: `${density.rowH}px`,
                    ['--sum-cell-py' as any]: `${density.cellPadY}px`,
                    ['--sum-circle-sz' as any]: `${density.circle}px`,
                    ['--sum-uni-fs' as any]: `${density.uniFs}px`,
                    ['--sum-campus-fs' as any]: `${density.campusFs}px`,
                    ['--sum-round-fs' as any]: `${density.roundFs}px`,
                    ['--sum-fac-fs' as any]: `${density.facFs}px`,
                    ['--sum-maj-fs' as any]: `${density.majFs}px`,
                    ['--sum-label-fs' as any]: `${density.labelFs}px`,
                  }}
                >
                  {showWatermark && watermarkBg && (
                    <div
                      className="sum-watermark"
                      style={{ backgroundImage: watermarkBg }}
                      aria-hidden="true"
                    />
                  )}

                  {pageIndex === 0 && (
                    <div className="sum-card-head">
                      <div className="sum-brand-head">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/icon-70.png" alt="TCAS70" className="sum-brand-logo" width={34} height={42} />
                        <h1 className="sum-title">{title || 'สรุปผลการยื่นสมัครรอบ Portfolio'}</h1>
                      </div>

                      {showStats && (
                        <div className="sum-stats">
                          <div className="sum-stat">
                            <div className="sum-stat-label">ยื่นทั้งหมด</div>
                            <div className="sum-stat-num" data-tone="blue">{stats.total}</div>
                          </div>
                          <div className="sum-stat-div" />
                          <div className="sum-stat">
                            <div className="sum-stat-label">มีสิทธิ์สัมภาษณ์</div>
                            <div className="sum-stat-num" data-tone="green">{stats.eligible}</div>
                          </div>
                          <div className="sum-stat-div" />
                          <div className="sum-stat">
                            <div className="sum-stat-label">ผ่านคัดเลือก</div>
                            <div className="sum-stat-num" data-tone="green">{stats.passed}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="sum-table-outer" data-continuation={pageIndex > 0}>
                    <div className="sum-table-frame">
                      <table className="sum-table">
                        <thead>
                          <tr>
                            <th className="col-uni">มหาวิทยาลัย</th>
                            <th className="col-info">รอบ / คณะ / สาขาวิชา</th>
                            <th className="col-status">สิทธิ์สัมภาษณ์</th>
                            <th className="col-status">ผลการสัมภาษณ์</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pageRows.map(({ program: p, meta }) => (
                            <tr key={p.id}>{renderRowCells(p, meta, density)}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PDF Preview Modal */}
      {pdfPreview && (
        <div
          className="sum-pdf-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="ตัวอย่างไฟล์ PDF"
          onClick={e => { if (e.target === e.currentTarget) closePdfPreview() }}
        >
          <div className="sum-pdf-modal">
            <div className="sum-pdf-modal-head">
              <div>
                <h3 className="sum-pdf-modal-title">ตัวอย่างไฟล์ PDF ({pdfPreview.pageCount} หน้า A4)</h3>
                <div className="sum-pdf-modal-sub">{pdfPreview.filename}</div>
              </div>
              <div className="sum-pdf-modal-actions">
                <a
                  href={pdfPreview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  <ExternalLink size={14} /> เปิดในแท็บใหม่
                </a>
                <button type="button" className="btn btn-primary btn-sm" onClick={triggerPdfDownload}>
                  <FileDown size={14} /> ดาวน์โหลด PDF
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-icon"
                  onClick={closePdfPreview}
                  aria-label="ปิดตัวอย่าง"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="sum-pdf-modal-body">
              <iframe src={pdfPreview.url} title="ตัวอย่างไฟล์ PDF" className="sum-pdf-iframe" />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
