<template>
  <div v-loading="loading">
    <el-page-header @back="$router.push('/projects')">
      <template #content>
        <span style="font-weight: 600">{{ project.name }}</span>
        <el-tag :type="statusType(project.status)" size="small" style="margin-left: 8px">
          {{ statusLabel(project.status) }}
        </el-tag>
      </template>
      <template #extra>
        <el-button type="primary" @click="$router.push(`/projects/${route.params.id}/cockpit`)">驾驶舱</el-button>
        <template v-if="isLeader">
          <el-button v-if="project.status === 'ACTIVE'" @click="completeProject">标记完成</el-button>
          <el-button v-if="project.status !== 'ARCHIVED'" @click="showEditProject = true">编辑项目</el-button>
          <el-button v-if="project.status !== 'ARCHIVED'" @click="archiveProject">归档</el-button>
          <el-button type="danger" @click="deleteProject">删除项目</el-button>
        </template>
      </template>
    </el-page-header>

    <el-tabs v-model="activeTab" style="margin-top: 20px">
      <el-tab-pane label="项目概览" name="overview">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="项目名称">{{ project.name }}</el-descriptions-item>
          <el-descriptions-item label="所属团队">{{ project.team_name }}</el-descriptions-item>
          <el-descriptions-item label="项目负责人">{{ project.owner_name }}</el-descriptions-item>
          <el-descriptions-item label="项目状态">
            <el-tag :type="statusType(project.status)" size="small">{{ statusLabel(project.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="开始日期">{{ project.start_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="截止日期">{{ project.end_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="完成率" :span="2">
            <el-progress
              :percentage="project.task_stats?.completion_rate || 0"
              :stroke-width="12"
              style="max-width: 400px"
            />
          </el-descriptions-item>
          <el-descriptions-item label="项目描述" :span="2">{{ project.description || '暂无描述' }}</el-descriptions-item>
        </el-descriptions>
      </el-tab-pane>

      <el-tab-pane label="任务看板" name="board">
        <TaskBoard
          ref="boardRef"
          :project-id="route.params.id"
          :members="project.members || []"
          :archived="project.status === 'ARCHIVED'"
          :is-leader="isLeader"
          @create-task="showCreateTask = true"
          @open-task="openTask"
        />
      </el-tab-pane>

      <el-tab-pane label="成员管理" name="members">
        <div v-if="isLeader" style="margin-bottom: 16px">
          <el-button type="primary" size="small" @click="showAddMember = true">添加成员</el-button>
        </div>
        <el-table :data="project.members || []" stripe>
          <el-table-column prop="username" label="用户名" />
          <el-table-column prop="email" label="邮箱" />
          <el-table-column label="角色" width="140">
            <template #default="{ row }">
              <el-select
                v-if="isLeader && row.user_id !== project.owner_id"
                :model-value="row.role"
                size="small"
                @change="(v) => updateMemberRole(row.user_id, v)"
              >
                <el-option label="负责人" value="leader" />
                <el-option label="成员" value="member" />
              </el-select>
              <el-tag v-else size="small">{{ row.role === 'leader' ? '负责人' : '成员' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column v-if="isLeader" label="操作" width="100">
            <template #default="{ row }">
              <el-button
                v-if="row.user_id !== userStore.userInfo?.id"
                type="danger"
                link
                @click="removeMember(row.user_id)"
              >移除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="操作日志" name="logs">
        <el-table :data="projectLogs" stripe v-loading="logsLoading">
          <el-table-column prop="username" label="操作人" width="100" />
          <el-table-column prop="action" label="操作" width="160" />
          <el-table-column prop="target_type" label="对象" width="80" />
          <el-table-column prop="detail" label="详情" />
          <el-table-column prop="created_at" label="时间" width="180" />
        </el-table>
        <el-empty v-if="!logsLoading && projectLogs.length === 0" description="暂无操作记录" />
      </el-tab-pane>

      <el-tab-pane label="统计分析" name="stats">
        <div v-loading="statsLoading">
          <el-row :gutter="16" style="margin-bottom: 20px">
            <el-col :xs="12" :sm="8" :md="4" v-for="item in statCards" :key="item.key">
              <el-card class="stat-card">
                <div class="label">{{ item.label }}</div>
                <div class="value" :style="{ color: item.color }">{{ stats[item.key] || 0 }}</div>
              </el-card>
            </el-col>
            <el-col :xs="12" :sm="8" :md="4">
              <el-card class="stat-card">
                <div class="label">完成率</div>
                <div class="value" style="color: #67c23a">{{ stats.completion_rate || 0 }}%</div>
              </el-card>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-card>
                <template #header>任务状态分布</template>
                <div ref="pieChartRef" style="height: 300px" />
              </el-card>
            </el-col>
            <el-col :span="12">
              <el-card>
                <template #header>成员任务完成</template>
                <div ref="barChartRef" style="height: 300px" />
              </el-card>
            </el-col>
          </el-row>

          <el-card v-if="stats.overdue_tasks?.length" style="margin-top: 16px">
            <template #header>延期任务列表</template>
            <el-table :data="stats.overdue_tasks" stripe>
              <el-table-column prop="title" label="任务" />
              <el-table-column prop="assignee_name" label="负责人" width="120" />
              <el-table-column label="截止时间" width="160">
                <template #default="{ row }">{{ formatDate(row.due_date) }}</template>
              </el-table-column>
              <el-table-column label="操作" width="80">
                <template #default="{ row }">
                  <el-button type="primary" link @click="openTask(row)">查看</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-card>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="showCreateTask" title="新建任务" width="520px">
      <el-form :model="taskForm" label-width="80px">
        <el-form-item label="任务标题" required>
          <el-input v-model="taskForm.title" />
        </el-form-item>
        <el-form-item label="任务描述">
          <el-input v-model="taskForm.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item v-if="isLeader" label="负责人">
          <el-select v-model="taskForm.assigneeId" placeholder="选择负责人" clearable style="width: 100%">
            <el-option v-for="m in project.members" :key="m.user_id" :label="m.username" :value="m.user_id" />
          </el-select>
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="taskForm.priority" style="width: 100%">
            <el-option label="紧急" value="URGENT" />
            <el-option label="高" value="HIGH" />
            <el-option label="中" value="MEDIUM" />
            <el-option label="低" value="LOW" />
          </el-select>
        </el-form-item>
        <el-form-item label="截止时间">
          <el-date-picker
            v-model="taskForm.dueDate"
            type="datetime"
            value-format="YYYY-MM-DDTHH:mm:ss"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <div v-if="taskClarityHints.length > 0" style="padding: 0 20px 8px">
        <el-alert type="warning" :closable="false" show-icon>
          <template #title>任务清晰度提示</template>
          <span>缺少以下信息：{{ taskClarityHints.join('、') }}，建议补全以提高任务质量</span>
        </el-alert>
      </div>
      <template #footer>
        <el-button @click="showCreateTask = false">取消</el-button>
        <el-button type="primary" @click="createTask">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showEditProject" title="编辑项目" width="520px">
      <el-form :model="projectForm" label-width="90px">
        <el-form-item label="项目名称">
          <el-input v-model="projectForm.name" />
        </el-form-item>
        <el-form-item label="项目描述">
          <el-input v-model="projectForm.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="开始日期">
          <el-date-picker v-model="projectForm.startDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="截止日期">
          <el-date-picker v-model="projectForm.endDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showEditProject = false">取消</el-button>
        <el-button type="primary" @click="saveProject">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showAddMember" title="添加项目成员" width="480px">
      <el-select
        v-model="selectedMemberId"
        filterable
        placeholder="从团队成员中选择"
        style="width: 100%"
      >
        <el-option
          v-for="u in availableMembers"
          :key="u.user_id"
          :label="`${u.username} (${u.email})`"
          :value="u.user_id"
        />
      </el-select>
      <template #footer>
        <el-button @click="showAddMember = false">取消</el-button>
        <el-button type="primary" @click="addMember">添加</el-button>
      </template>
    </el-dialog>

    <TaskDialog
      v-model="showTaskDialog"
      :task-id="selectedTaskId"
      :is-leader="isLeader"
      :members="project.members || []"
      @updated="onTaskUpdated"
      @deleted="onTaskDeleted"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as echarts from 'echarts'
import { projectApi, taskApi, teamApi, logApi } from '../api'
import { useUserStore } from '../stores/user'
import TaskBoard from '../components/TaskBoard.vue'
import TaskDialog from '../components/TaskDialog.vue'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const loading = ref(false)
const statsLoading = ref(false)
const project = ref({})
const stats = ref({})
const projectLogs = ref([])
const logsLoading = ref(false)
const activeTab = ref('overview')
const showCreateTask = ref(false)
const showEditProject = ref(false)
const showAddMember = ref(false)
const showTaskDialog = ref(false)
const selectedTaskId = ref(null)
const selectedMemberId = ref(null)
const teamMembers = ref([])
const boardRef = ref(null)
const pieChartRef = ref(null)
const barChartRef = ref(null)
let pieChart = null
let barChart = null

const taskForm = reactive({
  title: '',
  description: '',
  assigneeId: null,
  priority: 'MEDIUM',
  dueDate: '',
})

const taskClarityHints = computed(() => {
  const hints = []
  if (!taskForm.description?.trim()) hints.push('任务描述')
  if (!taskForm.assigneeId && !isLeader.value) hints.push('负责人')
  if (!taskForm.dueDate) hints.push('截止时间')
  if (taskForm.priority === 'MEDIUM') hints.push('明确优先级')
  if (taskForm.title?.trim().length < 4) hints.push('更明确的标题')
  return hints
})

const projectForm = reactive({
  name: '',
  description: '',
  startDate: '',
  endDate: '',
})

const statusMap = {
  ACTIVE: { label: '进行中', type: 'primary' },
  COMPLETED: { label: '已完成', type: 'success' },
  ARCHIVED: { label: '已归档', type: 'info' },
}

const statCards = [
  { key: 'total', label: '总任务', color: '#409eff' },
  { key: 'todo', label: '待办', color: '#909399' },
  { key: 'in_progress', label: '进行中', color: '#e6a23c' },
  { key: 'done', label: '已完成', color: '#67c23a' },
  { key: 'overdue', label: '已延期', color: '#f56c6c' },
]

const isLeader = computed(() => {
  const members = project.value.members || []
  const me = members.find((m) => m.user_id === userStore.userInfo?.id)
  return me?.role === 'leader' || project.value.owner_id === userStore.userInfo?.id
})

const availableMembers = computed(() => {
  const existing = new Set((project.value.members || []).map((m) => m.user_id))
  return teamMembers.value.filter((m) => !existing.has(m.user_id))
})

function statusLabel(s) {
  return statusMap[s]?.label || s
}

function statusType(s) {
  return statusMap[s]?.type || ''
}

function formatDate(d) {
  return d ? d.slice(0, 16).replace('T', ' ') : '-'
}

async function loadProject() {
  loading.value = true
  try {
    project.value = await projectApi.get(route.params.id)
    if (project.value.team_id) {
      const team = await teamApi.get(project.value.team_id)
      teamMembers.value = team.members || []
    }
  } finally {
    loading.value = false
  }
}

async function loadStats() {
  statsLoading.value = true
  try {
    stats.value = await projectApi.statistics(route.params.id)
    await nextTick()
    renderCharts()
  } finally {
    statsLoading.value = false
  }
}

function renderCharts() {
  if (pieChart) {
    pieChart.dispose()
    pieChart = null
  }
  if (barChart) {
    barChart.dispose()
    barChart = null
  }

  if (pieChartRef.value) {
    pieChart = echarts.init(pieChartRef.value)
    pieChart.setOption({
      tooltip: { trigger: 'item' },
      series: [{
        type: 'pie',
        radius: '65%',
        data: [
          { name: '待办', value: stats.value.todo || 0 },
          { name: '进行中', value: stats.value.in_progress || 0 },
          { name: '已完成', value: stats.value.done || 0 },
          { name: '已延期', value: stats.value.overdue || 0 },
        ],
      }],
    })
  }

  if (barChartRef.value) {
    const members = stats.value.member_stats || []
    barChart = echarts.init(barChartRef.value)
    barChart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { data: ['已分配', '已完成'] },
      xAxis: { type: 'category', data: members.map((m) => m.username) },
      yAxis: { type: 'value' },
      series: [
        { name: '已分配', type: 'bar', data: members.map((m) => m.assigned) },
        { name: '已完成', type: 'bar', data: members.map((m) => m.completed) },
      ],
    })
  }
}

async function createTask() {
  if (!taskForm.title.trim()) {
    ElMessage.warning('请输入任务标题')
    return
  }
  await taskApi.create({
    projectId: Number(route.params.id),
    ...taskForm,
    assigneeId: isLeader.value ? taskForm.assigneeId : userStore.userInfo?.id,
  })
  ElMessage.success('任务创建成功')
  showCreateTask.value = false
  Object.assign(taskForm, { title: '', description: '', assigneeId: null, priority: 'MEDIUM', dueDate: '' })
  refreshBoard()
  await loadProject()
}

function openTask(task) {
  selectedTaskId.value = task.id
  showTaskDialog.value = true
}

function refreshBoard() {
  boardRef.value?.loadTasks()
}

function onTaskUpdated() {
  refreshBoard()
  loadProject()
  if (activeTab.value === 'stats') loadStats()
}

function onTaskDeleted() {
  refreshBoard()
  loadProject()
  if (activeTab.value === 'stats') loadStats()
}

async function archiveProject() {
  await ElMessageBox.confirm('归档后不能再新增任务，确定归档？', '提示')
  await projectApi.archive(route.params.id)
  ElMessage.success('项目已归档')
  await loadProject()
}

async function completeProject() {
  await ElMessageBox.confirm('确定将项目标记为已完成？', '提示')
  await projectApi.update(route.params.id, { status: 'COMPLETED' })
  ElMessage.success('项目已标记完成')
  await loadProject()
}

async function saveProject() {
  await projectApi.update(route.params.id, projectForm)
  ElMessage.success('保存成功')
  showEditProject.value = false
  await loadProject()
}

async function addMember() {
  if (!selectedMemberId.value) {
    ElMessage.warning('请选择成员')
    return
  }
  await projectApi.addMember(route.params.id, { userId: selectedMemberId.value })
  ElMessage.success('添加成功')
  showAddMember.value = false
  selectedMemberId.value = null
  await loadProject()
}

async function removeMember(userId) {
  await ElMessageBox.confirm('确定移除该成员？', '提示')
  await projectApi.removeMember(route.params.id, userId)
  ElMessage.success('已移除')
  await loadProject()
}

async function updateMemberRole(userId, role) {
  await projectApi.updateMemberRole(route.params.id, userId, role)
  ElMessage.success('角色已更新')
  await loadProject()
}

async function loadProjectLogs() {
  logsLoading.value = true
  try {
    projectLogs.value = await logApi.projectLogs(route.params.id)
  } finally {
    logsLoading.value = false
  }
}

async function deleteProject() {
  await ElMessageBox.confirm('删除项目将清除所有任务和数据，确定删除？', '警告', { type: 'warning' })
  await projectApi.delete(route.params.id)
  ElMessage.success('项目已删除')
  router.push('/projects')
}

watch(showEditProject, (v) => {
  if (v) {
    Object.assign(projectForm, {
      name: project.value.name,
      description: project.value.description || '',
      startDate: project.value.start_date || '',
      endDate: project.value.end_date || '',
    })
  }
})

watch(activeTab, (tab) => {
  if (tab === 'stats') loadStats()
  if (tab === 'logs') loadProjectLogs()
})

watch(
  () => route.query.task,
  (taskId) => {
    if (taskId) {
      activeTab.value = 'board'
      selectedTaskId.value = Number(taskId)
      showTaskDialog.value = true
    }
  },
  { immediate: true }
)

onMounted(loadProject)

onBeforeUnmount(() => {
  pieChart?.dispose()
  barChart?.dispose()
})
</script>
