[English](README.md) | [Deutsch](README.de.md) | [Italiano](README.it.md) | **Français**

# Daikin Heat Pump Control

Intégration Home Assistant pour les pompes à chaleur Daikin avec régulateur RoCon (Rotex HPSU, Daikin
Altherma, ECH₂O). Elle lit et écrit les valeurs de la RoCon via CAN et lit les valeurs de l'unité extérieure via UART
(série). Une ou deux cartes ESP32 avec un petit firmware ESPHome servent de bridge ; toute la
logique tourne dans Home Assistant.

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Fonctions

- CAN : environ 110 valeurs de la RoCon (températures, débit, pression, mode de fonctionnement, code
  d'erreur, réglages, compteurs d'énergie) ; les réglages peuvent être écrits (number, select, switch).
  La puissance de l'appoint électrique est celle que la RoCon attribue à l'appoint selon ses réglages,
  pas une mesure ; les étages activés à la main sur la RoCon n'y figurent pas. Pour
  l'énergie, utiliser l'assistant « Intégrale ».
- UART : valeurs du circuit frigorifique (compresseur, ventilateur, détendeur, pressions, surchauffe,
  sous-refroidissement) ; protocole I ou S de l'unité intérieure ou détecté automatiquement ; 14 unités extérieures.
- Valeurs calculées : puissance thermique, écart, COP/EER, différences, valeurs lissées ; diagnostic de
  l'installation (vannes, écart, débit) ; dégivrage optimisé ; bouton pour une production d'eau chaude.
- Statistiques de dégivrage : nombre et durée des dégivrages aujourd'hui, ce mois-ci, sur les 30
  derniers jours, sur la saison de chauffe (depuis le 1er juillet) et au total, et le dernier
  dégivrage avec ses conditions.
- Panneau « Pompe à chaleur » dans la barre latérale et carte `custom:daikin-heat-pump-card` avec le
  schéma de la pompe à chaleur (clair, sombre, pétrole), animations et toutes les valeurs ; onglets
  pour les programmes horaires et le dégivrage (périodes, dégivrages par jour, derniers dégivrages).
- Réglages (onglet pour les administrateurs) : sauvegarder les réglages du RoCon dans Home Assistant,
  comparer une sauvegarde avec la pompe à chaleur et restaurer les réglages choisis, télécharger et
  importer des sauvegardes ; journal de chaque modification d’un réglage avec sa source (panneau de
  commande, utilisateur ou automatisation de Home Assistant, intégration, sauvegarde).

## Prérequis

- Home Assistant 2026.11 ou plus récent.
- Un ESP32 avec un transceiver CAN sur le bus CAN du régulateur RoCon et/ou un ESP32 sur le connecteur
  X10A de l'unité intérieure (les deux bus sur un seul ESP32 sont possibles).
- ESPHome 2026.12 ou plus récent pour compiler le firmware du bridge.

## Installation

> [!IMPORTANT]
> **Tu viens des anciens composants ESPHome ?** Suis plutôt le
> [guide de migration](docs/migration.fr.md) : tu gardes ainsi l'historique de tes anciennes entités.

### 1. Intégration

1. Ouvre le Marketplace (*Paramètres → Marketplace*) et, via le menu ⋮, ajoute
   `https://github.com/wrfz/daikin-heat-pump-control` comme dépôt personnalisé (catégorie *Intégration*).
2. Installe *Daikin Heat Pump Control* et redémarre Home Assistant.

### 2. Firmware du bridge

> [!TIP]
> Le [guide d'installation](docs/setup/README.fr.md) explique pas à pas le matériel, le câblage du
> CAN et de l'UART et le flashage, avec des schémas.

1. Copie l'exemple adapté de [`examples/`](examples) à côté de ta configuration ESPHome :
   - `daikin-can-bridge.yaml` – CAN
   - `daikin-uart-bridge.yaml` – UART
   - `daikin-can-uart-bridge.yaml` – les deux bus sur un ESP32
2. Adapte les valeurs marquées `# Adjust` : nom du nœud, carte, broches et noms de tes secrets
   (`wifi_ssid`, `wifi_password`, `daikin_api_key`, `daikin_ota_password`).
3. Compile et flashe le firmware.

À la compilation, ESPHome charge le composant du bridge depuis ce dépôt ; tout le reste se trouve
dans l'exemple. Pour une version figée, mets `ref:` sous `external_components` sur un tag de version
au lieu de `main`.

### 3. Configuration

*Paramètres → Appareils et services → Ajouter une intégration → Daikin Heat Pump Control*.
L'intégration liste les nœuds ESPHome trouvés ; attribue un nœud à chaque bus. Tu peux aussi saisir un
nœud par hôte, port et clé API.

## Options

*Configurer* sur l'intégration :

- **Bus et interrogation** : intervalle d'interrogation (global et par groupe), décalages et limites
  du diagnostic de l'installation, unité extérieure et protocole UART.
- **Tableau de bord** : panneau dans la barre latérale oui/non, COP oui/non, valeurs externes
  (puissance électrique, température ambiante, …) et les lignes de l'encadré d'informations.

## Tableau de bord

![Tableau de bord de la pompe à chaleur](docs/images/dashboard-fr.png)

Le panneau *Pompe à chaleur* affiche le schéma avec toutes les valeurs. La carte est disponible dans
chaque tableau de bord sans ressource :

```yaml
type: custom:daikin-heat-pump-card
```

L'apparence (disposition, animations, couleurs) se règle dans l'éditeur de la carte ou, pour le
panneau, avec l'icône d'engrenage (administrateurs).

## Dépannage

- **Problème « Mettre à jour le firmware bridge »** : le nœud utilise un firmware de bridge plus ancien ;
  flashe l'exemple actuel.
- **Aucune valeur UART** : les entités UART apparaissent dès que le protocole de l'unité intérieure
  est détecté, en général en quelques secondes. Sinon, choisis ton unité intérieure ou force le
  protocole (I ou S) dans les options sous *Protocole (UART)*.
- **Diagnostic** : *Télécharger le diagnostic* sur l'intégration contient l'état des bridges, les
  dernières trames et les valeurs.
- **Journal pour une issue** : l'enregistrer avec le debugger et le joindre, voir
  [Debugger](docs/debugger.fr.md).

## Développement

```bash
pytest                                   # tests avec pompe à chaleur et ESP simulés
pytest -m e2e                            # firmware du bridge sur la plateforme hôte d'ESPHome
ruff check . && ruff format --check .
mypy -p custom_components.daikin_heat_pump_control
cd frontend-src && npm ci && npm run lint && npm test && npm run build
```

## Soutenir

Si l'intégration vous est utile, vous pouvez m'offrir un café. Merci !

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Marques

Ce projet n'est ni affilié, ni approuvé, ni lié à Daikin Industries, Ltd. ou à ses filiales. Daikin,
Rotex, Altherma et ECH₂O sont des marques de leurs propriétaires respectifs ; elles ne sont citées que
pour indiquer avec quels appareils l'intégration fonctionne.

## Licence

[Apache License 2.0](LICENSE)
