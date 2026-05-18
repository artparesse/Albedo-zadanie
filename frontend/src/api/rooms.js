import { api } from './client'

export async function listRooms(params = {}, config = {}) {
  const response = await api.get('/api/rooms', {
    ...config,
    params,
  })

  return response.data.data
}
