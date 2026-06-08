<template>
  <div>
    <div class="board-toolbar">
      <el-select v-model="filterAssignee" placeholder="筛选负责人" clearable style="width: 140px" @change="loadTasks">
        <el-option v-for="m in members" :key="m.user_id" :label="m.username" :value="m.user_id" />
      </el-select>
      <el-select v-model="filterPriority" placeholder="筛选优先级" clearable style="width: 140px" @change="loadTasks">
        <el-option label="紧急" value="URGENT" />
        <el-option label="高" value="HIGH" />
        <el-option label="中" value="MEDIUM" />
        <el-option label="低" value="LOW" />
      </el-select>
      <el-button
        v-if="canCreate"
        type="primary"
        :icon="Plus"
        @click="$emit('create-task')"
        :disabled="archived"
      >新建任务</el-button>
    </div>

    <div class="kanban-board" v-loading="loading">
      <div v-for="col in columns" :key="col.status" class="kanban-column">
        <div class="kanban-column-header">
          <span :style="{ color: col.color }">{{ col.label }}</span>
          <el-tag size="small" round>{{ getTasks(col.status).length }}</el-tag>
        </div>
        <div v-for="task in getTasks(col.status)" :key="task.id" class="task-card" :class="{ 'critical-task': isCritical(task.id) }">
          <div class="title" @click="$emit('open-task', task)">
            {{ task.title }}
            <el-tag v-if="getClarity(task.id) !== null && getClarity(task.id) < 40" type="warning" size="small" style="margin-left:4px" title="任务清晰度过低">清晰度低</el-tag>
            <el-tag v-if="isCritical(task.id)" type="danger" size="small" style="margin-left:4px" title="关键路径任务">关键</el-tag>
          </div>
          <div class="meta">
            <el-tag :type="priorityType(task.priority)" size="small">{{ priorityLabel(task.priority) }}</el-tag>
            <span v-if="task.assignee_name">{{ task.assignee_name }}</span>
            <span v-if="task.due_date" :class="{ overdue: task.status === 'OVERDUE' }">
              {{ formatDate(task.due_date) }}
            </span>
          </div>
          <div class="card-actions" @click.stop>
            <el-select
              v-if="canChangeStatus(task)"
              :model-value="task.status"
              size="small"
              style="width: 100%"
              @change="(v) => quickUpdateStatus(task, v)"
            >
              <el-option label="待办" value="TODO" />
              <el-option label="进行中" value="IN_PROGRESS" />
              <el-option label="已完成" value="DONE" />
              <el-option label="已延期" value="OVERDUE" />
              <el-option label="已取消" value="CANCELLED" />
            </el-select>
          </div>
        </div>
        <div v-if="getTasks(col.status).length === 0" class="empty-col">暂无任务</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, computed } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { taskApi, projectApi } from '../api'
import { useUserStore } from '../stores/user'

const props = defineProps({
  projectId: { type: [String, Number], required: true },
  members: { type: Array, default: () => [] },
  archived: { type: Boolean, default: false },
  isLeader: { type: Boolean, default: false },
})

defineEmits(['create-task', 'open-task'])

const userStore = useUserStore()
const loading = ref(false)
const tasks = ref([])
const filterAssignee = ref(null)
const filterPriority = ref(null)
const criticalTaskIds = ref(new Set())
const clarityMap = ref({})

const canCreate = computed(() => !props.archived)

const columns = [
  { status: 'TODO', label: '待办', color: '#909399' },
  { status: 'IN_PROGRESS', label: '进行中', color: '#e6a23c' },
  { status: 'DONE', label: '已完成', color: '#67c23a' },
  { status: 'OVERDUE', label: '已延期', color: '#f56c6c' },
]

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
  return d ? d.slice(0, 10) : ''
}

function canChangeStatus(task) {
  return props.isLeader || task.assignee_id === userStore.userInfo?.id
}

function getTasks(status) {
  let list = tasks.value.filter((t) => t.status === status)
  if (filterPriority.value) {
    list = list.filter((t) => t.priority === filterPriority.value)
  }
  return list
}

async function loadTasks() {
  loading.value = true
  try {
    const params = { projectId: props.projectId }
    if (filterAssignee.value) params.assigneeId = filterAssignee.value
    tasks.value = await taskApi.list(params)
  } finally {
    loading.value = false
  }
}

function isCritical(taskId) {
  return criticalTaskIds.value.has(taskId)
}

function getClarity(taskId) {
  return clarityMap.value[taskId] ?? null
}

async function loadCriticalPath() {
  try {
    const result = await projectApi.criticalPath(props.projectId)
    criticalTaskIds.value = new Set((result.critical_tasks || []).map(t => t.id))
  } catch {}
}

async function loadClarity() {
  try {
    const result = await projectApi.taskClarity(props.projectId)
    const map = {}
    for (const t of (result.tasks || [])) { map[t.id] = t.clarity_score }
    clarityMap.value = map
  } catch {}
}

async function quickUpdateStatus(task, status) {
  const oldStatus = task.status
  task.status = status
  try {
    await taskApi.updateStatus(task.id, status)
    ElMessage.success('状态已更新')
    await loadTasks()
  } catch {
    task.status = oldStatus
  }
}

watch(() => props.projectId, () => { loadTasks(); loadCriticalPath(); loadClarity() })
onMounted(() => { loadTasks(); loadCriticalPath(); loadClarity() })

defineExpose({ loadTasks })
</script>

<style scoped>
.board-toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.empty-col {
  text-align: center;
  color: #c0c4cc;
  font-size: 13px;
  padding: 20px 0;
}

.card-actions {
  margin-top: 8px;
}

.overdue {
  color: #f56c6c;
}

.critical-task {
  border-left: 3px solid #f56c6c !important;
}
</style>
