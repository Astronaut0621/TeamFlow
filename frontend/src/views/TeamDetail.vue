<template>
  <div v-loading="loading">
    <el-page-header @back="$router.push('/teams')">
      <template #content>
        <span style="font-weight: 600">{{ team.name }}</span>
      </template>
      <template #extra>
        <template v-if="isOwner">
          <el-button @click="showEdit = true">编辑团队</el-button>
          <el-button type="danger" @click="deleteTeam">删除团队</el-button>
        </template>
      </template>
    </el-page-header>

    <el-card style="margin-top: 20px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>团队成员 ({{ team.members?.length || 0 }})</span>
          <el-button v-if="isOwner" type="primary" size="small" @click="showAddMember = true">添加成员</el-button>
        </div>
      </template>
      <p style="color: #606266; margin-bottom: 16px">{{ team.description || '暂无描述' }}</p>
      <el-table :data="team.members || []" stripe>
        <el-table-column prop="username" label="用户名" />
        <el-table-column prop="email" label="邮箱" />
        <el-table-column label="角色" width="140">
          <template #default="{ row }">
            <el-select
              v-if="isOwner && row.role !== 'owner'"
              :model-value="row.role"
              size="small"
              @change="(v) => updateRole(row.user_id, v)"
            >
              <el-option label="管理员" value="admin" />
              <el-option label="成员" value="member" />
            </el-select>
            <el-tag v-else size="small">{{ roleLabel(row.role) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="joined_at" label="加入时间" width="180" />
        <el-table-column v-if="isOwner" label="操作" width="100">
          <template #default="{ row }">
            <el-button
              v-if="row.role !== 'owner'"
              type="danger"
              link
              @click="removeMember(row.user_id)"
            >移除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="showEdit" title="编辑团队" width="480px">
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="团队名称">
          <el-input v-model="editForm.name" />
        </el-form-item>
        <el-form-item label="团队描述">
          <el-input v-model="editForm.description" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showEdit = false">取消</el-button>
        <el-button type="primary" @click="saveTeam">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showAddMember" title="添加成员" width="480px">
      <el-form label-width="80px">
        <el-form-item label="搜索用户">
          <el-select
            v-model="selectedUserId"
            filterable
            remote
            :remote-method="searchUsers"
            placeholder="输入用户名搜索"
            style="width: 100%"
          >
            <el-option
              v-for="u in searchResults"
              :key="u.id"
              :label="`${u.username} (${u.email})`"
              :value="u.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showAddMember = false">取消</el-button>
        <el-button type="primary" @click="addMember">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { teamApi, userApi } from '../api'
import { useUserStore } from '../stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const loading = ref(false)
const team = ref({})
const showAddMember = ref(false)
const showEdit = ref(false)
const selectedUserId = ref(null)
const searchResults = ref([])
const editForm = reactive({ name: '', description: '' })

const isOwner = computed(() => team.value.owner_id === userStore.userInfo?.id)

function roleLabel(role) {
  return { owner: '创建者', admin: '管理员', member: '成员' }[role] || role
}

async function loadTeam() {
  loading.value = true
  try {
    team.value = await teamApi.get(route.params.id)
  } finally {
    loading.value = false
  }
}

async function searchUsers(q) {
  if (!q) return
  searchResults.value = await userApi.search(q)
}

async function addMember() {
  if (!selectedUserId.value) {
    ElMessage.warning('请选择用户')
    return
  }
  await teamApi.addMember(route.params.id, { userId: selectedUserId.value })
  ElMessage.success('添加成功')
  showAddMember.value = false
  selectedUserId.value = null
  await loadTeam()
}

async function removeMember(userId) {
  await ElMessageBox.confirm('确定移除该成员？', '提示')
  await teamApi.removeMember(route.params.id, userId)
  ElMessage.success('已移除')
  await loadTeam()
}

async function updateRole(userId, role) {
  await teamApi.updateMemberRole(route.params.id, userId, role)
  ElMessage.success('角色已更新')
  await loadTeam()
}

async function saveTeam() {
  await teamApi.update(route.params.id, editForm)
  ElMessage.success('保存成功')
  showEdit.value = false
  await loadTeam()
}

async function deleteTeam() {
  await ElMessageBox.confirm('删除团队后不可恢复，确定删除？', '警告', { type: 'warning' })
  await teamApi.delete(route.params.id)
  ElMessage.success('已删除')
  router.push('/teams')
}

watch(showEdit, (v) => {
  if (v) {
    editForm.name = team.value.name
    editForm.description = team.value.description || ''
  }
})

onMounted(loadTeam)
</script>
