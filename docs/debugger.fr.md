[English](debugger.md) | [Deutsch](debugger.de.md) | [Italiano](debugger.it.md) | **Français**

# Debugger : enregistrer un journal pour une issue

Le debugger de Daikin Heat Pump Control montre ce que l'intégration envoie à la pompe à chaleur et reçoit d'elle par CAN
et UART. Pour une issue sur GitHub, le plus utile est un **enregistrement** : un fichier avec tous
les messages sur quelques heures, avec chauffage, eau chaude et dégivrage.

## 1. Activer le debugger

1. *Paramètres → Appareils et services → Daikin Heat Pump Control → Configurer*.
2. Choisir **Tableau de bord**.
3. Activer **Panneau de débogage dans la barre latérale** et enregistrer.

La barre latérale contient maintenant l'entrée **Debugger** (administrateurs uniquement).

## 2. La page en bref

![Debugger](images/debugger/fr-overview.png)

- En haut : ce que montre la page (données en direct) et les boutons pour exporter ou importer.
- En dessous : la période et les onglets **Courbes** et **Journal** avec les messages de la pompe à
  chaleur.
- Tout en bas : **Enregistrements**. C'est tout ce qu'il faut pour une issue.

Dans l'onglet **Journal**, la première ligne se termine par **Maître : oui**. S'il est écrit *non*,
une autre instance de Home Assistant communique avec les bridges. Ouvrir alors le panneau **Pompe à
chaleur** et cliquer sur **Devenir maître**, ou arrêter l'autre instance.

## 3. Démarrer un enregistrement

1. Cliquer sur **▸ Enregistrements** en bas de la page.
2. Garder les valeurs par défaut : **Durée maximale 24 h** et les trois **Objectifs**
   (*Production d'eau chaude*, *30 min de chauffage*, *Dégivrage*).
3. Cliquer sur **Démarrer l'enregistrement**.

![Démarrer un enregistrement](images/debugger/fr-start.png)

L'enregistrement tourne dans Home Assistant, le navigateur peut être fermé. Il s'arrête tout seul
20 minutes après que tous les objectifs sont atteints, au plus tard à la durée maximale. À partir de
7 °C à l'extérieur, la pompe à chaleur n'a pas besoin de dégivrer ; cet objectif compte alors comme
atteint.

Pendant l'enregistrement, la liste montre les objectifs atteints (✔), en cours (●) ou encore
ouverts (◻) :

![Enregistrement en cours](images/debugger/fr-running.png)

Ne pas redémarrer Home Assistant pendant l'enregistrement, sinon il est interrompu.

Pour un problème que l'on peut reproduire tout de suite, un court enregistrement suffit : choisir
p. ex. **10 min**, décocher les objectifs, démarrer, reproduire le problème et cliquer sur
**Arrêter l'enregistrement**.

## 4. Télécharger et joindre le fichier

![Télécharger un enregistrement](images/debugger/fr-done.png)

1. Vérifier la ligne de l'enregistrement :
   - **Fin** : idéalement *objectifs atteints* ou *complet*.
   - **TX / maître** : devrait être *oui*.
2. Cliquer sur **Télécharger**. On obtient un fichier comme
   `daikin-recording-20261209T180012Z.json.gz`.
3. Sur GitHub, glisser le fichier dans le champ de texte de l'issue ou du commentaire, ou cliquer
   sous le champ pour le choisir. GitHub accepte les fichiers `.gz` jusqu'à 25 Mo ; 24 heures font
   en général 5 à 15 Mo.

Le fichier contient les messages de la pompe à chaleur, les unités intérieure et extérieure choisies
et les versions de l'intégration et des bridges. Il ne contient ni mots de passe ni adresses réseau.
