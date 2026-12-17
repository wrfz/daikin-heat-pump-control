[English](README.md) | [Deutsch](README.de.md) | [Italiano](README.it.md) | **Français**

# Installer le bridge (ESP32)

L'intégration communique avec la pompe à chaleur par un ou deux ESP32. Ils exécutent un petit
firmware ESPHome, le **bridge** : il transmet les trames du bus CAN et de l'interface série (UART) à
Home Assistant et inversement. Toute la logique se trouve dans Home Assistant ; le firmware ne doit
donc être reflashé que rarement.

![Vue d'ensemble : Home Assistant, les bridges ESP32 et les connecteurs de l'unité intérieure](images/overview.svg)

| Bus | Connecteur | Ce qu'il apporte |
|---|---|---|
| **CAN** | `J13` sur la carte RoCon BM1 | Valeurs et réglages du régulateur RoCon – lecture **et** écriture |
| **UART** | `X10A` sur la carte A1P | Valeurs du circuit frigorifique et de l'unité extérieure – lecture seule |

> [!WARNING]
> **Coupe l'alimentation de l'unité intérieure et de l'unité extérieure avant d'ouvrir l'appareil.**
> Les travaux sur la pompe à chaleur se font à tes propres risques ; la garantie et le support du
> fabricant peuvent être perdus. Personne dans ce projet n'accepte de responsabilité pour des dégâts.

> [!TIP]
> **Tu utilises encore les anciens composants ESPHome ?** Suis le
> [guide de migration](../migration.fr.md) – il conserve l'historique de tes entités. Le câblage reste
> tel quel.

## Quel chemin ?

| Tu veux | Guide |
|---|---|
| Valeurs et réglages de la pompe à chaleur – le début habituel | **[CAN](can.fr.md)** |
| En plus les valeurs du circuit frigorifique – plus tard, quand le CAN fonctionne | **[UART](uart.fr.md)** (fonctionne aussi seul) |
| Les deux bus sur **un seul** ESP32 (J13 et X10A proches, moins de matériel) | **[CAN + UART sur un ESP32](can-uart.fr.md)** |

Chaque chemin est un guide complet, du matériel aux premières valeurs. Les bases ci-dessous valent
pour tous ; les guides y renvoient.

## Bases

### Logiciel

- Home Assistant 2026.11 ou plus récent avec l'intégration *Daikin Heat Pump Control* installée
  (voir le [README](../../README.fr.md#installation)).
- L'**ESPHome Device Builder** (application dans Home Assistant ou ESPHome sur ton ordinateur),
  version 2026.12 ou plus récente.
- Pour le premier flash : Google Chrome ou Microsoft Edge (Firefox et Safari ne peuvent pas
  communiquer avec les périphériques USB).

### Préparer ESPHome

Les exemples lisent le Wi-Fi et les clés dans ton `secrets.yaml` (dans l'ESPHome Device Builder :
*⋮ → Secrets*). Ajoute une fois :

```yaml
wifi_ssid: "MonWiFi"
wifi_password: "mon-mot-de-passe-wifi"
daikin_api_key: "…"        # 32 octets aléatoires, base64
daikin_ota_password: "…"   # mot de passe au choix pour les mises à jour par Wi-Fi
```

ESPHome affiche une clé API quand tu crées un nouvel appareil – copie-la. Ou crée-la toi-même,
p. ex. avec `openssl rand -base64 32`. Une clé pour tous tes bridges suffit.

### Flasher l'ESP32

![Étapes : YAML d'exemple, premier flash par USB, mises à jour par Wi-Fi, Home Assistant](images/flow.svg)

1. Dans l'ESPHome Device Builder : **+ New device** → saisir le nom de l'exemple (p. ex.
   `daikin-can`) → *ESP32-S3* → passer l'installation.
2. Ouvrir le nouvel appareil avec **Edit** et remplacer tout le contenu par l'exemple de ton chemin.
   Adapter les lignes marquées `# Adjust` ; garder le nom.
3. **Save**, puis **Install** :
   - *Plug into this computer* – brancher l'ESP32 en USB sur l'ordinateur du navigateur et choisir
     son port. Le navigateur compile et flashe le firmware ; la première compilation prend quelques
     minutes.
   - Ou *Manual download* → *Factory format* et flasher le fichier avec
     [web.esphome.io](https://web.esphome.io).
4. L'ESP32 redémarre et rejoint ton Wi-Fi. Dans l'ESPHome Device Builder, il passe à *Online*.

Désormais, les mises à jour passent par le Wi-Fi : *Install → Wirelessly*.

> [!TIP]
> **Le navigateur ne trouve pas la carte ?** Utilise un câble USB avec lignes de données. Mets la
> carte en mode téléchargement : sur l'ATOM S3 Lite, maintiens le bouton latéral environ deux secondes
> jusqu'à ce que la LED verte s'allume ; sur d'autres cartes, maintiens *BOOT* en branchant.

En ligne de commande (ESPHome sur ton ordinateur) : place l'exemple à côté de ton `secrets.yaml`,
puis `esphome run <exemple>.yaml`.

Les lignes sans `# Adjust` – débit, paramètres série, le bloc `daikin_bridge:` – restent telles
quelles. Tu peux ajouter tes propres composants (capteurs, relais, …) à la fin du fichier. Ne déclare
**pas** toi-même les actions API du bridge ; le composant les apporte. Pour une version fixe, mets
`ref:` sur un tag de version au lieu de `main`.

### Ajouter à Home Assistant

Home Assistant trouve un nouvel ESP32 et le propose dans l'intégration **ESPHome** (*Paramètres →
Appareils et services*). Ajoute-le – l'intégration y reprend alors la clé API. Ensuite :

- **Premier bridge :** *Ajouter une intégration → Daikin Heat Pump Control*. L'intégration liste les
  nœuds ESPHome trouvés ; choisis le nœud pour chaque bus.
- **Autre bridge plus tard** (p. ex. UART après CAN) : sur l'intégration *⋮ → Reconfigurer →
  Rechercher parmi les appareils ESPHome* et attribue le nouveau nœud à son bus. Le bus qui fonctionne
  déjà garde son nœud.

Un nœud peut aussi être saisi par hôte, port et clé API (*Saisir un nœud manuellement*).

### Vérifier le bridge

L'intégration crée un appareil par ESP32 (*Daikin Bridge …*) avec des entités de diagnostic :

| Entité | Bonne valeur |
|---|---|
| Connexion | connecté |
| Signal Wi-Fi | meilleur que −75 dBm |
| Version du bridge | la version de l'exemple actuel |
| Débordements du tampon CAN / UART | 0 |

Les vérifications de chaque bus sont dans son guide. *Télécharger les diagnostics* sur l'intégration
montre les dernières trames de chaque bus.

### Dépannage général

| Problème | À vérifier |
|---|---|
| Le navigateur ne trouve pas de carte | Câble USB avec lignes de données, mode téléchargement, Chrome ou Edge |
| Le nœud reste hors ligne | Nom et mot de passe Wi-Fi dans `secrets.yaml`, signal à l'emplacement de la pompe à chaleur |
| Réparation *Mettre à jour le firmware bridge de …* | Le nœud exécute un firmware bridge plus ancien : flashe l'exemple actuel |
| Les valeurs arrivent, l'écriture ne marche pas | Une autre instance de Home Assistant est maître du bridge ; appuie sur *Devenir maître* dans le panneau |
| La compilation s'arrête avec un message sur les anciens composants | Retire `daikin_rotex_can:` / `daikin_rotex_uart:` et leur entrée dans `external_components` |
