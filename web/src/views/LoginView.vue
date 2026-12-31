<script setup lang="ts">
import type { AuthFormField } from '@nuxt/ui/components/AuthForm.vue'
import { useToast } from '@nuxt/ui/composables'
import { loginSchema, type LoginInput } from '@perch/shared'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { getErrorMessage } from '@/api/client'
import { useAuthStore } from '@/stores/auth'

const fields: AuthFormField[] = [
  {
    name: 'email',
    type: 'email',
    label: 'Email',
    placeholder: 'admin@example.com',
    autocomplete: 'username',
    required: true,
  },
  {
    name: 'password',
    type: 'password',
    label: 'Password',
    placeholder: 'Enter your password',
    autocomplete: 'current-password',
    required: true,
  },
]

const auth = useAuthStore()
const router = useRouter()
const toast = useToast()
const submitting = ref(false)

async function onSubmit(event: { data: LoginInput }) {
  submitting.value = true
  try {
    await auth.login(event.data.email, event.data.password)
    toast.add({ title: 'Signed in', color: 'success' })
    await router.replace({ name: 'overview' })
  } catch (error) {
    toast.add({
      title: 'Sign in failed',
      description: getErrorMessage(error, 'Login failed'),
      color: 'error',
    })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center p-4">
    <UColorModeButton class="fixed right-4 top-4" />

    <UCard class="w-full max-w-sm">
      <UAuthForm
        :schema="loginSchema"
        :fields="fields"
        :loading="submitting"
        :disabled="submitting"
        icon="i-lucide-activity"
        title="Sign in to Perch"
        description="Monitor the endpoints that matter to you."
        :submit="{ label: 'Sign in', block: true }"
        @submit="onSubmit"
      />
    </UCard>
  </main>
</template>
