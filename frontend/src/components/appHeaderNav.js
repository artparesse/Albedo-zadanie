export function getAppHeaderNavItems(isAuthenticated) {
  const items = [{ label: 'Pokoje', to: '/rooms', icon: 'pi pi-building' }]

  if (isAuthenticated) {
    items.push(
      { label: 'Nowa rezerwacja', to: '/bookings/new', icon: 'pi pi-calendar-plus' },
      { label: 'Moje rezerwacje', to: '/bookings', icon: 'pi pi-list' },
    )
  }

  return items
}
