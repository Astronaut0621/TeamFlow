import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '../router'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (res) => {
    const { code, message, data } = res.data
    if (code !== 200) {
      ElMessage.error(message || '请求失败')
      return Promise.reject(new Error(message))
    }
    return data
  },
  (err) => {
    const msg = err.response?.data?.message || err.message || '网络错误'
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('userInfo')
      router.push('/login')
    }
    ElMessage.error(msg)
    return Promise.reject(err)
  }
)

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  logout: () => api.post('/auth/logout'),
  profile: () => api.get('/user/profile'),
  updateProfile: (data) => api.put('/user/profile', data),
  updatePassword: (data) => api.put('/user/password', data),
}

export const dashboardApi = {
  get: () => api.get('/dashboard'),
}

export const teamApi = {
  list: () => api.get('/teams'),
  get: (id) => api.get(`/teams/${id}`),
  create: (data) => api.post('/teams', data),
  update: (id, data) => api.put(`/teams/${id}`, data),
  delete: (id) => api.delete(`/teams/${id}`),
  addMember: (id, data) => api.post(`/teams/${id}/members`, data),
  removeMember: (id, userId) => api.delete(`/teams/${id}/members/${userId}`),
  updateMemberRole: (id, userId, role) => api.put(`/teams/${id}/members/${userId}/role`, { role }),
}

export const projectApi = {
  list: (params) => api.get('/projects', { params }),
  get: (id) => api.get(`/projects/${id}`),
  create: (data) => api.post('/projects', data),
  update: (id, data) => api.put(`/projects/${id}`, data),
  delete: (id) => api.delete(`/projects/${id}`),
  archive: (id) => api.post(`/projects/${id}/archive`),
  statistics: (id) => api.get(`/projects/${id}/statistics`),
  addMember: (id, data) => api.post(`/projects/${id}/members`, data),
  removeMember: (id, userId) => api.delete(`/projects/${id}/members/${userId}`),
  updateMemberRole: (id, userId, role) => api.put(`/projects/${id}/members/${userId}/role`, { role }),
  // 风险智能
  health: (id) => api.get(`/projects/${id}/health`),
  riskRadar: (id) => api.get(`/projects/${id}/risk-radar`),
  memberLoad: (id) => api.get(`/projects/${id}/member-load`),
  taskClarity: (id) => api.get(`/projects/${id}/task-clarity`),
  collaborationDebt: (id) => api.get(`/projects/${id}/collaboration-debt`),
  criticalPath: (id, taskId) => api.get(`/projects/${id}/critical-path`, taskId ? { params: { taskId } } : {}),
  suggestions: (id) => api.get(`/projects/${id}/suggestions`),
  simulate: (id, data) => api.post(`/projects/${id}/simulations`, data),
  // 任务一新增
  milestones: (id) => api.get(`/projects/${id}/milestones`),
  createMilestone: (id, data) => api.post(`/projects/${id}/milestones`, data),
  dependencyGraph: (id) => api.get(`/projects/${id}/dependency-graph`),
  files: (id) => api.get(`/projects/${id}/files`),
  uploadFile: (id, data) => api.post(`/projects/${id}/files`, data),
  events: (id, params) => api.get(`/projects/${id}/events`, { params }),
  notes: (id) => api.get(`/projects/${id}/notes`),
  createNote: (id, data) => api.post(`/projects/${id}/notes`, data),
}

export const milestoneApi = {
  update: (id, data) => api.put(`/milestones/${id}`, data),
  delete: (id) => api.delete(`/milestones/${id}`),
}

export const fileApi = {
  versions: (id) => api.get(`/files/${id}/versions`),
  addVersion: (id, data) => api.post(`/files/${id}/versions`, data),
  download: (id) => api.get(`/files/${id}/download`),
}

export const suggestionApi = {
  apply: (id) => api.post(`/projects/suggestions/${id}/apply`),
  ignore: (id) => api.post(`/projects/suggestions/${id}/ignore`),
}

export const taskApi = {
  list: (params) => api.get('/tasks', { params }),
  myTasks: () => api.get('/tasks/user/tasks'),
  get: (id) => api.get(`/tasks/${id}`),
  create: (data) => api.post('/tasks', data),
  update: (id, data) => api.put(`/tasks/${id}`, data),
  updateStatus: (id, status) => api.put(`/tasks/${id}/status`, { status }),
  delete: (id) => api.delete(`/tasks/${id}`),
  comments: (id) => api.get(`/tasks/${id}/comments`),
  addComment: (id, content) => api.post(`/tasks/${id}/comments`, { content }),
  deleteComment: (id) => api.delete(`/comments/${id}`),
  // 任务依赖与验收
  dependencies: (id) => api.get(`/tasks/${id}/dependencies`),
  addDependency: (id, dependsOnId) => api.post(`/tasks/${id}/dependencies`, { dependsOnId }),
  removeDependency: (id, dependencyId) => api.delete(`/tasks/${id}/dependencies/${dependencyId}`),
  submitReview: (id) => api.post(`/tasks/${id}/submit-review`),
  accept: (id, comment) => api.post(`/tasks/${id}/accept`, { comment }),
  reject: (id, comment) => api.post(`/tasks/${id}/reject`, { comment }),
  acceptanceHistory: (id) => api.get(`/tasks/${id}/acceptance-history`),
}

export const notificationApi = {
  list: () => api.get('/notifications'),
  unreadCount: () => api.get('/notifications/unread-count'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  readAll: () => api.put('/notifications/read-all'),
}

export const userApi = {
  search: (q) => api.get('/users/search', { params: { q } }),
}

export const logApi = {
  projectLogs: (projectId) => api.get(`/logs/projects/${projectId}`),
}

export const adminApi = {
  stats: () => api.get('/admin/stats'),
  users: () => api.get('/admin/users'),
  updateUserStatus: (id, status) => api.put(`/admin/users/${id}/status`, { status }),
  teams: () => api.get('/admin/teams'),
  projects: () => api.get('/admin/projects'),
  logs: () => api.get('/admin/logs'),
}

export default api
