<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import InputNumber from 'primevue/inputnumber'
import Message from 'primevue/message'
import Select from 'primevue/select'
import { createBooking } from '../api/bookings'
import { listRooms } from '../api/rooms'
import FieldError from '../components/FieldError.vue'
import {
  buildBookingErrorState,
  buildBookingPayload,
  createBookingForm,
  findSelectedRoom,
  getInitialRoomId,
  validateBookingForm,
} from './bookingForm'
import { useFieldErrors } from './formErrors'

const router = useRouter()
const route = useRoute()
const toast = useToast()

const rooms = ref([])
const roomsLoading = ref(false)
const roomsError = ref('')
const submitting = ref(false)
const errorSummary = ref('')
const form = reactive(createBookingForm())
const fieldErrors = useFieldErrors()

const hasRooms = computed(() => rooms.value.length > 0)
const selectedRoom = computed(() => findSelectedRoom(rooms.value, form.room_id))
const maxParticipants = computed(() => selectedRoom.value?.capacity ?? undefined)
const isLocked = computed(() => roomsLoading.value || submitting.value)
const submitDisabled = computed(() => isLocked.value || Boolean(roomsError.value) || !hasRooms.value)
const minStartDate = computed(() => new Date())
const minEndDate = computed(() => (form.starts_at instanceof Date ? form.starts_at : minStartDate.value))

function fieldError(name) {
  return fieldErrors.getFieldError(name)
}

function clearErrors() {
  errorSummary.value = ''
  fieldErrors.clearFieldErrors()
}

function buildRoomsErrorMessage(error) {
  if (error?.response?.status === 422) {
    return error?.response?.data?.message || 'Nieprawidłowe parametry listy pokoi.'
  }

  return 'Nie udało się pobrać listy pokoi. Spróbuj ponownie za chwilę.'
}

async function loadRooms() {
  roomsLoading.value = true
  roomsError.value = ''

  try {
    rooms.value = await listRooms({ sort: 'id', direction: 'asc' })

    if (form.room_id === null) {
      form.room_id = getInitialRoomId(route.query.room_id, rooms.value)
    }
  } catch (error) {
    rooms.value = []
    roomsError.value = buildRoomsErrorMessage(error)
  } finally {
    roomsLoading.value = false
  }
}

async function submit() {
  clearErrors()

  const validationErrors = validateBookingForm(form, rooms.value)

  if (Object.keys(validationErrors).length > 0) {
    errorSummary.value = 'Uzupełnij wymagane pola.'
    fieldErrors.applyFieldErrors(validationErrors)
    return
  }

  submitting.value = true

  try {
    await createBooking(buildBookingPayload(form))
    toast.add({
      severity: 'success',
      summary: 'Rezerwacja została utworzona',
      life: 2600,
    })
    await router.push('/bookings')
  } catch (error) {
    const status = error?.response?.status

    if (status === 401 || status === 419) {
      return
    }

    const mapped = buildBookingErrorState(error)
    errorSummary.value = mapped.summary
    fieldErrors.applyFieldErrors(mapped.fieldErrors)

    toast.add({
      severity: status === 409 ? 'warn' : 'error',
      summary: mapped.summary,
      life: 3600,
    })
  } finally {
    submitting.value = false
  }
}

watch(
  () => form.room_id,
  () => {
    fieldErrors.clearFieldError('room_id')
  },
)

watch(
  () => form.starts_at,
  () => {
    fieldErrors.clearFieldError('starts_at')

    if (form.starts_at instanceof Date && form.ends_at instanceof Date && form.ends_at <= form.starts_at) {
      form.ends_at = null
    }
  },
)

watch(
  () => form.ends_at,
  () => fieldErrors.clearFieldError('ends_at'),
)

watch(
  () => form.participants_count,
  () => fieldErrors.clearFieldError('participants_count'),
)

onMounted(() => {
  void loadRooms()
})
</script>

