/** The back office is served only on this subdomain (admin.finglobecoop.com, or admin.localhost in dev). */
export const isAdminHost = (hostname: string) => hostname.startsWith('admin.');
