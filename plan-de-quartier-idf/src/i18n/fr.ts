export const fr = {
  'app.name': 'Plan du quartier',
  'app.region': 'Île-de-France',
  'app.title': 'Plan du quartier – Île-de-France',
  'app.intro':
    'Les rues, les sorties et les bus autour de {count} gares et stations : métro, RER, train, tram.',
  'app.error': 'Impossible de charger la liste des stations.',
  'app.retry': 'Réessayer',
  'app.offline': 'Hors ligne : seuls les plans déjà consultés sont complets.',

  'search.label': 'Chercher une station, une ville ou une ligne',
  'search.placeholder': 'Station, ville ou ligne',
  'search.none': 'Aucune station trouvée pour « {query} ».',
  'search.clear': 'Effacer',

  'locate.button': 'Station la plus proche',
  'locate.short': 'Près de moi',
  'locate.busy': 'Localisation…',
  'locate.denied':
    'La localisation est bloquée. Autorisez-la pour ce site dans les réglages du navigateur.',
  'locate.failed':
    'Position introuvable. Réessayez à l’extérieur ou cherchez la station par son nom.',
  'locate.far': 'Vous êtes à {distance} de la station la plus proche.',
  'locate.here': 'Vous êtes à {distance}.',
  'locate.others': 'Aussi près de vous :',

  'home.recent': 'Consultées récemment',
  'home.lines': 'Choisir par ligne',
  'mode.METRO': 'Métro',
  'mode.RER': 'RER',
  'mode.TRAIN': 'Train',
  'mode.TRAMWAY': 'Tram',
  'mode.CABLE': 'Câble',
  'mode.VAL': 'Navettes',

  'line.METRO': 'Métro ligne {label}',
  'line.RER': 'RER {label}',
  'line.TRAIN': 'Train {label}',
  'line.TRAMWAY': 'Tram {label}',
  'line.CABLE': 'Câble {label}',
  'line.VAL': '{label}',
  'line.count': '{count} stations, par ordre alphabétique',

  'nav.home': 'Toutes les stations',
  'station.exits': 'Sorties',
  'station.exit': 'Sortie {n}',
  'station.exitUnnamed': 'Accès sans nom',
  'station.exitOnlyIn': 'entrée seulement',
  'station.exitOnlyOut': 'sortie seulement',
  'station.noExitsSurface': 'Arrêt en surface : on accède aux quais directement depuis la rue.',
  'station.noExits': 'Les sorties de cette station ne figurent pas dans les données publiques.',
  'station.bus': 'Bus à proximité',
  'station.noBus': 'Aucun arrêt de bus à moins de 650 m.',
  'station.neighbours': 'Stations voisines',
  'station.share': 'Partager',
  'station.copied': 'Lien copié',
  'station.saved': 'Disponible hors ligne',
  'station.loading': 'Chargement du plan…',
  'station.unavailable':
    'Ce plan n’a pas pu être chargé. Vérifiez votre connexion : hors ligne, seuls les plans déjà consultés s’ouvrent.',
  'station.unknown': 'Cette station n’existe pas ou plus dans les données.',

  'map.label': 'Plan interactif',
  'map.zoomIn': 'Zoomer',
  'map.zoomOut': 'Dézoomer',
  'map.recenter': 'Recentrer le plan',
  'map.walk': '{min} min',
  'map.unsupported':
    'Votre navigateur ne peut pas afficher le plan (WebGL désactivé). La liste des sorties et des bus reste disponible.',
  'panel.expand': 'Agrandir la liste',
  'panel.collapse': 'Agrandir le plan',

  'install.button': 'Installer',
  'install.ios': 'Pour l’installer : bouton Partager, puis « Sur l’écran d’accueil ».',
  'install.dismiss': 'Fermer',

  'footer.unofficial': 'Site indépendant, sans lien avec la RATP, SNCF ou Île-de-France Mobilités.',
  'footer.data': 'Données du {date}',
  'footer.sources': 'Sources',
  'footer.walk': 'Zones de marche estimées par l’IGN.',
} as const;

export type MessageKey = keyof typeof fr;
