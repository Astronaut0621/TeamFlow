import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '../stores/user'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/Login.vue'),
    meta: { public: true },
  },
  {
    path: '/',
    component: () => import('../layout/MainLayout.vue'),
    redirect: '/dashboard',
    children: [
      { path: 'dashboard', name: 'Dashboard', component: () => import('../views/Dashboard.vue') },
      { path: 'teams', name: 'Teams', component: () => import('../views/Teams.vue') },
      { path: 'teams/:id', name: 'TeamDetail', component: () => import('../views/TeamDetail.vue') },
      { path: 'projects', name: 'Projects', component: () => import('../views/Projects.vue') },
      { path: 'projects/:id', name: 'ProjectDetail', component: () => import('../views/ProjectDetail.vue') },
      { path: 'projects/:id/cockpit', name: 'Cockpit', component: () => import('../views/Cockpit.vue') },
      { path: 'my-tasks', name: 'MyTasks', component: () => import('../views/MyTasks.vue') },
      { path: 'profile', name: 'Profile', component: () => import('../views/Profile.vue') },
      { path: 'admin', name: 'Admin', component: () => import('../views/Admin.vue'), meta: { admin: true } },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach((to) => {
  const store = useUserStore()
  if (!to.meta.public && !store.isLoggedIn) {
    return '/login'
  }
  if (to.path === '/login' && store.isLoggedIn) {
    return '/dashboard'
  }
  if (to.meta.admin && !store.isAdmin) {
    return '/dashboard'
  }
})

export default router
