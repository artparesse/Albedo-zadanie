<script setup>
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { listRooms } from '../api/rooms'
import { useAuthStore } from '../stores/auth'
import { buildRoomBookingRoute, buildRoomsErrorState, canCreateBooking, normalizeRooms } from './roomsView'

const auth = useAuthStore()
const rooms = ref([])
const loading = ref(false)
const errorState = ref(null)

const displayedRooms = computed(() => normalizeRooms(rooms.value))
const showBookingCta = computed(() => canCreateBooking(auth))
const hasRooms = computed(() => displayedRooms.value.length > 0)

async function loadRooms() {
  loading.value = true
  errorState.value = null

  try {
    rooms.value = await listRooms({ sort: 'id', direction: 'asc' })
  } catch (error) {
    rooms.value = []
    errorState.value = buildRoomsErrorState(error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadRooms()
})
</script>

<template>
  <main class="route-shell" aria-labelledby="rooms-title">
    <section class="route-panel rooms-panel">
      <div class="route-heading">
        <div>
          <p class="route-eyebrow">Pokoje</p>
          <h1 id="rooms-title">Lista pokoi</h1>
        </div>
      </div>

      <Message v-if="errorState" :severity="errorState.severity" :closable="false">
        {{ errorState.summary }}
      </Message>

      <div v-if="loading" class="rooms-state" aria-live="polite">
        <i class="pi pi-spin pi-spinner" aria-hidden="true" />
        <span>Pobieranie pokoi...</span>
      </div>

      <Message v-else-if="!errorState && !hasRooms" severity="info" :closable="false">
        Brak pokoi do wyświetlenia.
      </Message>

      <DataTable
        v-else-if="hasRooms"
        class="rooms-table"
        :value="displayedRooms"
        data-key="id"
        :loading="loading"
        responsive-layout="scroll"
        striped-rows
      >
        <Column field="id" header="ID" />
        <Column field="name" header="Nazwa" />
        <Column field="capacity" header="Pojemność">
          <template #body="{ data }">
            <Tag :value="data.capacityLabel" severity="info" />
          </template>
        </Column>
        <Column v-if="showBookingCta" header="Akcja">
          <template #body="{ data }">
            <Button
              as="router-link"
              :to="buildRoomBookingRoute(data.id)"
              icon="pi pi-calendar-plus"
              label="Rezerwuj"
              size="small"
            />
          </template>
        </Column>
      </DataTable>

      <div v-if="errorState" class="route-actions">
        <Button
          type="button"
          icon="pi pi-refresh"
          label="Spróbuj ponownie"
          severity="secondary"
          outlined
          :loading="loading"
          @click="loadRooms"
        />
      </div>
    </section>
  </main>
</template>
