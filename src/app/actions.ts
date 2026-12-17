'use server'

import { prisma } from '@/lib/db'
import { revalidatePath } from 'next/cache'
import { resolveAutoStatus } from '@/lib/utils'
import { clearSummaryPdfCache } from '@/lib/summary-cache'

export async function getPrograms() {
  const programs = await prisma.program.findMany({
    include: { 
      documents: true,
      university: true,
      faculty: true,
      major: true,
      curriculum: true,
      round: true,
      status: true
    },
    orderBy: { createdAt: 'asc' }
  })
  
  const updates: Promise<any>[] = []
  for (const p of programs) {
    const curStatus = p.status?.name || 'รอประกาศเกณฑ์'
    const nextStatus = resolveAutoStatus({ ...p, status: curStatus })
    if (nextStatus !== curStatus) {
      p.status = { ...p.status, name: nextStatus } as any
      updates.push((async () => {
        const s = await prisma.status.upsert({
          where: { name: nextStatus },
          update: {},
          create: { name: nextStatus }
        })
        return prisma.program.update({
          where: { id: p.id },
          data: { statusId: s.id }
        })
      })())
    }
  }
  if (updates.length > 0) {
    await Promise.all(updates)
    await cleanupOrphans()
    await clearSummaryPdfCache()
  }

  return programs.map((p: any) => ({
    ...p,
    university: p.university?.name || '',
    faculty: p.faculty?.name || '',
    major: p.major?.name || '',
    curriculum: p.curriculum?.name || '',
    round: p.round?.name || '',
    status: p.status?.name || 'รอประกาศเกณฑ์',
  }))
}

export async function verifyPin(pin: string) {
  return pin === process.env.TRACKER_PIN
}

export async function getSuggestions() {
  const [unis, facs, majors, currs] = await Promise.all([
    prisma.university.findMany({ select: { name: true } }),
    prisma.faculty.findMany({ select: { name: true } }),
    prisma.major.findMany({ select: { name: true } }),
    prisma.curriculum.findMany({ select: { name: true } }),
  ])
  return {
    universities: unis.map(u => u.name),
    faculties: facs.map(f => f.name),
    majors: majors.map(m => m.name),
    curriculums: currs.map(c => c.name),
  }
}

async function resolveRelations(data: any) {
  const { university, faculty, major, curriculum, round, status, customSystem, ...rest } = data
  const relations: any = {}

  if (university) {
    const u = await prisma.university.upsert({ where: { name: university }, update: {}, create: { name: university } })
    relations.universityId = u.id
  }
  if (faculty) {
    const f = await prisma.faculty.upsert({ where: { name: faculty }, update: {}, create: { name: faculty } })
    relations.facultyId = f.id
  } else {
    relations.facultyId = null
  }
  if (major) {
    const m = await prisma.major.upsert({ where: { name: major }, update: {}, create: { name: major } })
    relations.majorId = m.id
  } else {
    relations.majorId = null
  }
  if (curriculum) {
    const c = await prisma.curriculum.upsert({ where: { name: curriculum }, update: {}, create: { name: curriculum } })
    relations.curriculumId = c.id
  } else {
    relations.curriculumId = null
  }
  if (round) {
    const r = await prisma.round.upsert({ where: { name: round }, update: {}, create: { name: round } })
    relations.roundId = r.id
  } else {
    relations.roundId = null
  }
  if (status) {
    const s = await prisma.status.upsert({ where: { name: status }, update: {}, create: { name: status } })
    relations.statusId = s.id
  } else {
    const s = await prisma.status.upsert({ where: { name: 'รอประกาศเกณฑ์' }, update: {}, create: { name: 'รอประกาศเกณฑ์' } })
    relations.statusId = s.id
  }

  return { rest, relations }
}

