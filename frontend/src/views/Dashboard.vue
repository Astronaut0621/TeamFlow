<template>
  <div v-loading="loading">
    <el-row :gutter="16" style="margin-bottom: 20px">
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="label">我的项目</div>
          <div class="value">{{ data.project_count || 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="label">待办任务</div>
          <div class="value" style="color: #e6a23c">{{ data.my_todo_tasks || 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="label">未读通知</div>
          <div class="value" style="color: #f56c6c">{{ data.unread_notification_count || 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="label">即将截止</div>
          <div class="value" style="color: #67c23a">{{ data.upcoming_tasks?.length || 0 }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16">
      <el-col :span="14">
        <el-card>
          <template #header>
            <span>最近项目</span>
            <el-button type="primary" link @click="$router.push('/projects')">查看全部</el-button>
          </template>
          <el-table :data="data.recent_projects || []" stripe>
            <el-table-column prop="name" label="项目名称" />
            <el-table-column prop="owner_name" label="负责人" width="100" />
            <el-table-column label="完成率" width="140">
              <template #default="{ row }">
                <el-progress :percentage="row.completion_rate" :stroke-width="8" />
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }">
                <el-tag :type="statusType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="80">
              <template #default="{ row }">
                <el-button type="primary" link @click="$router.push(`/projects/${row.id}`)">进入</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>

      <el-col :span="10">
        <el-card style="margin-bottom: 16px">
          <template #header>即将截止任务</template>
          <div v-if="!data.upcoming_tasks?.length" class="empty">暂无即将截止的任务</div>
          <div v-for="task in data.upcoming_tasks" :key="task.id" class="task-item">
            <div class="task-title">{{ task.title }}</div>
            <div class="task-meta">{{ task.project_name }} · {{ formatDate(task.due_date) }}</div>
          </div>
        </el-card>

        <el-card>
          <template #header>最近通知</template>
          <div v-if="!data.recent_notifications?.length" class="empty">暂无通知</div>
          <div v-for="n in data.recent_notifications" :key="n.id" class="notify-item">
            <div class="notify-title">{{ n.title }}</div>
            <div class="notify-content">{{ n.content }}</div>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { dashboardApi } from '../api'

const loading = ref(false)
const data = ref({})

const statusMap = {
  ACTIVE: { label: '进行中', type: 'primary' },
  COMPLETED: { label: '已完成', type: 'success' },
  ARCHIVED: { label: '已归档', type: 'info' },
}

function statusLabel(s) {
  return statusMap[s]?.label || s
}

function statusType(s) {
  return statusMap[s]?.type || ''
}

function formatDate(d) {
  if (!d) return '-'
  return d.slice(0, 10)
}

onMounted(async () => {
  loading.value = true
  try {
    data.value = await dashboardApi.get()
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.empty {
  color: #909399;
  text-align: center;
  padding: 20px 0;
}

.task-item {
  padding: 10px 0;
  border-bottom: 1px solid #ebeef5;
}

.task-title {
  font-weight: 500;
}

.task-meta {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.notify-item {
  padding: 8px 0;
  border-bottom: 1px solid #ebeef5;
}

.notify-title {
  font-size: 14px;
  font-weight: 500;
}

.notify-content {
  font-size: 12px;
  color: #909399;
}
</style>
