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
  <img src="docs/band.png" width="720" alt="La barre dans VS Code : modèle, conseiller, permissions, projet et branche, coût, activité, jauges de contexte et d'usage, compagnon endormi">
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

En plus : des widgets au choix (heure, date, durée de session, messages, outils lancés, tokens, coût par heure, fichiers modifiés, plugins actifs), **tes propres widgets** tirés d'une commande, et des **boutons raccourcis** vers les commandes de tes plugins.

## Installation

```
claude plugin marketplace add AnarchyzR/statusband
claude plugin install statusband@statusband
```

Puis tape `/reload-plugins` (ou relance Claude Code).

**Il faut :** une version de Claude Code qui affiche l'interface des plugins. Testé avec Claude Code 2.1.319 et l'extension VS Code 2.1.337, sous Windows. Le compagnon s'affiche dans le panneau VS Code ou l'application de bureau (le terminal ne sait pas le dessiner).

## Tout se personnalise

Presque tout dans la barre se règle. Clic sur **⚙** sous le compagnon, ou `/statusband` : chaque choix s'applique tout de suite et reste enregistré.

<table>
<tr>
<td width="40%"><img src="docs/settings.png" alt="La fenêtre de réglages, avec l'aperçu de chaque mise en page"></td>
<td>

- **Mise en page :** 7 dispositions, chacune avec son aperçu.
- **Style :** 5 styles de puce, 9 styles de jauge, 12 palettes (dont une pour les daltoniens), longueur des jauges.
- **Compagnon :** 8 personnages ou ton propre `.svg`, 22 habits, la taille, des animations vivantes ou calmes, et une galerie de toutes les humeurs.
- **Affichage :** montrer ou masquer chaque puce et chaque jauge.
- **Widgets :** 11 fournis, plus toutes les commandes que tu veux.
- **Raccourcis et plugins :** épingler une commande de plugin en bouton, activer ou couper des plugins.
- **Panneau Claude (VS Code) :** police, taille et fond de tout le panneau, avec copie de secours et retour en un clic.
- **Langue :** English ou Français. Par défaut, suit le réglage `language` de Claude Code.

</td>
</tr>
</table>

### Styles

<p align="center">
  <img src="docs/styles.png" alt="Les 5 styles de puce, les 9 styles de jauge et les 12 palettes">
</p>

### Mises en page

<p align="center">
  <img src="docs/layouts.png" alt="Les sept mises en page">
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
(par défaut `~/.claude/statusband/avatars`). Ces deux fenêtres sont pour Windows ; ailleurs, copie les fichiers dans le dossier.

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
node --test hooks/band/logic.check.ts
```

Les contributions sont bienvenues : ouvre une issue ou une pull request.

---

## Ce que le plugin lit, écrit et lance

**Réseau** : le plugin n'en fait aucun (une commande de widget, elle, peut le faire).

**Lit** : `~/.claude/settings.json`, `.ponytail-active`, le fichier de widgets, le dossier des avatars, le `settings.json` de VS Code,
et l'usage de la session fourni par Claude Code.

**Écrit** :

| Fichier | Quand |
|---|---|
| `~/.claude/settings.json` (plugins actifs, advisor au démarrage) | sur un clic ; copie `.bak-statusband` faite la première fois |
| `settings.json` de VS Code (police, taille, fond) | sur un clic ; copie `.bak-statusband` ; un fichier avec commentaires est refusé |
| fichier de widgets (exemple) | sur un clic, s'il n'existe pas |
| dossier des avatars (copie de tes .svg ; un fichier du même nom est remplacé) | sur un clic |

**Lance** :

| Programme | Quand |
|---|---|
| `git status` (avec `core.fsmonitor` désactivé) | automatiquement |
| les commandes des widgets que tu as ajoutés | automatiquement |
| `git for-each-ref`, `git switch` | sur un clic dans le menu des branches |
| `powershell` (fenêtres de choix), `code` ou le Bloc-notes | sur un clic |
| `uname` | hors Windows, pour reconnaître macOS |

**Envoie dans la conversation** : les commandes sur lesquelles tu cliques (`/model`, `/effort`, `/advisor`, raccourcis…).
« Caveman Off » envoie le message `normal answers`, qui compte comme un tour.

## Limites connues
- Pas de compagnon dans le terminal (pas de SVG).
- Dans le panneau, on ne peut pas cliquer sur une image, et il n'y a pas de curseur à faire glisser.
- Fenêtres de choix de fichiers : Windows seulement. Le plugin n'a été utilisé que sous Windows.
- Seulement VS Code stable (`Code/User/settings.json`) ; Insiders et Cursor non gérés.
- Utilise l'API de mods de Claude Code, qui peut évoluer.

## Licence

[MIT](LICENSE) : libre de l'utiliser, le modifier et le partager, y compris dans tes propres projets. Créé par **AnarchyzR**.