export async function createProgram(data: any) {
  const { documents, ...programData } = data
  programData.status = resolveAutoStatus(programData)
  const { rest, relations } = await resolveRelations(programData)
  
  if (relations.universityId) {
    if (rest.logoUrl) {
      await prisma.program.updateMany({
        where: { universityId: relations.universityId },
        data: { logoUrl: rest.logoUrl }
      })
    } else {
      const existing = await prisma.program.findFirst({
        where: { universityId: relations.universityId, logoUrl: { not: null } }
      })
      if (existing && existing.logoUrl) {
        rest.logoUrl = existing.logoUrl
      } else {
        rest.logoUrl = null
      }
    }
  }

  const created = await prisma.program.create({
    data: {
      ...rest,
      ...relations,
      documents: {
        create: documents || []
      }
    },
    include: { documents: true, university: true, faculty: true, major: true, curriculum: true, round: true, status: true }
  })
  await clearSummaryPdfCache()
  revalidatePath('/')
  
  return {
    ...created,
    university: created.university?.name || '',
    faculty: created.faculty?.name || '',
    major: created.major?.name || '',
    curriculum: created.curriculum?.name || '',
    round: created.round?.name || '',
    status: created.status?.name || 'รอประกาศเกณฑ์',
  }
}

export async function updateProgram(id: string, data: any) {
  const { documents, ...programData } = data
  programData.status = resolveAutoStatus(programData)
  const { rest, relations } = await resolveRelations(programData)
  
  if (relations.universityId) {
    if (rest.logoUrl !== undefined) {
      if (rest.logoUrl) {
        await prisma.program.updateMany({
          where: { universityId: relations.universityId },
          data: { logoUrl: rest.logoUrl }
        })
      } else if (rest.logoUrl === '') {
        await prisma.program.updateMany({
          where: { universityId: relations.universityId },
          data: { logoUrl: null }
        })
        rest.logoUrl = null
      }
    }
  }

  const updated = await prisma.program.update({
    where: { id },
    data: {
      ...rest,
      ...relations,
      documents: {
        deleteMany: {},
        create: documents || []
      }
    },
    include: {
      documents: true,
      university: true,
      faculty: true,
      major: true,
      curriculum: true,
      round: true,
      status: true,
    }
  })
  
  await cleanupOrphans()
  await clearSummaryPdfCache()
  
  revalidatePath('/')
  return {
    ...updated,
    university: updated.university?.name || '',
    faculty: updated.faculty?.name || '',
    major: updated.major?.name || '',
    curriculum: updated.curriculum?.name || '',
    round: updated.round?.name || '',
    status: updated.status?.name || 'รอประกาศเกณฑ์',
  }
}

export async function deleteProgram(id: string) {
  await prisma.program.delete({ where: { id } })
  await cleanupOrphans()
  await clearSummaryPdfCache()
  revalidatePath('/')
}

export async function cleanupOrphansAction() {
  await cleanupOrphans()
  revalidatePath('/')
}

async function cleanupOrphans() {
  await prisma.university.deleteMany({ where: { programs: { none: {} } } })
  await prisma.faculty.deleteMany({ where: { programs: { none: {} } } })
  await prisma.major.deleteMany({ where: { programs: { none: {} } } })
  await prisma.curriculum.deleteMany({ where: { programs: { none: {} } } })
  await prisma.round.deleteMany({ where: { programs: { none: {} } } })
  await prisma.status.deleteMany({ where: { programs: { none: {} } } })
}

export async function toggleDocument(docId: string, done: boolean) {
  await prisma.document.update({
    where: { id: docId },
    data: { done }
  })
  revalidatePath('/')
}

export async function setFeePaid(programId: string, feePaid: boolean) {
  await prisma.program.update({
    where: { id: programId },
    data: { feePaid }
  })
  revalidatePath('/')
}

export async function setPriority(programId: string, priority: number) {
  await prisma.program.update({
    where: { id: programId },
    data: { priority }
  })
  revalidatePath('/')
}

export async function setPriorities(updates: { id: string, priority: number }[]) {
  for (const u of updates) {
    await prisma.program.update({
      where: { id: u.id },
      data: { priority: u.priority }
    })
  }
  revalidatePath('/')
}

export async function updateStatus(programId: string, statusName: string) {
  const s = await prisma.status.upsert({
    where: { name: statusName },
    update: {},
    create: { name: statusName }
  })
  await prisma.program.update({
    where: { id: programId },
    data: { statusId: s.id }
  })
  await clearSummaryPdfCache()
  revalidatePath('/')
}

export async function seedPrograms(programsData: any[]) {
  for (const p of programsData) {
    const { id, documents, ...programData } = p
    await prisma.program.create({
      data: {
        ...programData,
        documents: {
          create: documents || []
        }
      }
    })
  }
  await clearSummaryPdfCache()
  revalidatePath('/')
}
