<script setup lang="ts">
useHead({
  htmlAttrs: {
    lang: 'en',
  },
  link: [
    {
      rel: 'icon',
      type: 'image/svg+xml',
      href: '/favicon.svg',
    },
    {
      rel: 'manifest',
      href: '/manifest.webmanifest',
    },
    {
      rel: 'apple-touch-icon',
      sizes: '180x180',
      href: '/apple-touch-icon.png',
    },
  ],
  meta: [
    {
      name: 'theme-color',
      content: '#090a0b',
    },
    {
      name: 'mobile-web-app-capable',
      content: 'yes',
    },
    {
      name: 'apple-mobile-web-app-capable',
      content: 'yes',
    },
    {
      name: 'apple-mobile-web-app-title',
      content: 'M4N9O',
    },
    {
      name: 'apple-mobile-web-app-status-bar-style',
      content: 'black',
    },
  ],
})

useSeoMeta({
  title: 'M4N9O',
  description: 'M4N9O — Personal Lab for the Web',
  ogTitle: 'M4N9O',
  ogDescription: 'M4N9O — Personal Lab for the Web',
})
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtPage />
</template>
