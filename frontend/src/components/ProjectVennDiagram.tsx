import { useMemo, useState } from 'react'
import { getInitials } from '../lib/format'
import type { WorkloadMember, WorkloadProject } from '../types/api'

interface ProjectVennDiagramProps {
  projects: WorkloadProject[]
  members: WorkloadMember[]
}

const CIRCLE_STYLES = [
  { fill: 'rgba(194, 65, 12, 0.14)', stroke: '#C2410C', dot: 'bg-orange-700', label: '#9A3412' }, // terracotta
  { fill: 'rgba(15, 118, 110, 0.14)', stroke: '#0F766E', dot: 'bg-teal-700', label: '#115E59' }, // teal
  { fill: 'rgba(180, 83, 9, 0.14)', stroke: '#B45309', dot: 'bg-amber-700', label: '#92400E' }, // amber
]

interface RegionPlacement {
  key: string
  label: string
  x: number
  y: number
  members: WorkloadMember[]
}

function getCirclePositions(count: number): Array<{ cx: number; cy: number; r: number; lx: number; ly: number }> {
  if (count === 1) {
    return [{ cx: 260, cy: 175, r: 108, lx: 260, ly: 50 }]
  }
  if (count === 2) {
    return [
      { cx: 195, cy: 175, r: 108, lx: 155, ly: 48 },
      { cx: 325, cy: 175, r: 108, lx: 365, ly: 48 },
    ]
  }
  return [
    { cx: 205, cy: 145, r: 102, lx: 145, ly: 28 },
    { cx: 315, cy: 145, r: 102, lx: 375, ly: 28 },
    { cx: 260, cy: 235, r: 102, lx: 260, ly: 356 },
  ]
}

function getRegionCoordinates(count: number): Record<string, { x: number; y: number }> {
  if (count === 1) {
    return { '1': { x: 260, y: 175 } }
  }
  if (count === 2) {
    return {
      '10': { x: 145, y: 175 },
      '01': { x: 375, y: 175 },
      '11': { x: 260, y: 175 },
    }
  }
  return {
    '100': { x: 148, y: 118 },
    '010': { x: 372, y: 118 },
    '001': { x: 260, y: 292 },
    '110': { x: 260, y: 112 },
    '101': { x: 190, y: 215 },
    '011': { x: 330, y: 215 },
    '111': { x: 260, y: 178 },
  }
}

