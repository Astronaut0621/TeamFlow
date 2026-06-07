<template>
  <div v-loading="loading">
    <div class="page-header">
      <h2>系统管理</h2>
    </div>

    <el-row :gutter="16" style="margin-bottom: 20px">
      <el-col :span="4" v-for="item in statItems" :key="item.key">
        <el-card class="stat-card">
          <div class="label">{{ item.label }}</div>
          <div class="value">{{ stats[item.key] || 0 }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-tabs v-model="tab">
      <el-tab-pane label="用户管理" name="users">
        <el-table :data="users" stripe>
          <el-table-column prop="username" label="用户名" />
          <el-table-column prop="email" label="邮箱" />
          <el-table-column label="角色" width="100">
            <template #default="{ row }">
              <el-tag :type="row.role === 'admin' ? 'danger' : ''" size="small">
                {{ row.role === 'admin' ? '管理员' : '用户' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">
                {{ row.status === 1 ? '正常' : '禁用' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="created_at" label="注册时间" width="180" />
          <el-table-column label="操作" width="120">
            <template #default="{ row }">
              <el-button
                v-if="row.role !== 'admin'"
                :type="row.status === 1 ? 'danger' : 'success'"
                link
                @click="toggleUser(row)"
              >{{ row.status === 1 ? '禁用' : '启用' }}</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="团队总览" name="teams">
        <el-table :data="teams" stripe>
          <el-table-column prop="name" label="团队名称" />
          <el-table-column prop="owner_name" label="创建者" width="120" />
          <el-table-column prop="member_count" label="成员数" width="80" />
          <el-table-column prop="project_count" label="项目数" width="80" />
          <el-table-column prop="created_at" label="创建时间" width="180" />
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="项目总览" name="projects">
        <el-table :data="projects" stripe>
          <el-table-column prop="name" label="项目名称" />
          <el-table-column prop="team_name" label="团队" width="140" />
          <el-table-column prop="owner_name" label="负责人" width="120" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag size="small">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="created_at" label="创建时间" width="180" />
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="操作日志" name="logs">
        <el-table :data="logs" stripe>
          <el-table-column prop="username" label="操作人" width="100" />
          <el-table-column prop="action" label="操作" width="160" />
          <el-table-column prop="target_type" label="对象类型" width="90" />
          <el-table-column prop="target_id" label="对象ID" width="80" />
          <el-table-column prop="detail" label="详情" />
          <el-table-column prop="created_at" label="时间" width="180" />
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { adminApi } from '../api'

const loading = ref(false)
const tab = ref('users')
const stats = ref({})
const users = ref([])
const teams = ref([])
const projects = ref([])
const logs = ref([])

const statItems = [
  { key: 'users', label: '用户数' },
  { key: 'teams', label: '团队数' },
  { key: 'projects', label: '项目数' },
  { key: 'tasks', label: '任务数' },
  { key: 'active_projects', label: '进行中项目' },
]

const statusMap = { ACTIVE: '进行中', COMPLETED: '已完成', ARCHIVED: '已归档' }
function statusLabel(s) {
  return statusMap[s] || s
}

async function load() {
  loading.value = true
  try {
    const [s, u, t, p, l] = await Promise.all([
      adminApi.stats(),
      adminApi.users(),
      adminApi.teams(),
      adminApi.projects(),
      adminApi.logs(),
    ])
    stats.value = s
    users.value = u
    teams.value = t
    projects.value = p
    logs.value = l
  } finally {
    loading.value = false
  }
}

async function toggleUser(row) {
  const newStatus = row.status === 1 ? 0 : 1
  const action = newStatus === 0 ? '禁用' : '启用'
  await ElMessageBox.confirm(`确定${action}用户 ${row.username}？`, '提示')
  await adminApi.updateUserStatus(row.id, newStatus)
  ElMessage.success(`已${action}`)
  row.status = newStatus
}

onMounted(load)
</script>
