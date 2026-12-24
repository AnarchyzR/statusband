<p align="center">
  <img src=".claude-plugin/icon.svg" width="96" height="96" alt="icône statusband">
</p>

<h1 align="center">statusband</h1>

<p align="center">
  <b>Une barre d'état vivante au-dessus de la saisie de Claude Code, avec un petit compagnon qui travaille à côté de toi.</b><br>
  Modèle, effort, advisor, branche git, coût, cache, contexte et limites d'usage, d'un coup d'œil.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="licence MIT"></a>
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-d97757" alt="plugin Claude Code">
  <img src="https://img.shields.io/badge/UI-English%20%7C%20Fran%C3%A7ais-6fdc8c" alt="anglais et français">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Français</b>
</p>

<p align="center">
  <img src="docs/companion.gif" width="200" alt="Le compagnon : il dit bonjour, réfléchit, tape au clavier, va sur le web, cherche à la loupe, lance des commandes, galère, fait la fête et s'endort">
</p>

<p align="center">
  <img src="docs/band.png" width="720" alt="La barre dans VS Code : modèle, advisor, ponytail, projet et branche, coût, puis les jauges de contexte et d'usage, avec le compagnon à droite">
</p>

---

## Pourquoi

Pendant que Claude travaille, on se pose toujours les mêmes questions : *quel modèle tourne ? Combien de contexte reste-t-il ? Quand mes limites se remettent-elles à zéro ? Le cache est-il encore actif, ou le prochain message sera-t-il facturé plein tarif ?* Les réponses sont éparpillées dans plusieurs commandes.

statusband les réunit dans une barre au-dessus de la saisie, mise à jour en direct, et rend chacune cliquable : changer de modèle ou d'effort, de branche, compacter le contexte, couper ou remettre l'advisor. Et comme regarder un sablier, c'est triste, un petit compagnon montre ce que fait Claude : il tape au clavier quand Claude modifie un fichier, fait tourner un globe sur le web, sort la loupe quand il lit, ouvre un terminal quand il lance une commande.

### L'histoire

Dans le terminal, Claude Code a sa ligne d'état (`/statusline`). Un jour, j'ai tapé `/statusline` dans le chat de Claude sous VS Code, et je me suis rendu compte qu'elle n'y était pas. Alors je me suis mis à faire ce plugin : deux petites heures avec Claude, plus quelques ajustements.

C'est mon premier projet partagé en open source, avec Claude comme codeur. J'espère qu'il plaira au plus grand nombre. Je suis ouvert aux demandes et aux suggestions : ouvrez une issue ou une pull request. Le projet sera mis à jour de temps en temps, quand l'envie me prendra ou quand une demande le justifie.

## Ce qu'elle affiche

| Puce ou jauge | Ce qu'elle dit | Un clic pour |
|---|---|---|
| 🤖 **Modèle · effort** | le modèle et le niveau d'effort | changer de modèle ou d'effort |
| 🧑‍🏫 **Advisor** | si un 2e modèle est consulté (il consomme aussi) | le couper ou le remettre, maintenant ou au démarrage |
| 📁 **Projet · branche** | dossier, branche git, fichiers modifiés, commits à envoyer ou récupérer | changer de branche |
| 💰 **Coût** | le coût estimé de la conversation aux tarifs de l'API | comprendre ce qu'il veut dire |
| ⚡ **Cache** | si le cache est actif, et pour combien de temps | comprendre pourquoi c'est important |
| 🧠 **Contexte** | le remplissage de la fenêtre de contexte | le compacter (⟲ Compacter) |
| ⏳ **5 heures / 📅 7 jours** | tes limites d'usage et quand elles repartent à zéro | |
| 👾 **Agents** | une ligne par sous-agent au travail : ce qu'il fait, sur quel fichier, depuis quand, ses tokens | ouvrir sa fiche (mission, dossier, modèle, tokens, dernières actions) |
| 🎵 **Musique** (Windows) | ce qui joue dans Spotify, un navigateur (YouTube…), le Lecteur multimédia… | précédent, lecture / pause, suivant, volume, muet |

