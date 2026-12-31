export type UserRole = 'admin' | 'manager' | 'employee'
export type ProjectStatus = 'active' | 'completed' | 'archived'
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskSortBy = 'created_at' | 'priority' | 'due_date' | 'estimated_hours'
export type TaskActivityAction =
  | 'created'
  | 'updated'
  | 'status_changed'
  | 'assigned'
  | 'unassigned'

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface Organization {
  id: number
  name: string
  slug: string
}

export interface User {
  id: number
  full_name: string
  email: string
  role: UserRole
  is_active: boolean
  organization_id: number
  organization: Organization
  created_at: string
  updated_at: string
}

export interface UserSummary {
  id: number
  full_name: string
  email: string
  role: UserRole
  is_active: boolean
}

export interface TeamMember {
  id: number
  full_name: string
  email: string
  role: UserRole
  is_active: boolean
}

export interface TeamMemberCreatePayload {
  full_name: string
  email: string
  password: string
  role: UserRole
}

export interface TeamMemberUpdatePayload {
  full_name?: string
  role?: UserRole
  is_active?: boolean
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user: User
}

export interface LoginPayload {
  email: string
  password: string
  /** Only needed when the same email and password work in several organizations. */
  organization_id?: number
}

export interface RegisterPayload {
  organization_name: string
  full_name: string
  email: string
  password: string
}

export interface Task {
  id: number
  title: string
  description: string | null
  status: TaskStatus
  position: number
  priority: TaskPriority
  due_date: string | null
  estimated_hours: number | null
  project_id: number
  project_is_archived: boolean
  assignee_id: number | null
  assignee: UserSummary | null
  created_at: string
  updated_at: string
}

export interface TaskActivity {
  id: number
  task_id: number
  action: TaskActivityAction
  field_name: string | null
  old_value: string | null
  new_value: string | null
  actor: UserSummary | null
  created_at: string
}

export interface TaskCreatePayload {
  title: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  due_date?: string | null
  estimated_hours?: number | null
  project_id: number
  assignee_id?: number | null
}

export interface TaskUpdatePayload {
  title?: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  due_date?: string | null
  estimated_hours?: number | null
  assignee_id?: number | null
}

export interface TaskFilters {
  project_id?: number
  status?: TaskStatus | ''
  priority?: TaskPriority | ''
  assignee_id?: number | 'unassigned' | ''
  search?: string
  sort_by?: TaskSortBy
  sort_order?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

export interface BoardFilters {
  priority?: TaskPriority | ''
  assignee_id?: number | 'unassigned' | ''
  search?: string
}

export interface Project {
  id: number
  name: string
  description: string | null
  status: ProjectStatus
  owner_id: number | null
  owner: UserSummary | null
  archived_at: string | null
  archived_by: UserSummary | null
  task_count: number
  total_estimated_hours: number
  remaining_estimated_hours: number
  status_counts: Record<TaskStatus, number>
  created_at: string
  updated_at: string
}

export interface ProjectMember {
  user: UserSummary
  is_owner: boolean
  added_at: string
}

export interface ProjectCreatePayload {
  name: string
  description?: string | null
  status?: ProjectStatus
  owner_id?: number | null
}

export interface ProjectUpdatePayload {
  name?: string
  description?: string | null
  status?: ProjectStatus
  owner_id?: number | null
}

export interface EmployeeTaskCount {
  user_id: number
  full_name: string
  email: string
  role: UserRole
  is_active: boolean
  total_tasks: number
  todo: number
  in_progress: number
  review: number
  done: number
}

export interface DashboardSummary {
  total_projects: number
  total_tasks: number
  unassigned_tasks: number
  overdue_tasks: number
  total_estimated_hours: number
  remaining_estimated_hours: number
  tasks_by_status: Record<TaskStatus, number>
  employee_distribution: EmployeeTaskCount[]
  recent_projects: Project[]
}

export type LoadStatus = 'free' | 'moderate' | 'busy'

export interface WorkloadTaskItem {
  id: number
  title: string
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
  estimated_hours: number | null
  project_id: number
  project_name: string
  is_overdue: boolean
}

export interface WorkloadMember {
  user_id: number
  full_name: string
  email: string
  role: UserRole
  is_active: boolean
  todo: number
  in_progress: number
  review: number
  done: number
  active_tasks: number
  overdue_tasks: number
  estimated_hours_remaining: number
  load_status: LoadStatus
  project_ids: number[]
  active_task_items: WorkloadTaskItem[]
}

export interface WorkloadProject {
  id: number
  name: string
  active_task_count: number
  member_ids: number[]
}

export interface TeamWorkload {
  availability_counts: Record<LoadStatus, number>
  members: WorkloadMember[]
  projects: WorkloadProject[]
  unassigned_tasks: WorkloadTaskItem[]
}

export type NotificationType =
  | 'task_assigned'
  | 'task_status_changed'
  | 'mentioned'
  | 'issue_raised'
  | 'issue_assigned'
  | 'comment_reply'
  | 'project_archived'
  | 'file_uploaded'

export interface AppNotification {
  id: number
  type: NotificationType
  message: string
  excerpt: string | null
  actor: UserSummary | null
  project_id: number
  task_id: number | null
  issue_id: number | null
  read_at: string | null
  created_at: string
}

export type AuditCategory = 'project' | 'task' | 'issue' | 'file' | 'team'

export interface AuditLogEntry {
  id: number
  actor_id: number | null
  actor_name: string
  category: AuditCategory
  message: string
  project_id: number | null
  created_at: string
}

export interface CommentCreatePayload {
  body: string
  parent_id: number | null
}

export interface Comment {
  id: number
  parent_id: number | null
  body: string
  is_deleted: boolean
  author: UserSummary | null
  created_at: string
}

export type IssueSeverity = 'critical' | 'high' | 'medium' | 'low'
export type IssueStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export interface Issue {
  id: number
  project_id: number
  project_is_archived: boolean
  title: string
  description: string | null
  severity: IssueSeverity
  status: IssueStatus
  reporter: UserSummary | null
  assignee: UserSummary | null
  task: { id: number; title: string } | null
  created_at: string
  updated_at: string
}

export interface IssueFilters {
  status?: IssueStatus
  severity?: IssueSeverity
  assignee_id?: number
}

export interface IssueFormValues {
  title: string
  description: string | null
  severity: IssueSeverity
  assignee_id: number | null
  task_id: number | null
}

export type IssueCreatePayload = IssueFormValues & { project_id: number }
export type IssueUpdatePayload = Partial<IssueFormValues> & { status?: IssueStatus }

export type IssueActivity = Omit<TaskActivity, 'task_id'>

export interface Attachment {
  id: number
  project_id: number
  task_id: number | null
  file_name: string
  content_type: string
  size_bytes: number
  uploaded_by: UserSummary | null
  created_at: string
}
