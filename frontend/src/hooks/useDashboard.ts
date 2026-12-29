import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type { DashboardSummary, TeamWorkload } from '../types/api'

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiRequest<DashboardSummary>('/dashboard'),
  })
}

export function useTeamWorkload(enabled = true) {
  return useQuery({
    queryKey: ['workload'],
    queryFn: () => apiRequest<TeamWorkload>('/dashboard/workload'),
    enabled,
  })
}