En plus : des widgets au choix (heure, date, durée de session, messages, outils lancés, tokens, coût par heure, fichiers modifiés, plugins actifs, skills actifs), **tes propres widgets** tirés d'une commande, et des **boutons raccourcis** vers les commandes de tes plugins.

### Tes sous-agents au travail

<p align="center">
  <img src="docs/agents.fr.png" width="640" alt="La barre compacte avec trois sous-agents au travail : chacun a son personnage en pixels, ce qu'il fait, sur quel fichier, son temps et ses tokens">
</p>

<p align="center">
  <img src="docs/agents.gif" width="400" alt="Les personnages en mouvement : écrire, lire, lancer une commande, aller sur le web, réfléchir, fini, et l'égaliseur de la musique">
</p>

Quand Claude lance des sous-agents, chacun apparaît sous la forme d'un petit personnage en pixels, avec ce qu'il utilise en main : clavier, loupe, globe, terminal. Quand il a fini, il s'endort avec un ✓ et quitte la barre une minute après. Pas de sous-agent, pas de place perdue.

Clique sur un nom pour voir sa mission et ses dernières actions. Clique sur **▾ 3 agents au travail** pour tout replier sur une ligne. Pour ne plus les voir : **Affichage → Agents** dans les réglages.

### Ta musique

Sous Windows, la barre montre le morceau en cours, d'où qu'il vienne : Spotify, un onglet YouTube, le Lecteur multimédia. Tu peux mettre en pause, passer au suivant, monter ou baisser le son. Aucun compte à connecter.

Trois choses à savoir :

- **« Suivant » sur YouTube :** pour Windows, une vidéo seule n'a pas de bouton « suivant ». La barre va donc à la fin, et la lecture automatique lance la suivante quelques secondes après. Il faut qu'elle soit activée. Un direct ne se passe pas.
- **Le volume :** **−** et **+** changent le lecteur, pas tout le PC. Dans un navigateur, ça vaut pour tous les onglets. Un clic sur le haut-parleur coupe le son.
- **Pour la masquer :** **Affichage → Musique** dans les réglages.

## Installation

```
claude plugin marketplace add AnarchyzR/statusband
claude plugin install statusband@statusband
```

Puis tape `/reload-plugins` (ou relance Claude Code).

### Mise à jour

statusband te prévient quand une nouvelle version est sortie : une **puce 🔔** apparaît dans la barre, et un bandeau en haut de la fenêtre de réglages. Clique sur **⬆ 1.x.y disponible · mettre à jour** : il installe la nouvelle version, vérifie le résultat (version et aucune erreur) et recharge les plugins. Si quelque chose ne va pas, la puce dit quoi, et te laisse réessayer.

