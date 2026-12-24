import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type { DashboardSummary } from '../types/api'

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiRequest<DashboardSummary>('/dashboard'),
  })
}
