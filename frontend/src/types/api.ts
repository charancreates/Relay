export type UserRole = 'admin' | 'manager' | 'employee'
export type ProjectStatus = 'active' | 'completed' | 'archived'
export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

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
  priority: TaskPriority
  due_date: string | null
  project_id: number
  assignee_id: number | null
  assignee: UserSummary | null
  created_at: string
  updated_at: string
}

export interface TaskCreatePayload {
  title: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  due_date?: string | null
  project_id: number
  assignee_id?: number | null
}

export interface TaskUpdatePayload {
  title?: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  due_date?: string | null
  assignee_id?: number | null
}

export interface TaskFilters {
  project_id?: number
  status?: TaskStatus | ''
  assignee_id?: number | 'unassigned' | ''
  search?: string
  sort_by?: 'created_at' | 'priority'
  sort_order?: 'asc' | 'desc'
}

export interface Project {
  id: number
  name: string
  description: string | null
  status: ProjectStatus
  owner_id: number | null
  owner: UserSummary | null
  task_count: number
  created_at: string
  updated_at: string
}

export interface ProjectDetail extends Project {
  status_counts: Record<TaskStatus, number>
  tasks: Task[]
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

export interface StatusCount {
  status: TaskStatus
  count: number
}

export interface EmployeeTaskCount {
  user_id: number
  full_name: string
  email: string
  role: UserRole
  total_tasks: number
  todo: number
  in_progress: number
  done: number
}

export interface DashboardSummary {
  total_projects: number
  total_tasks: number
  unassigned_tasks: number
  tasks_by_status: Record<TaskStatus, number>
  status_breakdown: StatusCount[]
  employee_distribution: EmployeeTaskCount[]
}
