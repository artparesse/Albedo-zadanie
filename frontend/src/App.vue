<script setup>
import { RouterView } from 'vue-router'
import Toast from 'primevue/toast'
import AppHeader from './components/AppHeader.vue'
</script>

<template>
  <div class="app-shell">
    <Toast />
    <AppHeader />
    <RouterView />
  </div>
</template>
