/** Веб-сборка не тянет @expo/vector-icons; миграция иконок праздников — no-op. */
export function migrateStoredIconName(icon: string | undefined): string | undefined {
  return icon;
}