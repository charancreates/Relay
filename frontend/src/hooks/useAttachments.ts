import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../lib/api'
import type { Attachment } from '../types/api'

/** Files belong to a project, or to one task. */
export type AttachmentTarget = { project_id: number } | { task_id: number }

const listKey = (target: AttachmentTarget) => ['attachments', target]

export function useAttachments(target: AttachmentTarget) {
  const [[name, id]] = Object.entries(target)
  return useQuery({
    queryKey: listKey(target),
    queryFn: () => apiRequest<Attachment[]>(`/attachments?${name}=${id}`),
    enabled: Number.isFinite(id) && id > 0,
  })
}

export function useUploadAttachment(target: AttachmentTarget) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      for (const [name, id] of Object.entries(target)) body.set(name, String(id))
      body.set('file', file)
      return apiRequest<Attachment>('/attachments', { method: 'POST', body })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(target) }),
  })
}

export function useDeleteAttachment(target: AttachmentTarget) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (attachmentId: number) =>
      apiRequest<void>(`/attachments/${attachmentId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(target) }),
  })
}

export function fetchAttachmentFile(attachmentId: number) {
  return apiRequest<Blob>(`/attachments/${attachmentId}/file`, { responseType: 'blob' })
}
