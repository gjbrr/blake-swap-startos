import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.0.0:1',
  releaseNotes: {
    en_US:
      'Updates the BLAKE Swap engine to blake-swap dev 6ade47a. Existing mainnet actions stay available. Publishing an offer records a journal on the package volume. Reverse mainnet trades stay off. A new claim stops inside the refund margin. Saved configuration and swap data are unchanged.',
    es_ES:
      'Actualiza el motor BLAKE Swap a blake-swap dev 6ade47a. Las acciones de mainnet existentes siguen disponibles. Publicar una oferta guarda un diario en el volumen del paquete. Los intercambios inversos en mainnet siguen desactivados. Un reclamo nuevo se detiene dentro del margen de reembolso. La configuración guardada y los datos de intercambio no cambian.',
    de_DE:
      'Aktualisiert die BLAKE-Swap-Engine auf blake-swap dev 6ade47a. Bestehende Mainnet-Aktionen bleiben verfügbar. Das Veröffentlichen eines Angebots speichert ein Journal im Paketvolume. Umgekehrte Mainnet-Tauschgeschäfte bleiben aus. Ein neuer Claim stoppt innerhalb der Erstattungsmarge. Gespeicherte Konfiguration und Swap-Daten bleiben unverändert.',
    pl_PL:
      'Aktualizuje silnik BLAKE Swap do blake-swap dev 6ade47a. Istniejące akcje mainnet pozostają dostępne. Publikacja oferty zapisuje dziennik na wolumenie pakietu. Odwrotne wymiany mainnet pozostają wyłączone. Nowe odebranie zatrzymuje się w marginesie zwrotu. Zapisana konfiguracja i dane wymiany pozostają bez zmian.',
    fr_FR:
      "Met à jour le moteur BLAKE Swap vers blake-swap dev 6ade47a. Les actions mainnet existantes restent disponibles. Publier une offre enregistre un journal sur le volume du paquet. Les échanges inverses sur mainnet restent désactivés. Une nouvelle réclamation s'arrête dans la marge de remboursement. La configuration enregistrée et les données d'échange ne changent pas.",
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
