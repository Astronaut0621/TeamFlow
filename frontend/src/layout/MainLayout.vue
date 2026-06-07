<template>
  <el-container class="layout">
    <el-aside width="220px" class="aside">
      <div class="logo">
        <el-icon :size="24"><Grid /></el-icon>
        <span>TeamFlow</span>
      </div>
      <el-menu :default-active="activeMenu" router>
        <el-menu-item index="/dashboard">
          <el-icon><HomeFilled /></el-icon>
          <span>工作台</span>
        </el-menu-item>
        <el-menu-item index="/teams">
          <el-icon><User /></el-icon>
          <span>团队管理</span>
        </el-menu-item>
        <el-menu-item index="/projects">
          <el-icon><Folder /></el-icon>
          <span>项目管理</span>
        </el-menu-item>
        <el-menu-item index="/my-tasks">
          <el-icon><List /></el-icon>
          <span>我的任务</span>
        </el-menu-item>
        <el-menu-item v-if="userStore.isAdmin" index="/admin">
          <el-icon><Setting /></el-icon>
          <span>系统管理</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header class="header">
        <span class="page-title">{{ pageTitle }}</span>
        <div class="header-right">
          <el-badge :value="unreadCount" :hidden="!unreadCount" class="notify-badge">
            <el-button :icon="Bell" circle @click="openNotifications" />
          </el-badge>
          <el-dropdown>
            <span class="user-info">
              <el-avatar :size="32">{{ userStore.userInfo?.username?.[0] }}</el-avatar>
              <span>{{ userStore.userInfo?.username }}</span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="$router.push('/profile')">个人设置</el-dropdown-item>
                <el-dropdown-item divided @click="handleLogout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>

    <el-drawer v-model="showNotifications" title="通知中心" size="380px">
      <div v-if="notifications.length === 0" class="empty-notify">暂无通知</div>
      <div
        v-for="n in notifications"
        :key="n.id"
        class="notify-item"
        :class="{ unread: !n.is_read }"
        @click="handleNotifyClick(n)"
      >
        <div class="notify-title">{{ n.title }}</div>
        <div class="notify-content">{{ n.content }}</div>
        <div class="notify-time">{{ n.created_at }}</div>
      </div>
      <template #footer>
        <el-button type="primary" @click="markAllRead">全部已读</el-button>
      </template>
    </el-drawer>
  </el-container>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user'
import { authApi, notificationApi, taskApi } from '../api'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const unreadCount = ref(0)
const notifications = ref([])
const showNotifications = ref(false)
let pollTimer = null

const titles = {
  '/dashboard': '工作台',
  '/teams': '团队管理',
  '/projects': '项目管理',
  '/my-tasks': '我的任务',
  '/profile': '个人设置',
  '/admin': '系统管理',
}

const activeMenu = computed(() => {
  if (route.path.startsWith('/teams')) return '/teams'
  if (route.path.startsWith('/projects')) return '/projects'
  return route.path
})

const pageTitle = computed(() => {
  if (route.path.startsWith('/teams/')) return '团队详情'
  if (route.path.startsWith('/projects/')) return '项目详情'
  return titles[route.path] || 'TeamFlow'
})

async function loadNotifications() {
  try {
    const [list, count] = await Promise.all([
      notificationApi.list(),
      notificationApi.unreadCount(),
    ])
    notifications.value = list
    unreadCount.value = count.count
  } catch {
    /* ignore */
  }
}

function openNotifications() {
  showNotifications.value = true
  loadNotifications()
}

async function markAllRead() {
  await notificationApi.readAll()
  await loadNotifications()
}

async function handleNotifyClick(n) {
  if (!n.is_read) {
    await notificationApi.markRead(n.id)
    n.is_read = 1
    unreadCount.value = Math.max(0, unreadCount.value - 1)
  }
  showNotifications.value = false

  if (n.target_type === 'task' && n.target_id) {
    try {
      const task = await taskApi.get(n.target_id)
      router.push(`/projects/${task.project_id}?task=${n.target_id}`)
    } catch {
      /* ignore */
    }
  }
}

async function handleLogout() {
  try {
    await authApi.logout()
  } catch {
    /* ignore */
  }
  userStore.logout()
  router.push('/login')
}

onMounted(() => {
  loadNotifications()
  pollTimer = setInterval(loadNotifications, 60000)
})

onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<style scoped>
.layout {
  min-height: 100vh;
}

.aside {
  background: #001529;
  color: #fff;
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 60px;
  padding: 0 20px;
  font-size: 18px;
  font-weight: 700;
  color: #fff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.aside :deep(.el-menu) {
  border-right: none;
  background: transparent;
}

.aside :deep(.el-menu-item) {
  color: rgba(255, 255, 255, 0.75);
}

.aside :deep(.el-menu-item.is-active) {
  background: #1890ff !important;
  color: #fff;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #fff;
  border-bottom: 1px solid #ebeef5;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}

.page-title {
  font-size: 18px;
  font-weight: 600;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.main {
  padding: 24px;
}

.notify-item {
  padding: 12px;
  border-bottom: 1px solid #ebeef5;
  cursor: pointer;
  transition: background 0.2s;
}

.notify-item:hover {
  background: #f5f7fa;
}

.notify-item.unread {
  background: #ecf5ff;
}

.notify-title {
  font-weight: 500;
  margin-bottom: 4px;
}

.notify-content {
  font-size: 13px;
  color: #606266;
}

.notify-time {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.empty-notify {
  text-align: center;
  color: #909399;
  padding: 40px 0;
}
</style>
