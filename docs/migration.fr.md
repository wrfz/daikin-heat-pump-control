[English](migration.md) | [Deutsch](migration.de.md) | [Italiano](migration.it.md) | **Français**

# Passage depuis les anciens composants ESPHome

Ce guide est pour toi si tes cartes ESP32 utilisent les anciens composants ESPHome
[Daikin-Rotex-HPSU-CAN](https://github.com/Trunks1982/Daikin-Rotex-HPSU-CAN) (CAN) et/ou [esphome-components](https://github.com/wrfz/esphome-components) (UART). L'intégration les
remplace ; tes ESP32 n'utilisent ensuite qu'un petit firmware bridge.

> [!IMPORTANT]
> Respecte l'ordre des étapes. Tu ne peux reprendre les statistiques (historique) de tes anciennes
> entités que si tu configures l'intégration tant que l'ESP32 utilise encore la **dernière version**
> des anciens composants. Si tu as déjà flashé le firmware du bridge, plus rien ne peut être repris
> (sauf si tu reflashes le dernier ancien firmware).

## 1. Mettre à jour les anciens composants

Mets à jour les anciens composants vers leur dernière version et flashe-les. Cette version indique à
l'intégration quelle entité correspond à quelle valeur.

## 2. Installer l'intégration

1. Ouvre le Marketplace (*Paramètres → Marketplace*) et, via le menu ⋮, ajoute
   `https://github.com/wrfz/daikin-heat-pump-control` comme dépôt personnalisé (catégorie *Intégration*).
2. Installe *Daikin Heat Pump Control* et redémarre Home Assistant.

## 3. Configurer l'intégration

Va dans *Paramètres → Appareils et services → Ajouter une intégration → Daikin Heat Pump Control* et
attribue ton ESP32 à chaque bus. Il est marqué `*` car il utilise encore l'ancien firmware.
L'intégration lit alors quelle ancienne entité correspond à quelle valeur.

## 4. Flasher le firmware du bridge

Ton fichier de configuration reste ; tu remplaces seulement les parties des anciens composants. Tout
le reste reste, y compris le `name` (afin qu'ESPHome et Home Assistant conservent l'appareil),
`wifi:`, `api:`, `ota:` et tes propres ajouts. Les exemples dans [`examples/`](../examples) montrent
le résultat.

1. Dans le tableau de bord ESPHome, ouvre la configuration du nœud (p. ex. `hpsu-can.yaml`) et **garde
   une copie**, pour pouvoir revenir en arrière si besoin.
2. Dans `external_components:`, **remplace** l'entrée de l'ancien composant par l'entrée de
   l'exemple (elle charge `daikin_bridge`).
3. **Remplace** tout le bloc `daikin_rotex_can:` et/ou `daikin_rotex_uart:` par le bloc
   `daikin_bridge:` de l'exemple. Mets-y `canbus_id` / `uart_id` sur l'`id` de ton `canbus:` /
   `uart:`.
4. **Retire** `project:` sous `esphome:` s'il existe, ainsi que tes lambdas ou automatisations qui
   utilisent encore des identifiants des anciens composants.
5. **Compare** ton `canbus:` / `uart:` avec l'exemple ; tes broches restent.
6. Clique sur *Installer* (compiler et flasher). Si la compilation s'arrête avec un message sur les
   anciens composants, il reste des traces des anciens composants dans ton fichier.

Les bus de l'intégration démarrent dès que le firmware du bridge fonctionne.

## 5. Reprendre les statistiques

Dès que les nouvelles entités ont enregistré leur première heure complète, le problème *Reprendre les
mesures des anciennes entités ESPHome* apparaît (*Paramètres → Réparations*). Ouvre-le, vérifie
l'aperçu et confirme. Les statistiques horaires de tes anciennes entités sont copiées vers les
nouvelles.

## 6. Adapter ta configuration

Tes tableaux de bord, automatisations, scripts, entrées et le tableau de bord énergie utilisent encore
les anciens identifiants d'entité. Bascule-les vers les nouvelles entités `daikin_*`.

La sélection **Résistance électrique** de l'ancien composant CAN n'existe plus : activer les
étages de l'appoint électrique pendant le chauffage arrête le circulateur et la RoCon signale un
défaut de débit (E9004). Retire-la de tes automatisations.
