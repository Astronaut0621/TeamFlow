<template>
  <div>
    <div class="page-header">
      <h2>我的团队</h2>
      <el-button type="primary" :icon="Plus" @click="showCreate = true">创建团队</el-button>
    </div>

    <el-row :gutter="16" v-loading="loading">
      <el-col :span="8" v-for="team in teams" :key="team.id">
        <el-card shadow="hover" class="team-card" @click="$router.push(`/teams/${team.id}`)">
          <div class="team-name">{{ team.name }}</div>
          <div class="team-desc">{{ team.description || '暂无描述' }}</div>
          <div class="team-meta">
            <span>负责人：{{ team.owner_name }}</span>
            <span>{{ team.member_count }} 名成员</span>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-empty v-if="!loading && teams.length === 0" description="暂无团队，创建一个吧" />

    <el-dialog v-model="showCreate" title="创建团队" width="480px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="团队名称" required>
          <el-input v-model="form.name" placeholder="请输入团队名称" />
        </el-form-item>
        <el-form-item label="团队描述">
          <el-input v-model="form.description" type="textarea" :rows="3" placeholder="团队简介" />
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
import { teamApi } from '../api'

const loading = ref(false)
const creating = ref(false)
const teams = ref([])
const showCreate = ref(false)
const form = reactive({ name: '', description: '' })

async function loadTeams() {
  loading.value = true
  try {
    teams.value = await teamApi.list()
  } finally {
    loading.value = false
  }
}

async function handleCreate() {
  if (!form.name.trim()) {
    ElMessage.warning('请输入团队名称')
    return
  }
  creating.value = true
  try {
    await teamApi.create(form)
    ElMessage.success('创建成功')
    showCreate.value = false
    form.name = ''
    form.description = ''
    await loadTeams()
  } finally {
    creating.value = false
  }
}

onMounted(loadTeams)
</script>

<style scoped>
.team-card {
  margin-bottom: 16px;
  cursor: pointer;
}

.team-name {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 8px;
}

.team-desc {
  color: #606266;
  font-size: 14px;
  margin-bottom: 12px;
  min-height: 40px;
}

.team-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #909399;
}
</style>
