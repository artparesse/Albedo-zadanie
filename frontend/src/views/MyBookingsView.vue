<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { cancelBooking, listBookings } from '../api/bookings'
import { useAuthStore } from '../stores/auth'
import {
  DEFAULT_BOOKINGS_STATUS_FILTER,
  bookingStatusOptions,
  buildBookingsErrorState,
  buildBookingsQuery,
  bookingMatchesStatusFilter,
  canCancelBooking,
  formatBookingDate,
  getBookingStatusMeta,
  getCancelErrorMessage,
  normalizeBookingsResponse,
  replaceBooking,
} from './myBookings'

const router = useRouter()
const toast = useToast()
const auth = useAuthStore()

const bookings = ref([])
const links = ref({ first: null, last: null, prev: null, next: null })
const meta = ref({
  current_page: 1,
  from: null,
  last_page: 1,
  per_page: 15,
  to: null,
  total: 0,
})
const statusFilter = ref(DEFAULT_BOOKINGS_STATUS_FILTER)
const loading = ref(false)
const initialLoaded = ref(false)
const errorState = ref(null)
const cancellingIds = ref(new Set())
let activeListRequestId = 0

const hasBookings = computed(() => bookings.value.length > 0)
const isFiltered = computed(() => Boolean(statusFilter.value))
const canGoPrev = computed(() => meta.value.current_page > 1 && Boolean(links.value.prev))
const canGoNext = computed(() => meta.value.current_page < meta.value.last_page && Boolean(links.value.next))
const paginationLabel = computed(() => {
  if (!meta.value.total) {
    return 'Brak wyników'
  }

  return `${meta.value.from}-${meta.value.to} z ${meta.value.total}`
})

function isCancelling(id) {
  return cancellingIds.value.has(id)
}

function setCancelling(id, value) {
  const next = new Set(cancellingIds.value)

  if (value) {
    next.add(id)
  } else {
    next.delete(id)
  }

  cancellingIds.value = next
}

function applyBookingsResponse(response) {
  const normalized = normalizeBookingsResponse(response)

  bookings.value = normalized.data
  links.value = normalized.links
  meta.value = normalized.meta
}

async function redirectToAuth() {
  auth.clearUser()
  await router.push({
    path: '/auth',
    query: { redirect: '/bookings' },
  })
}

async function loadBookings(page = meta.value.current_page) {
  const requestId = (activeListRequestId += 1)

  loading.value = true
  errorState.value = null

  try {
    const response = await listBookings(
      buildBookingsQuery({
        page,
        perPage: meta.value.per_page,
        status: statusFilter.value,
      }),
    )

    if (requestId !== activeListRequestId) {
      return
    }

    applyBookingsResponse(response)

    if (bookings.value.length === 0 && meta.value.total > 0 && page > 1) {
      await loadBookings(Math.max(1, meta.value.last_page))
    }
  } catch (error) {
    if (requestId !== activeListRequestId) {
      return
    }

    if (error?.response?.status === 401) {
      await redirectToAuth()
      return
    }

    errorState.value = buildBookingsErrorState(error)
  } finally {
    if (requestId === activeListRequestId) {
      loading.value = false
      initialLoaded.value = true
    }
  }
}

async function changeStatusFilter(value) {
  statusFilter.value = value
  await loadBookings(1)
}

async function goToPage(page) {
  if (loading.value || page < 1 || page === meta.value.current_page) {
    return
  }

  await loadBookings(page)
}

async function cancelRow(booking) {
  if (!canCancelBooking(booking) || isCancelling(booking.id)) {
    return
  }

  setCancelling(booking.id, true)

  try {
    const updatedBooking = await cancelBooking(booking.id)

    if (bookingMatchesStatusFilter(updatedBooking, statusFilter.value)) {
      bookings.value = replaceBooking(bookings.value, updatedBooking)
    } else {
      await loadBookings(meta.value.current_page)
    }

    toast.add({
      severity: 'success',
      summary: 'Rezerwacja została anulowana',
      life: 2600,
    })
  } catch (error) {
    if (error?.response?.status === 401) {
      await redirectToAuth()
      return
    }

    toast.add({
      severity: error?.response?.status === 404 ? 'warn' : 'error',
      summary: getCancelErrorMessage(error),
      life: 3600,
    })

    if (error?.response?.status === 404) {
      await loadBookings(meta.value.current_page)
    }
  } finally {
    setCancelling(booking.id, false)
  }
}

