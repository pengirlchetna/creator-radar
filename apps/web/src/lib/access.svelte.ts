/** Whether the signed-in visitor is the hub's owner. Visitors see a read-only hub. */
export const access = $state({ canEdit: false, email: null as string | null });
