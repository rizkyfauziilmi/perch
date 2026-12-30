import './assets/main.css'

import ui from '@nuxt/ui/vue-plugin'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createApp } from 'vue'
import App from './App.vue'
import { queryClient, setUnauthorizedHandler } from './queries/queryClient'
import router from './router'
import { pinia } from './stores'
import { useAuthStore } from './stores/auth'

const app = createApp(App)

app.use(pinia)
app.use(router)
app.use(ui)
app.use(VueQueryPlugin, { queryClient })

setUnauthorizedHandler(() => {
  useAuthStore(pinia).clearSession()
  queryClient.clear()
  if (router.currentRoute.value.name !== 'login') {
    void router.replace({ name: 'login' })
  }
})

app.mount('#app')
