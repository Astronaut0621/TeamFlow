<template>
  <div>
    <div class="page-header">
      <h2>项目管理</h2>
      <el-button type="primary" :icon="Plus" @click="openCreate">创建项目</el-button>
    </div>

    <el-tabs v-model="statusFilter" @tab-change="loadProjects">
      <el-tab-pane label="全部" name="" />
      <el-tab-pane label="进行中" name="ACTIVE" />
      <el-tab-pane label="已完成" name="COMPLETED" />
      <el-tab-pane label="已归档" name="ARCHIVED" />
    </el-tabs>

    <el-row :gutter="16" v-loading="loading">
      <el-col :span="8" v-for="p in projects" :key="p.id">
        <el-card shadow="hover" class="project-card">
          <div class="project-header">
            <span class="project-name">{{ p.name }}</span>
            <el-tag :type="statusType(p.status)" size="small">{{ statusLabel(p.status) }}</el-tag>
          </div>
          <p class="project-desc">{{ p.description || '暂无描述' }}</p>
          <div class="project-meta">
            <span>{{ p.team_name }}</span>
            <span>负责人：{{ p.owner_name }}</span>
          </div>
          <div v-if="p.end_date" class="project-deadline">截止：{{ p.end_date }}</div>
          <el-progress :percentage="p.task_stats?.completion_rate || 0" :stroke-width="8" style="margin: 12px 0" />
          <div class="project-footer">
            <span class="task-count">{{ p.task_stats?.done || 0 }}/{{ p.task_stats?.total || 0 }} 任务完成</span>
            <el-button type="primary" link @click="$router.push(`/projects/${p.id}`)">进入项目</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-empty v-if="!loading && projects.length === 0" description="暂无项目" />

    <el-dialog v-model="showCreate" title="创建项目" width="520px">
      <el-form :model="form" label-width="90px">
        <el-form-item label="所属团队" required>
          <el-select v-model="form.teamId" placeholder="选择团队" style="width: 100%">
            <el-option v-for="t in teams" :key="t.id" :label="t.name" :value="t.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="项目名称" required>
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="项目描述">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="开始日期">
          <el-date-picker v-model="form.startDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="截止日期">
          <el-date-picker v-model="form.endDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreate = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="handleCreate">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { projectApi, teamApi } from '../api'

const loading = ref(false)
const creating = ref(false)
const projects = ref([])
const teams = ref([])
const statusFilter = ref('')
const showCreate = ref(false)
const form = reactive({
  teamId: null,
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

function statusLabel(s) {
  return statusMap[s]?.label || s
}

function statusType(s) {
  return statusMap[s]?.type || ''
}

async function loadProjects() {
  loading.value = true
  try {
    const params = statusFilter.value ? { status: statusFilter.value } : {}
    projects.value = await projectApi.list(params)
  } finally {
    loading.value = false
  }
}

async function openCreate() {
  teams.value = await teamApi.list()
  if (teams.value.length === 0) {
    ElMessage.warning('请先创建团队')
    return
  }
  showCreate.value = true
}

async function handleCreate() {
  if (!form.teamId || !form.name.trim()) {
    ElMessage.warning('请填写必填项')
    return
  }
  creating.value = true
  try {
    await projectApi.create(form)
    ElMessage.success('创建成功')
    showCreate.value = false
    await loadProjects()
  } finally {
    creating.value = false
  }
}

onMounted(loadProjects)
</script>

<style scoped>
.project-card {
  margin-bottom: 16px;
}

.project-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.project-name {
  font-size: 16px;
  font-weight: 600;
}

.project-desc {
  color: #606266;
  font-size: 14px;
  min-height: 40px;
  margin-bottom: 8px;
}

.project-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #909399;
}

.project-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.task-count {
  font-size: 12px;
  color: #909399;
}

.project-deadline {
  font-size: 12px;
  color: #e6a23c;
  margin-bottom: 4px;
}
</style>