onMounted(() => {
  void loadBookings(1)
})
</script>

<template>
  <main class="route-shell" aria-labelledby="bookings-title">
    <section class="route-panel bookings-panel">
      <div class="route-heading bookings-heading">
        <div>
          <p class="route-eyebrow">Moje rezerwacje</p>
          <h1 id="bookings-title">Lista rezerwacji</h1>
        </div>

        <Button as="router-link" to="/bookings/new" icon="pi pi-plus" label="Nowa rezerwacja" />
      </div>

      <div class="bookings-toolbar">
        <label class="form-field bookings-filter" for="bookings-status">
          <span>Status</span>
          <Select
            id="bookings-status"
            :model-value="statusFilter"
            :options="bookingStatusOptions"
            option-label="label"
            option-value="value"
            :disabled="loading"
            fluid
            @update:model-value="changeStatusFilter"
          />
        </label>

        <Button
          type="button"
          icon="pi pi-refresh"
          label="Odśwież"
          severity="secondary"
          outlined
          :loading="loading"
          @click="loadBookings(meta.current_page)"
        />
      </div>

      <Message v-if="errorState" :severity="errorState.severity" :closable="false">
        {{ errorState.summary }}
      </Message>

      <div v-if="loading && !initialLoaded" class="rooms-state" aria-live="polite">
        <i class="pi pi-spin pi-spinner" aria-hidden="true" />
        <span>Pobieranie rezerwacji...</span>
      </div>

      <Message v-else-if="initialLoaded && !loading && !errorState && !hasBookings && !isFiltered" severity="info" :closable="false">
        Nie masz jeszcze żadnych rezerwacji.
      </Message>

      <Message v-else-if="initialLoaded && !loading && !errorState && !hasBookings && isFiltered" severity="info" :closable="false">
        Brak rezerwacji dla wybranego statusu.
      </Message>

      <DataTable
        v-if="hasBookings"
        :value="bookings"
        class="bookings-table"
        :loading="loading"
        data-key="id"
        responsive-layout="scroll"
      >
        <Column field="id" header="ID" />
        <Column header="Pokój">
          <template #body="{ data }">
            <div class="booking-room">
              <strong>{{ data.room.name }}</strong>
              <span>{{ data.room.capacity }} osób</span>
            </div>
          </template>
        </Column>
        <Column header="Termin">
          <template #body="{ data }">
            <div class="booking-dates">
              <span>{{ formatBookingDate(data.starts_at) }}</span>
              <span>{{ formatBookingDate(data.ends_at) }}</span>
            </div>
          </template>
        </Column>
        <Column field="participants_count" header="Uczestnicy" />
        <Column header="Status">
          <template #body="{ data }">
            <Tag
              :value="getBookingStatusMeta(data.status).label"
              :severity="getBookingStatusMeta(data.status).severity"
            />
          </template>
        </Column>
        <Column header="Akcje">
          <template #body="{ data }">
            <Button
              v-if="canCancelBooking(data)"
              type="button"
              icon="pi pi-times"
              label="Anuluj"
              severity="danger"
              outlined
              size="small"
              :loading="isCancelling(data.id)"
              :disabled="isCancelling(data.id)"
              @click="cancelRow(data)"
            />
            <span v-else class="booking-action-muted">Brak akcji</span>
          </template>
        </Column>
      </DataTable>

      <div v-if="hasBookings" class="bookings-pagination" aria-label="Paginacja rezerwacji">
        <span>{{ paginationLabel }}</span>
        <div class="route-actions">
          <Button
            type="button"
            icon="pi pi-chevron-left"
            label="Poprzednia"
            severity="secondary"
            outlined
            :disabled="loading || !canGoPrev"
            @click="goToPage(meta.current_page - 1)"
          />
          <Button
            type="button"
            icon-pos="right"
            icon="pi pi-chevron-right"
            label="Następna"
            severity="secondary"
            outlined
            :disabled="loading || !canGoNext"
            @click="goToPage(meta.current_page + 1)"
          />
        </div>
      </div>
    </section>
  </main>
</template>
