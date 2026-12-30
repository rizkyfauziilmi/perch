import { createRouter, createWebHistory } from 'vue-router'
import { apiFetch } from '@/api'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
    },
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/about',
      name: 'about',
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      component: () => import('../views/AboutView.vue'),
    },
  ],
})

router.beforeEach(async (to) => {
  if (to.name === 'login') {
    return true
  }
  try {
    await apiFetch('/api/auth/me', { redirectOnUnauthorized: false })
    return true
  } catch {
    return { name: 'login' }
  }
})

export default router
