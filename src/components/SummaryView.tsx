'use client'

import { useMemo, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import toast from 'react-hot-toast'
import { Download, SlidersHorizontal, Sun, Moon, ChevronDown, ChevronUp } from 'lucide-react'
import { APPLIED_STATUSES } from '@/lib/insights'
import { getLocalLogo, getUniDomain, getUniColor, getUniAbbr, abbrFontScale } from '@/lib/university'

type Tone = 'green' | 'red' | 'amber' | 'blue' | 'slate' | 'purple' | 'faint'

type RowStatus = {
  eligible: { text: string; tone: Tone }
  result: { text: string; tone: Tone }
  isEligible: boolean
  isPassed: boolean
}

function resolveSummaryStatus(status: string, failedAfterInterview: boolean): RowStatus {
  switch (status) {
    case 'ผ่านการคัดเลือก':
      return {
        eligible: { text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
        result: { text: 'ผ่านการคัดเลือก', tone: 'green' },
        isEligible: true,
        isPassed: true,
      }
    case 'สละสิทธิ์':
      return {
        eligible: { text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
        result: { text: 'สละสิทธิ์', tone: 'purple' },
        isEligible: true,
        isPassed: true,
      }
    case 'ไม่ไปสัมภาษณ์':
      return {
        eligible: { text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
        result: { text: 'ไม่ไปสัมภาษณ์', tone: 'slate' },
        isEligible: true,
        isPassed: false,
      }
    case 'รอประกาศผล':
    case 'ติดสัมภาษณ์':
      return {
        eligible: { text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
        result: { text: 'รอประกาศผล', tone: 'amber' },
        isEligible: true,
        isPassed: false,
      }
    case 'ไม่ผ่านการคัดเลือก':
      if (failedAfterInterview) {
        return {
          eligible: { text: 'มีสิทธิ์สัมภาษณ์', tone: 'green' },
          result: { text: 'ไม่ผ่านสัมภาษณ์', tone: 'red' },
          isEligible: true,
          isPassed: false,
        }
      }
      return {
        eligible: { text: 'ไม่มีสิทธิ์สัมภาษณ์', tone: 'red' },
        result: { text: '—', tone: 'faint' },
        isEligible: false,
        isPassed: false,
      }
    case 'ยื่นสมัครแล้ว':
      return {
        eligible: { text: 'รอประกาศรายชื่อ', tone: 'blue' },
        result: { text: '—', tone: 'faint' },
        isEligible: false,
        isPassed: false,
      }
    default:
      return {
        eligible: { text: 'ยังไม่ยื่น', tone: 'slate' },
        result: { text: '—', tone: 'faint' },
        isEligible: false,
        isPassed: false,
      }
  }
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

function SummaryUniLogo({ university, logoUrl, size = 64 }: { university: string; logoUrl?: string | null; size?: number }) {
  const [imgError, setImgError] = useState(false)
  const localLogo = getLocalLogo(university)
  const domain = getUniDomain(university)
  const color = getUniColor(university)
  const abbr = getUniAbbr(university)

  const rawSrc = logoUrl || localLogo || (domain ? `https://www.google.com/s2/favicons?sz=128&domain=${domain}` : null)
  // ใช้ proxy เฉพาะลิงก์ภายนอกเพื่อให้ export PNG ไม่ติด CORS
  const src = rawSrc && /^https?:\/\//i.test(rawSrc)
    ? `/api/logo-proxy?url=${encodeURIComponent(rawSrc)}`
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

export default function SummaryView({ programs }: { programs: any[] }) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)

  const [pngTheme, setPngTheme] = useState<'light' | 'dark'>('light')
  const [title, setTitle] = useState('สรุปผลการยื่นสมัครรอบ Portfolio')
  const [showStats, setShowStats] = useState(true)
  const [showWatermark, setShowWatermark] = useState(true)
  const [watermarkText, setWatermarkText] = useState('base_happy19')
  const [includeUnapplied, setIncludeUnapplied] = useState(false)
  const [showCustomize, setShowCustomize] = useState(false)

  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set())
  const [failedAfterInterviewIds, setFailedAfterInterviewIds] = useState<Set<string>>(new Set())

  const candidatePrograms = useMemo(() => {
    return programs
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
  }, [programs, includeUnapplied])

  const visiblePrograms = useMemo(
    () => candidatePrograms.filter(p => !excludedIds.has(p.id)),
    [candidatePrograms, excludedIds]
  )

  const rows = useMemo(
    () =>
      visiblePrograms.map(p => ({
        program: p,
        meta: resolveSummaryStatus(p.status, failedAfterInterviewIds.has(p.id)),
      })),
    [visiblePrograms, failedAfterInterviewIds]
  )

  const stats = useMemo(() => {
    const total = rows.length
    const eligible = rows.filter(r => r.meta.isEligible).length
    const passed = rows.filter(r => r.meta.isPassed).length
    return { total, eligible, passed }
  }, [rows])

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

  const handleDownloadPng = async () => {
    const node = cardRef.current
    if (!node || exporting) return
    setExporting(true)
    const loading = toast.loading('กำลังสร้างไฟล์ภาพ PNG…')
    try {
      // รอให้รูปและฟอนต์โหลดครบก่อนแคปภาพ
      if (document.fonts?.ready) await document.fonts.ready
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 2.5,
        backgroundColor: pngTheme === 'dark' ? '#12172a' : '#ffffff',
      })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `tcas-summary-${new Date().toISOString().slice(0, 10)}.png`
      a.click()
      toast.success('ดาวน์โหลดภาพสรุปผล (.png) แล้ว', { id: loading })
    } catch (err) {
      console.error(err)
      toast.error('สร้างภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', { id: loading })
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="sum-page" aria-label="สรุปผลการยื่นสมัคร">
      {/* Controls bar (ไม่อยู่ในไฟล์ PNG ที่ดาวน์โหลด) */}
      <div className="sum-controls">
        <div className="sum-controls-top">
          <div>
            <h2 className="sum-controls-title">สรุปผลการยื่นสมัคร (ส่งออกเป็น PNG)</h2>
            <p className="sum-controls-sub">เรียงตามมหาวิทยาลัยที่ประกาศผลใหม่สุด → เก่าสุด</p>
          </div>
          <button
            className="btn btn-primary"
            onClick={handleDownloadPng}
            disabled={exporting || rows.length === 0}
          >
            <Download size={16} />
            {exporting ? 'กำลังสร้างภาพ…' : 'ดาวน์โหลดเป็น PNG'}
          </button>
        </div>

        <div className="sum-controls-row">
          <div className="sum-field">
            <span className="sum-label">ธีมภาพ:</span>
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
            ปรับหัวข้อ / คัดเลือกรายการ
            {showCustomize ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {showCustomize && (
          <div className="sum-drawer">
            <div className="sum-drawer-head">
              <label className="sum-drawer-title-field">
                <span>หัวข้อบนภาพ:</span>
                <input
                  type="text"
                  className="sum-input"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="สรุปผลการยื่นสมัครรอบ Portfolio"
                />
              </label>
            </div>

            {candidatePrograms.length > 0 && (
              <div className="sum-pick-list">
                {candidatePrograms.map(p => {
                  const checked = !excludedIds.has(p.id)
                  const isFailed = p.status === 'ไม่ผ่านการคัดเลือก'
                  const afterInterview = failedAfterInterviewIds.has(p.id)
                  return (
                    <div key={p.id} className="sum-pick-item">
                      <label className="sum-pick-label">
                        <input type="checkbox" checked={checked} onChange={() => toggleExclude(p.id)} />
                        <span>
                          <b>{p.university}</b>
                          {p.major ? ` — ${p.major}` : p.faculty ? ` — ${p.faculty}` : ''}
                        </span>
                      </label>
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
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* PNG Export Canvas Area */}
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
          <div ref={cardRef} className="sum-card" data-png-theme={pngTheme}>
            {showWatermark && watermarkBg && (
              <div
                className="sum-watermark"
                style={{ backgroundImage: watermarkBg }}
                aria-hidden="true"
              />
            )}

            <div className="sum-card-head">
              <div>
                <div className="sum-kicker">TCAS PORTFOLIO SUMMARY</div>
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

            <div className="sum-table-outer">
              <div className="sum-table-frame">
                <table className="sum-table">
                  <thead>
                    <tr>
                      <th className="col-uni">มหาวิทยาลัย</th>
                      <th className="col-info">รอบ / โครงการ / คณะ–สาขา</th>
                      <th className="col-status">สิทธิ์สัมภาษณ์</th>
                      <th className="col-status">ผลการสัมภาษณ์</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ program: p, meta }) => {
                      const hasRoundOrFaculty = Boolean(p.round || p.faculty)
                      const primaryLine = p.major || p.curriculum || p.faculty || p.university
                      const secondaryLine =
                        p.curriculum && p.curriculum !== primaryLine
                          ? p.curriculum
                          : p.major && p.faculty && !hasRoundOrFaculty
                            ? p.faculty
                            : ''

                      return (
                        <tr key={p.id}>
                          <td className="cell-uni">
                            <div className="sum-uni-stack">
                              <SummaryUniLogo university={p.university} logoUrl={p.logoUrl} size={64} />
                              <div className="sum-uni-name">{p.university}</div>
                            </div>
                          </td>
                          <td className="cell-info">
                            {hasRoundOrFaculty && (
                              <div className="sum-meta-line">
                                {p.round && <span className="sum-round">{p.round}</span>}
                                {p.round && p.faculty && <span className="sum-dot">•</span>}
                                {p.faculty && <span className="sum-faculty">{p.faculty}</span>}
                              </div>
                            )}
                            <div className="sum-major">{primaryLine}</div>
                            {secondaryLine && <div className="sum-project">{secondaryLine}</div>}
                          </td>
                          <td className="cell-status">
                            <span className="sum-status-text" data-tone={meta.eligible.tone}>
                              {meta.eligible.text}
                            </span>
                          </td>
                          <td className="cell-status">
                            <span className="sum-status-text" data-tone={meta.result.tone}>
                              {meta.result.text}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
