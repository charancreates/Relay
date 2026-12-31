import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type { AuditCategory, AuditLogEntry, PaginatedResponse } from '../types/api'

interface AuditLogFilters {
  category: AuditCategory | ''
  actorId: number | null
  limit: number
  offset: number
}

export function useAuditLogs(filters: AuditLogFilters, enabled: boolean) {
  return useQuery({
    queryKey: ['audit-logs', filters],
    queryFn: () => {
      const params = new URLSearchParams({
        limit: String(filters.limit),
        offset: String(filters.offset),
      })
      if (filters.category) params.set('category', filters.category)
      if (filters.actorId) params.set('actor_id', String(filters.actorId))
      return apiRequest<PaginatedResponse<AuditLogEntry>>(`/audit-logs?${params}`)
    },
    enabled,
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
}
