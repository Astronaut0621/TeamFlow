<template>
  <div>
    <div class="page-header">
      <h2>我的任务</h2>
    </div>

    <el-table :data="tasks" v-loading="loading" stripe>
      <el-table-column prop="title" label="任务标题">
        <template #default="{ row }">
          <el-button type="primary" link @click="openTask(row)">{{ row.title }}</el-button>
        </template>
      </el-table-column>
      <el-table-column prop="project_name" label="所属项目" width="160" />
      <el-table-column label="优先级" width="90">
        <template #default="{ row }">
          <el-tag :type="priorityType(row.priority)" size="small">{{ priorityLabel(row.priority) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="130">
        <template #default="{ row }">
          <el-select
            :model-value="row.status"
            size="small"
            @change="(v) => updateStatus(row, v)"
          >
            <el-option label="待办" value="TODO" />
            <el-option label="进行中" value="IN_PROGRESS" />
            <el-option label="已完成" value="DONE" />
            <el-option label="已延期" value="OVERDUE" />
            <el-option label="已取消" value="CANCELLED" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="截止时间" width="120">
        <template #default="{ row }">
          <span :class="{ overdue: row.status === 'OVERDUE' }">{{ formatDate(row.due_date) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100">
        <template #default="{ row }">
          <el-button type="primary" link @click="$router.push(`/projects/${row.project_id}`)">查看项目</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-empty v-if="!loading && tasks.length === 0" description="暂无分配给你的任务" />

    <TaskDialog
      v-model="showTaskDialog"
      :task-id="selectedTaskId"
      :is-leader="false"
      @updated="loadTasks"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { taskApi } from '../api'
import TaskDialog from '../components/TaskDialog.vue'

const loading = ref(false)
const tasks = ref([])
const showTaskDialog = ref(false)
const selectedTaskId = ref(null)

const priorityMap = {
  URGENT: { label: '紧急', type: 'danger' },
  HIGH: { label: '高', type: 'warning' },
  MEDIUM: { label: '中', type: '' },
  LOW: { label: '低', type: 'info' },
}

function priorityLabel(p) {
  return priorityMap[p]?.label || p
}

function priorityType(p) {
  return priorityMap[p]?.type || ''
}

function formatDate(d) {
  return d ? d.slice(0, 10) : '-'
}

async function loadTasks() {
  loading.value = true
  try {
    tasks.value = await taskApi.myTasks()
  } finally {
    loading.value = false
  }
}

function openTask(row) {
  selectedTaskId.value = row.id
  showTaskDialog.value = true
}

async function updateStatus(row, status) {
  const old = row.status
  row.status = status
  try {
    await taskApi.updateStatus(row.id, status)
    ElMessage.success('状态已更新')
  } catch {
    row.status = old
  }
}

onMounted(loadTasks)
</script>

<style scoped>
.overdue {
  color: #f56c6c;
}
</style>