export function ProjectVennDiagram({ projects, members }: ProjectVennDiagramProps) {
  const selectableProjects = useMemo(
    () => projects.slice(0, 8),
    [projects],
  )
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    projects.slice(0, 3).map((p) => p.id),
  )
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null)

  const activeProjects = useMemo(() => {
    const valid = selectedIds
      .map((id) => projects.find((p) => p.id === id))
      .filter((p): p is WorkloadProject => Boolean(p))
    if (valid.length > 0) return valid.slice(0, 3)
    return projects.slice(0, 3)
  }, [selectedIds, projects])

  const toggleProject = (id: number) => {
    setSelectedIds((prev) => {
      const current = prev.filter((x) => projects.some((p) => p.id === x))
      if (current.includes(id)) {
        if (current.length <= 1) return current
        return current.filter((x) => x !== id)
      }
      if (current.length >= 3) {
        return [...current.slice(1), id]
      }
      return [...current, id]
    })
  }

  const freeMembers = useMemo(
    () => members.filter((m) => m.active_tasks === 0),
    [members],
  )

  const regions = useMemo<RegionPlacement[]>(() => {
    const count = activeProjects.length
    if (count === 0) return []
    const coords = getRegionCoordinates(count)
    const buckets: Record<string, WorkloadMember[]> = {}

    for (const member of members) {
      if (member.active_tasks === 0) continue
      const mask = activeProjects
        .map((p) => (member.project_ids.includes(p.id) ? '1' : '0'))
        .join('')
      if (!mask.includes('1')) continue
      if (!buckets[mask]) buckets[mask] = []
      buckets[mask].push(member)
    }

    return Object.entries(buckets).map(([key, bucketMembers]) => {
      const names = activeProjects
        .filter((_, idx) => key[idx] === '1')
        .map((p) => p.name)
      const label =
        names.length === 1 ? `${names[0]} only` : `Shared: ${names.join(' ∩ ')}`
      const pos = coords[key] ?? { x: 260, y: 175 }
      return { key, label, x: pos.x, y: pos.y, members: bucketMembers }
    })
  }, [activeProjects, members])

  const activeRegion = hoveredRegion
    ? regions.find((r) => r.key === hoveredRegion) ?? null
    : null

  if (projects.length === 0) {
    return (
      <div className="flex min-h-[18rem] items-center justify-center rounded-xl border border-dashed border-stone-200 bg-stone-50/50 p-6 text-center text-sm text-stone-500">
        Create projects and assign tasks to see team overlap here.
      </div>
    )
  }

  const circles = getCirclePositions(activeProjects.length)

  return (
    <div className="space-y-4">
      {selectableProjects.length > 3 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold tracking-wide text-stone-400 uppercase">
            Compare (up to 3):
          </span>
          {selectableProjects.map((project) => {
            const idx = activeProjects.findIndex((p) => p.id === project.id)
            const selected = idx !== -1
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => toggleProject(project.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selected
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {selected && (
                  <span className={`h-2 w-2 rounded-full ${CIRCLE_STYLES[idx].dot}`} />
                )}
                {project.name}
              </button>
            )
          })}
        </div>
      )}

      <div className="relative rounded-xl border border-stone-100 bg-[#FAF9F6] p-2">
        <svg
          viewBox="0 0 520 375"
          className="mx-auto h-auto w-full max-w-[520px]"
          role="img"
          aria-label="Project overlap Venn diagram showing which team members share active projects"
        >
          {/* Circles */}
          {activeProjects.map((project, idx) => {
            const pos = circles[idx]
            const style = CIRCLE_STYLES[idx]
            const shortName =
              project.name.length > 22 ? `${project.name.slice(0, 20)}…` : project.name
            return (
              <g key={project.id}>
                <circle
                  cx={pos.cx}
                  cy={pos.cy}
                  r={pos.r}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={2}
                />
                <text
                  x={pos.lx}
                  y={pos.ly}
                  textAnchor="middle"
                  fill={style.label}
                  fontSize="12"
                  fontWeight="700"
                >
                  {shortName}
                </text>
              </g>
            )
          })}

          {/* Member avatar bubbles per Venn region */}
          {regions.map((region) => {
            const maxVisible = 3
            const shown = region.members.slice(0, maxVisible)
            const extra = region.members.length - maxVisible
            const totalDots = shown.length + (extra > 0 ? 1 : 0)
            const spacing = 22
            const startX = region.x - ((totalDots - 1) * spacing) / 2
            const isActive = hoveredRegion === region.key

            return (
              <g
                key={region.key}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredRegion(region.key)}
                onMouseLeave={() => setHoveredRegion(null)}
                onClick={() =>
                  setHoveredRegion((prev) => (prev === region.key ? null : region.key))
                }
              >
                {isActive && (
                  <rect
                    x={startX - 18}
                    y={region.y - 18}
                    width={(totalDots - 1) * spacing + 36}
                    height={36}
                    rx={18}
                    fill="rgba(28,25,23,0.08)"
                  />
                )}
                {shown.map((member, i) => {
                  const cx = startX + i * spacing
                  const bgColor =
                    member.load_status === 'busy'
                      ? '#9A3412'
                      : '#1C1917'
                  return (
                    <g key={member.user_id}>
                      <circle
                        cx={cx}
                        cy={region.y}
                        r={13}
                        fill={bgColor}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                      <text
                        x={cx}
                        y={region.y + 4}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="700"
                      >
                        {getInitials(member.full_name)}
                      </text>
                      <title>{`${member.full_name} (${member.active_tasks} active)`}</title>
                    </g>
                  )
                })}
                {extra > 0 && (
                  <g>
                    <circle
                      cx={startX + shown.length * spacing}
                      cy={region.y}
                      r={13}
                      fill="#57534E"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    <text
                      x={startX + shown.length * spacing}
                      y={region.y + 3.5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="9"
                      fontWeight="700"
                    >
                      +{extra}
                    </text>
                  </g>
                )}
              </g>
            )
          })}
        </svg>

        {/* Legend / Selected region detail bar */}
        <div className="mt-2 rounded-lg border border-stone-200/70 bg-white px-3.5 py-2.5 text-xs">
          {activeRegion ? (
            <div>
              <p className="font-semibold text-stone-900">{activeRegion.label}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {activeRegion.members.map((m) => (
                  <span
                    key={m.user_id}
                    className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 font-medium text-stone-700"
                  >
                    {m.full_name}
                    <span className="text-stone-400">· {m.active_tasks} active</span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-stone-500">
              <span>Hover or click any avatar group to inspect overlap.</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-stone-900" /> Moderate (1–2)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-orange-800" /> Busy (3+)
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Free / Unassigned bench callout */}
      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-emerald-900">
            Free / No active tasks ({freeMembers.length})
          </p>
        </div>
        {freeMembers.length === 0 ? (
          <p className="mt-1 text-xs text-emerald-800/80">
            Everyone on the active team currently has at least 1 open task.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {freeMembers.map((m) => (
              <span
                key={m.user_id}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-emerald-900 ring-1 ring-emerald-200"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {m.full_name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
