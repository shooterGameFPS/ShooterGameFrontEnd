/** Base URL of the Spring Boot game server. Defaults to the page host on port 8080 so LAN play works. */
export function serverUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SERVER_URL;
  if (configured) return configured.replace(/\/$/, '');
  if (typeof window === 'undefined') return 'http://localhost:8080';
  return `${window.location.protocol}//${window.location.hostname}:8080`;
}
