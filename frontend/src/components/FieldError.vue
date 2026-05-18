<script setup>
defineProps({
  id: {
    type: String,
    default: undefined,
  },
  message: {
    type: String,
    default: '',
  },
})
</script>

<template>
  <small v-if="message" :id="id" class="field-error" role="alert" aria-live="polite">{{ message }}</small>
</template>
