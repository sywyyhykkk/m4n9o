import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  css: ['~/assets/css/main.css'],
  devtools: { enabled: false },
  routeRules: {
    '/p': {
      headers: {
        'Content-Security-Policy': "frame-ancestors 'none'",
        'Permissions-Policy': 'clipboard-write=(self)',
      },
    },
  },
  modules: ['@nuxt/eslint'],
  runtimeConfig: {
    clipboardServiceUrl: '',
    clipboardServiceToken: '',
    public: {
      appVersion: '0.0.1',
    },
  },
  typescript: {
    strict: true,
    typeCheck: true,
  },
  vite: {
    plugins: [tailwindcss()],
  },
})
