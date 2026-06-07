<template>
  <el-dialog v-model="visible" :title="editing ? '编辑任务' : task?.title" width="680px" @close="handleClose">
    <div v-if="task" v-loading="loading">
      <template v-if="editing && isLeader">
        <el-form :model="editForm" label-width="80px">
          <el-form-item label="标题" required>
            <el-input v-model="editForm.title" />
          </el-form-item>
          <el-form-item label="描述">
            <el-input v-model="editForm.description" type="textarea" :rows="3" />
          </el-form-item>
          <el-form-item label="负责人">
            <el-select v-model="editForm.assigneeId" clearable placeholder="选择负责人" style="width: 100%">
              <el-option v-for="m in members" :key="m.user_id" :label="m.username" :value="m.user_id" />
            </el-select>
          </el-form-item>
          <el-form-item label="优先级">
            <el-select v-model="editForm.priority" style="width: 100%">
              <el-option label="紧急" value="URGENT" />
              <el-option label="高" value="HIGH" />
              <el-option label="中" value="MEDIUM" />
              <el-option label="低" value="LOW" />
            </el-select>
          </el-form-item>
          <el-form-item label="截止时间">
            <el-date-picker
              v-model="editForm.dueDate"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm:ss"
              style="width: 100%"
            />
          </el-form-item>
        </el-form>
      </template>

      <template v-else>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="负责人">{{ task.assignee_name || '未分配' }}</el-descriptions-item>
          <el-descriptions-item label="优先级">
            <el-tag :type="priorityType(task.priority)" size="small">{{ priorityLabel(task.priority) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-select v-model="taskStatus" size="small" @change="updateStatus" :disabled="!canEditStatus">
              <el-option label="待办" value="TODO" />
              <el-option label="进行中" value="IN_PROGRESS" />
              <el-option label="已完成" value="DONE" />
              <el-option label="已延期" value="OVERDUE" />
              <el-option label="已取消" value="CANCELLED" />
            </el-select>
          </el-descriptions-item>
          <el-descriptions-item label="截止时间">{{ formatDate(task.due_date) }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ task.creator_name }}</el-descriptions-item>
          <el-descriptions-item label="所属项目">{{ task.project_name }}</el-descriptions-item>
          <el-descriptions-item label="描述" :span="2">{{ task.description || '暂无描述' }}</el-descriptions-item>
        </el-descriptions>
      </template>

      <div class="comments-section">
        <h4>评论 ({{ comments.length }})</h4>
        <div v-for="c in comments" :key="c.id" class="comment-item">
          <div class="comment-header">
            <strong>{{ c.username }}</strong>
            <span class="comment-time">{{ c.created_at }}</span>
            <el-button
              v-if="c.user_id === userStore.userInfo?.id || isLeader"
              type="danger"
              link
              size="small"
              @click="deleteComment(c.id)"
            >删除</el-button>
          </div>
          <p>{{ c.content }}</p>
        </div>
        <el-input v-model="newComment" type="textarea" :rows="2" placeholder="添加评论..." style="margin-top: 12px" />
        <el-button type="primary" size="small" style="margin-top: 8px" @click="submitComment">发表评论</el-button>
      </div>
    </div>

    <template #footer>
      <el-button v-if="isLeader && !editing" @click="editing = true">编辑</el-button>
      <el-button v-if="isLeader && editing" @click="editing = false">取消编辑</el-button>
      <el-button v-if="isLeader && editing" type="primary" :loading="saving" @click="saveEdit">保存</el-button>
      <el-button v-if="isLeader" type="danger" @click="deleteTask">删除任务</el-button>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, watch, computed, reactive } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { taskApi } from '../api'
import { useUserStore } from '../stores/user'

const props = defineProps({
  modelValue: Boolean,
  taskId: Number,
  isLeader: Boolean,
  members: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:modelValue', 'updated', 'deleted'])

const userStore = useUserStore()
const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const editing = ref(false)
const task = ref(null)
const taskStatus = ref('')
const comments = ref([])
const newComment = ref('')

const editForm = reactive({
  title: '',
  description: '',
  assigneeId: null,
  priority: 'MEDIUM',
  dueDate: '',
})

const canEditStatus = computed(() => {
  if (!task.value) return false
  return props.isLeader || task.value.assignee_id === userStore.userInfo?.id
})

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
  return d ? d.slice(0, 16).replace('T', ' ') : '-'
}

async function loadTask() {
  if (!props.taskId) return
  loading.value = true
  editing.value = false
  try {
    task.value = await taskApi.get(props.taskId)
    taskStatus.value = task.value.status
    comments.value = await taskApi.comments(props.taskId)
    Object.assign(editForm, {
      title: task.value.title,
      description: task.value.description || '',
      assigneeId: task.value.assignee_id,
      priority: task.value.priority,
      dueDate: task.value.due_date || '',
    })
  } finally {
    loading.value = false
  }
}

async function updateStatus(status) {
  await taskApi.updateStatus(props.taskId, status)
  ElMessage.success('状态已更新')
  emit('updated')
}

async function saveEdit() {
  if (!editForm.title.trim()) {
    ElMessage.warning('标题不能为空')
    return
  }
  saving.value = true
  try {
    await taskApi.update(props.taskId, { ...editForm })
    ElMessage.success('保存成功')
    editing.value = false
    await loadTask()
    emit('updated')
  } finally {
    saving.value = false
  }
}

async function deleteTask() {
  await ElMessageBox.confirm('确定删除该任务？', '提示', { type: 'warning' })
  await taskApi.delete(props.taskId)
  ElMessage.success('已删除')
  visible.value = false
  emit('deleted')
}

async function submitComment() {
  if (!newComment.value.trim()) return
  await taskApi.addComment(props.taskId, newComment.value)
  newComment.value = ''
  comments.value = await taskApi.comments(props.taskId)
  ElMessage.success('评论成功')
}

async function deleteComment(id) {
  await ElMessageBox.confirm('确定删除该评论？', '提示')
  await taskApi.deleteComment(id)
  comments.value = await taskApi.comments(props.taskId)
  ElMessage.success('已删除')
}

function handleClose() {
  emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (v) => {
    visible.value = v
    if (v) loadTask()
  }
)

watch(visible, (v) => emit('update:modelValue', v))
</script>

<style scoped>
.comments-section {
  margin-top: 20px;
}

.comments-section h4 {
  margin-bottom: 12px;
}

.comment-item {
  padding: 8px 0;
  border-bottom: 1px solid #ebeef5;
}

.comment-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.comment-time {
  font-size: 12px;
  color: #909399;
  flex: 1;
}

.comment-item p {
  margin-top: 4px;
  color: #606266;
}
</style>