<template>
  <main class="route-shell" aria-labelledby="booking-form-title">
    <section class="route-panel booking-form-panel">
      <div class="route-heading">
        <div>
          <p class="route-eyebrow">Rezerwacja</p>
          <h1 id="booking-form-title">Nowa rezerwacja</h1>
        </div>
      </div>

      <Message v-if="roomsError" severity="error" :closable="false">
        {{ roomsError }}
      </Message>

      <Message v-else-if="!roomsLoading && !hasRooms" severity="info" :closable="false">
        Brak pokoi do rezerwacji.
      </Message>

      <Message v-if="errorSummary" severity="error" :closable="false">
        {{ errorSummary }}
      </Message>

      <div v-if="roomsLoading" class="rooms-state" aria-live="polite">
        <i class="pi pi-spin pi-spinner" aria-hidden="true" />
        <span>Pobieranie pokoi...</span>
      </div>

      <form class="booking-form" novalidate @submit.prevent="submit">
        <label class="form-field" for="booking-room">
          <span>Pokój</span>
          <Select
            id="booking-room"
            v-model="form.room_id"
            :options="rooms"
            option-label="name"
            option-value="id"
            placeholder="Wybierz pokój"
            :loading="roomsLoading"
            :disabled="isLocked || Boolean(roomsError) || !hasRooms"
            :invalid="Boolean(fieldError('room_id'))"
            :aria-describedby="fieldError('room_id') ? 'booking-room-error' : undefined"
            fluid
          />
          <small v-if="selectedRoom" class="field-hint">Pojemność: {{ selectedRoom.capacity }} osób</small>
          <FieldError id="booking-room-error" :message="fieldError('room_id')" />
        </label>

        <div class="booking-form-grid">
          <label class="form-field" for="booking-starts">
            <span>Początek</span>
            <DatePicker
              id="booking-starts"
              v-model="form.starts_at"
              show-icon
              :min-date="minStartDate"
              :disabled="isLocked || Boolean(roomsError) || !hasRooms"
              :invalid="Boolean(fieldError('starts_at'))"
              :aria-describedby="fieldError('starts_at') ? 'booking-starts-error' : undefined"
              fluid
            />
            <FieldError id="booking-starts-error" :message="fieldError('starts_at')" />
          </label>

          <label class="form-field" for="booking-ends">
            <span>Koniec</span>
            <DatePicker
              id="booking-ends"
              v-model="form.ends_at"
              show-icon
              :min-date="minEndDate"
              :disabled="isLocked || Boolean(roomsError) || !hasRooms"
              :invalid="Boolean(fieldError('ends_at'))"
              :aria-describedby="fieldError('ends_at') ? 'booking-ends-error' : undefined"
              fluid
            />
            <FieldError id="booking-ends-error" :message="fieldError('ends_at')" />
          </label>
        </div>

        <label class="form-field" for="booking-participants">
          <span>Liczba uczestników</span>
          <InputNumber
            id="booking-participants"
            v-model="form.participants_count"
            input-id="booking-participants-input"
            :min="1"
            :use-grouping="false"
            :disabled="isLocked || Boolean(roomsError) || !hasRooms"
            :invalid="Boolean(fieldError('participants_count'))"
            :aria-describedby="fieldError('participants_count') ? 'booking-participants-error' : undefined"
            fluid
          />
          <FieldError id="booking-participants-error" :message="fieldError('participants_count')" />
        </label>

        <div class="route-actions booking-form-actions">
          <Button
            type="submit"
            icon="pi pi-check"
            label="Utwórz rezerwację"
            :loading="submitting"
            :disabled="submitDisabled"
          />
          <Button
            v-if="roomsError"
            type="button"
            icon="pi pi-refresh"
            label="Spróbuj ponownie"
            severity="secondary"
            outlined
            :loading="roomsLoading"
            @click="loadRooms"
          />
        </div>
      </form>
    </section>
  </main>
</template>
