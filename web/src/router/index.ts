import { createRouter, createWebHistory } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'
import { pinia } from '@/stores'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/',
      component: AppLayout,
      children: [
        {
          path: '',
          name: 'overview',
          component: () => import('@/views/OverviewView.vue'),
        },
        {
          path: 'monitors',
          name: 'monitors',
          component: () => import('@/views/MonitorsView.vue'),
        },
        {
          path: 'monitors/:id(\\d+)',
          name: 'monitor-detail',
          component: () => import('@/views/MonitorDetailView.vue'),
          props: (route) => ({ id: Number(route.params.id) }),
        },
        {
          path: 'webhook',
          name: 'webhook',
          component: () => import('@/views/WebhookView.vue'),
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/SettingsView.vue'),
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: { name: 'overview' },
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore(pinia)

  if (to.meta.public) {
    if (to.name === 'login') {
      try {
        await auth.ensureSession()
      } catch {
        return true
      }
      return auth.user ? { name: 'overview' } : true
    }
    return true
  }

  try {
    await auth.ensureSession()
  } catch {
    return { name: 'login' }
  }
  return auth.user ? true : { name: 'login' }
})

export default router