Il regarde GitHub au plus toutes les 6 heures, et ne lit que des fichiers publics (rien n'est envoyé). Quand une version est sortie, la fenêtre de réglages montre ce qui change, tiré de sa section du CHANGELOG, avant que tu l'installes. Pour le couper : réglages, **Mises à jour : Non** ; **↻ Vérifier maintenant** vérifie tout de suite.

Sans la puce, la même chose à la main :

```
claude plugin marketplace update statusband
claude plugin update statusband@statusband
```

Puis `/reload-plugins`. Le [CHANGELOG](CHANGELOG.md) dit ce qui a changé.

**Il faut :** une version de Claude Code qui affiche l'interface des plugins. Je l'utilise sous Windows, avec Claude Code 2.1.346 et l'extension VS Code 2.1.357. Les tests tournent aussi sous Linux et macOS. Le compagnon s'affiche dans le panneau VS Code ou l'application de bureau (le terminal ne sait pas le dessiner).

## Tout se personnalise

Presque tout dans la barre se règle. Clique sur **⚙** à côté du compagnon, ou tape `/statusband` : chaque choix s'applique tout de suite et reste enregistré.

<table>
<tr>
<td width="40%"><img src="docs/settings.fr.png" alt="La fenêtre de réglages : ce que montre la barre d'abord, toutes les autres sections repliées"></td>
<td>

- **Mise en page :** 8 dispositions, chacune avec son aperçu. **Compacte** est celle par défaut dans VS Code : les puces, puis les jauges côte à côte.
- **Style :** 5 styles de puce, 9 styles de jauge, 12 palettes (dont une pour les daltoniens), longueur des jauges.
- **Compagnon :** 8 personnages ou ton propre `.svg`, 22 habits, la taille, des animations vivantes ou calmes, et une galerie de toutes les humeurs.
- **Affichage :** montrer ou masquer chaque puce et chaque jauge.
- **Widgets :** 12 fournis, plus toutes les commandes que tu veux.
- **Raccourcis :** épingler une commande de plugin en bouton.
- **Plugins et skills :** voir ce qui est vraiment actif, coupé ou en erreur, et qui l'a fait (voir plus bas).
- **Panneau Claude (VS Code) :** police, taille et fond de tout le panneau, avec copie de secours et retour en un clic. Marche avec VS Code, Insiders, VSCodium, Cursor et Windsurf (le premier trouvé). Les couleurs du fond sont celles de VS Code (`workbench.colorCustomizations`) : elles changent la barre latérale et les champs de tout l'éditeur, pas seulement le panneau Claude.
- **Langue :** English ou Français. Par défaut, suit le réglage `language` de Claude Code.

</td>
</tr>
</table>

### Plugins et skills : ce qui est vraiment actif

<p align="center">
  <img src="docs/plugins-skills.fr.png" alt="Les cartes Plugins et Skills : chaque plugin avec son auteur et son état, chaque skill avec son auteur et son mode">
</p>

- **Les plugins** viennent de `claude plugin list --json`, la liste de Claude Code lui-même. Chacun affiche **Actif**, **Coupé**, **En erreur** ou **À configurer**, la raison donnée par Claude Code (manifeste corrompu, option pas encore renseignée...), et **qui l'a fait** (`par <auteur>`, lu dans son `plugin.json`). Un plugin exigé par ton organisation ou synchronisé depuis claude.ai n'a pas de bouton. Si ton réglage dit « coupé » mais qu'un projet ou ton organisation l'active, la carte le dit.
- **Les skills** sont lus sur le disque : perso (`~/.claude/skills`), projet, plugins et synchronisés depuis claude.ai. Chacun affiche son auteur et son mode, lu dans l'en-tête du `SKILL.md` : **toi seul** (`disable-model-invocation`) ou **Claude seul** (`user-invocable: false`).
- Tu peux couper ou réactiver un skill perso ou de projet. **Un skill de plugin se coupe avec son plugin** : Claude Code ignore `skillOverrides` pour les skills de plugin, donc la carte n'y met pas de bouton plutôt que d'afficher un faux état.
- Si `claude` ne peut pas être lancé, les cartes se replient sur ton `settings.json` et en disent moins, mais n'affichent jamais un faux état.

### Styles

<p align="center">
  <img src="docs/styles.png" alt="Les 5 styles de puce, les 9 styles de jauge et les 12 palettes">
</p>

### Mises en page

<p align="center">
  <img src="docs/layouts.png" alt="Les huit mises en page">
</p>

### Widgets

<p align="center">
  <img src="docs/widgets.png" alt="Widgets : heure, date, messages, outils, dernier tour, et deux maison (dernier commit, version de Node)">
</p>

## Les compagnons

<p align="center">
  <img src="docs/companions.png" alt="Cube, Minou, Bip, Fantôme, Rainette, Panda, Gloop et Renard">
</p>

### Les habiller

La **garde-robe** compte 22 habits en quatre emplacements : tête (casquette, bonnet, casque audio, nœud, fleurs, béret), yeux (lunettes rondes, carrées, de soleil, en cœur, monocle), visage (taches de rousseur, joues roses, rouge à lèvres, cils, grain de beauté, moustache, barbe ; ils se cumulent) et cou (nœud papillon, cravate, écharpe, perles).

<p align="center">
  <img src="docs/wardrobe.png" alt="Huit compagnons habillés de tenues différentes">
</p>

---

# Ajouter tes propres choses

## 1. Un widget : une commande dont le résultat s'affiche dans la barre

1. `/statusband` → carte **Widgets** → **📂 Choisir le fichier…** (le fichier est créé avec deux exemples s'il n'existe pas ;
   par défaut `~/.claude/statusband/widgets.json`).
2. **✏ Modifier** pour l'ouvrir, ajoute ton widget, enregistre.
3. Reviens dans la carte Widgets, section **Les tiens**, et clique **Ajouter** à côté de ton widget.

```json
[
  { "id": "commit", "icon": "🔖", "label": "Dernier commit", "run": ["git", "log", "-1", "--format=%s"] },
  { "id": "node", "icon": "🟩", "label": "Node", "run": ["node", "--version"] },
  { "id": "disque", "icon": "💾", "label": "Disque", "run": ["powershell", "-NoProfile", "-Command", "'{0:N0} Go libres' -f ((Get-PSDrive C).Free/1GB)"] }
]
```

| Champ | Rôle |
|---|---|
| `id` | nom unique du widget |
| `icon` | un emoji (facultatif) |
| `label` | nom affiché (facultatif) |
| `run` | le programme puis ses arguments, **un par case** |

- `run` n'est pas une ligne de terminal : pas de `|`, `&&` ni `>`. Pour cela, passe par un interpréteur :
  `["powershell", "-NoProfile", "-Command", "…"]` sous Windows, `["sh", "-c", "…"]` ailleurs.
- La commande part du dossier du projet, au début de la session et après chaque réponse.
- 5 secondes maximum, 12 widgets maximum, seule la première ligne s'affiche (40 caractères). Un échec s'affiche avec ⚠.

> ⚠️ **Un fichier de widgets, c'est du code qui s'exécute sur ta machine.** N'ajoute jamais un widget dont tu ne comprends
> pas la commande, surtout venu d'un fichier trouvé en ligne ou dans un dépôt. Seuls les widgets que tu as ajoutés à la barre
> sont lancés. Si tu modifies plus tard la commande d'un widget déjà ajouté, la nouvelle s'exécute sans redemander.

## 2. Un compagnon : un fichier .svg

`/statusband` → carte **Compagnon** → **＋ Ajouter des .svg…**, ou **📂 Changer de dossier…** pour utiliser ton propre dossier
(par défaut `~/.claude/statusband/avatars`). Sous Linux, il faut `zenity` ou `kdialog` ; sans eux, copie les fichiers dans le dossier.

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <circle cx="12" cy="12" r="11" fill="#f472b6"/>
  <circle cx="8" cy="10" r="2" fill="#fff"/>
  <circle cx="16" cy="10" r="2" fill="#fff"/>
  <path d="M7 16 q5 4 10 0" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round"/>
</svg>
```

Un dessin carré avec un `viewBox` rend le mieux. Les rebonds, bulles et accessoires de travail sont ajoutés automatiquement.
Les scripts, gestionnaires `on…`, `foreignObject` et liens vers l'extérieur sont retirés.

### Habiller un avatar perso

Les habits de la garde-robe sont dessinés pour les personnages intégrés. Pour qu'ils tombent juste sur
ton dessin, indique sur la balise `<svg>` où se trouvent la tête, les yeux, le visage et le cou, **dans les coordonnées
de ton propre dessin** (celles de ton `viewBox`) :

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"
     data-tete="50 8"
     data-yeux="50 22 0.55"
     data-visage="50 28 0.55"
     data-cou="50 42 0.6">
  <circle cx="50" cy="25" r="18" fill="#fcd34d"/>           <!-- la tête -->
  <circle cx="43" cy="22" r="2.5"/><circle cx="57" cy="22" r="2.5"/>
  <rect x="38" y="44" width="24" height="40" rx="6" fill="#60a5fa"/>
</svg>
```

| Repère | Où le mettre | Ce qui s'y pose |
|---|---|---|
| `data-tete` | le haut du crâne, au milieu | casquette, bonnet, casque, nœud, fleurs, béret |
| `data-yeux` | entre les deux yeux | lunettes, monocle |
| `data-visage` | sous le nez, au-dessus de la bouche | taches de rousseur, joues, cils, moustache, barbe |
| `data-cou` | sous le menton | nœud papillon, cravate, écharpe, perles |

Chaque repère, c'est `x y`, et un 3e nombre facultatif pour la taille de l'habit : `1` = taille normale (prévue pour une
tête d'environ 70 % de la largeur de l'image), `0.5` = moitié. Un repère absent garde la place par défaut. Le rouge à lèvres
ne colore que la bouche des personnages intégrés.

## 3. Un raccourci : une commande de tes plugins

`/statusband` → carte **Raccourcis** → **Épingler**. La commande devient un bouton dans la barre et part sans argument.

## 4. Pour les développeurs : modifier le plugin

| Tu veux ajouter | Où | Quoi |
|---|---|---|
| des couleurs de jauge | `hooks/band/logic.ts`, `PALETTES` | `lave: { label: 'Lave', ok: '#fde047', warn: '#f97316', crit: '#dc2626', empty: '#44403c' },` |
| un style de jauge | `hooks/band/previews.ts`, `BAR_STYLES` | `['triangles', 'Triangles', '▲'],` |
| un compagnon intégré | `hooks/band/avatar.ts`, `CHARS` et le type `Avatar` | une forme SVG dans un cadre 96×96 |
| un habit | `hooks/band/wardrobe.ts`, `WARDROBE` | `{ id: 'tiare', slot: 'tete', label: 'Tiare', svg: '<path …/>' }` (cadre 96×96, repères dans `ANCHORS`) |
| un texte | `hooks/band/i18n.ts`, `EN` | le texte français sert de clé, sa traduction anglaise de valeur |

Chaque texte affiché a besoin de sa traduction anglaise dans `i18n.ts` : les tests listent ceux qui en manquent.

Un widget intégré se déclare à deux endroits de `hooks/band/register.tsx` :

```tsx
// 1. dans la barre, à côté de widgets.has('clock')
if (widgets.has('an')) items.push(row('an', '📅', 'Année', <Text bold>{new Date(now).getFullYear()}</Text>))

// 2. dans la fenêtre de réglages, à côté des autres widgetRow(...)
{widgetRow('an', '📅', 'Année', 'l’année en cours')}
```

Un plugin à plusieurs niveaux (comme ponytail ou Caveman) demande son propre réglage : une puce `row(...)`, un bouton
`iconPick(...)` qui ouvre un menu `choices(...)`, et `$.command.run({ command, args })` pour appliquer le choix.
Cherche `ponytailmenu` dans `register.tsx` : c'est le modèle à copier.

Après une modification :
```
claude plugin validate .
claude plugin test .
node --test tests/logic.check.ts
```

Les contributions sont bienvenues : ouvre une issue ou une pull request.

---

## Ce que le plugin lit, écrit et lance

**Réseau** : seulement `raw.githubusercontent.com` : le `plugin.json` du dépôt, pour savoir si une nouvelle version est sortie, puis son `CHANGELOG.md` quand c'est le cas, pour montrer ce qui change. Rien n'est envoyé. statusband ne lit jamais ta connexion ni ton jeton Claude : tout vient de l'API des plugins de Claude Code. Au plus toutes les 6 heures ; à couper dans les réglages (Mises à jour : Non). Une commande de widget, elle, peut utiliser le réseau.

**Lit** : la liste des sous-agents donnée par Claude Code (avec le fichier, la commande ou la recherche de leurs dernières actions, montrés dans la barre, gardés en mémoire seulement), le morceau en cours (titre, artiste, lecteur) donné par Windows, en mémoire seulement, `~/.claude/settings.json`, `.ponytail-active`, le fichier de widgets, le dossier des avatars, le `settings.json` de VS Code,
et l'usage de la session fourni par Claude Code. Quand la fenêtre de réglages est ouverte : le `plugin.json` de chaque plugin (nom, auteur) et l'en-tête du `SKILL.md` de chaque skill (2 000 premiers caractères).

**Écrit** :

| Fichier | Quand |
|---|---|
| `~/.claude/settings.json` (plugins actifs, skills perso et de projet, advisor au démarrage) | sur un clic ; copie `.bak-statusband` faite la première fois |
| `settings.json` de VS Code (police, taille, fond) | sur un clic ; copie `.bak-statusband` ; un fichier avec commentaires est refusé |
| `~/.claude/statusband/usage.json` (modèle et limites 5 h / 7 j, aucun token) | au début de session et après chaque tour, pour que d'autres outils (statusline, scripts) puissent le lire |
| fichier de widgets (exemple) | sur un clic, s'il n'existe pas |
| dossier des avatars (copie de tes .svg ; un fichier du même nom est remplacé) | sur un clic |

**Lance** :

| Programme | Quand |
|---|---|
| `git status` (avec `core.fsmonitor` désactivé) | automatiquement |
| `powershell` (Windows), un seul gardé ouvert pour lire le morceau en cours et lui passer tes clics | tant que la barre est affichée, sauf si Musique est masquée |
| les commandes des widgets que tu as ajoutés | automatiquement |
| `claude plugin list --json` | quand la fenêtre de réglages est ouverte (8 s max, résultat gardé 30 s) |
| `claude plugin marketplace update` et `claude plugin update` | sur un clic de la puce de mise à jour |
| `git for-each-ref`, `git switch` | sur un clic dans le menu des branches |
| fenêtres de choix : `powershell` (Windows), `zenity` ou `kdialog` (Linux), `osascript` (macOS) | sur un clic |
| `code`, sinon le Bloc-notes / `xdg-open` / `open` | sur un clic |
| `uname` | hors Windows, pour reconnaître macOS |

**Envoie dans la conversation** : les commandes sur lesquelles tu cliques (`/model`, `/effort`, `/advisor`, raccourcis…).
« Caveman Off » envoie le message `normal answers`, qui compte comme un tour.

## Limites connues
- Musique : Windows seulement pour l'instant. Dans un navigateur, la barre donne le nom du navigateur, pas celui du site. VLC a besoin d'une extension pour dire à Windows ce qu'il joue ([vlc-win10smtc](https://github.com/spmn/vlc-win10smtc)).
- Pas de compagnon dans le terminal (pas de SVG).
- Dans le panneau, on ne peut pas cliquer sur une image, et il n'y a pas de curseur à faire glisser.
- Fenêtres de choix sous Linux : il faut `zenity` ou `kdialog` et un écran ; sinon (ou sur un serveur distant), la barre dit dans quel dossier copier tes fichiers.
- VS Code à distance (Remote-SSH, WSL, conteneur) : le plugin tourne sur la machine distante, où le `settings.json` de VS Code n'est pas ; la barre le dit au lieu de modifier un fichier sans effet.
- Avec plusieurs éditeurs de la famille VS Code installés, le premier trouvé est utilisé (VS Code, Insiders, VSCodium, Cursor, Windsurf).
- Un skill de plugin ne se coupe pas seul : seulement avec son plugin (limite de Claude Code).
- L'état des plugins demande que la commande `claude` soit lançable ; sinon les cartes n'utilisent que `settings.json`.
- Utilise l'API de mods de Claude Code, qui peut évoluer.

## Licence

[MIT](LICENSE) : libre de l'utiliser, le modifier et le partager, y compris dans tes propres projets. Créé par **AnarchyzR**.
