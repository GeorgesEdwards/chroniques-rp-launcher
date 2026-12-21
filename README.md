# Launcher Anno Craft

[Télécharger pour Windows](https://georgesedwards.github.io/chroniques-rp-launcher/) · [Détails de la version 2.0.6 et empreintes](https://github.com/GeorgesEdwards/chroniques-rp-launcher/releases/tag/v2.0.6)

Launcher Windows français pour le serveur `83.143.117.57:20192`.

## Parcours joueur

1. Installer Anno Craft ou cliquer sur **Mettre à jour** dans le launcher existant.
2. À la première ouverture de la version 2.0.6, choisir la RAM et cliquer sur **Enregistrer**.
3. Si nécessaire, connecter le compte Microsoft qui possède Minecraft Java.
4. Cliquer sur **Jouer maintenant**.

Le bouton **RAM** de l’accueil permet de modifier ce choix pour le prochain lancement du jeu.
Il règle le maximum de mémoire Java par pas de 1 Go, avec un minimum de 8 Go.
Le plafond laisse environ 4 Go au système lorsque la machine le permet.
Jusqu’à 12 Go de RAM détectés, seule la valeur de 8 Go est proposée.
Le choix est enregistré dans le fichier local `game/memory.json` du launcher.
Une ancienne allocation compatible est proposée à la première ouverture.
La fenêtre revient si la valeur enregistrée devient invalide.

Le launcher :

- se met à jour depuis la publication HTTPS officielle ;
- télécharge et vérifie automatiquement le modpack ;
- installe son moteur de jeu isolé sans demander Modrinth ;
- crée l'instance Minecraft 1.21.1 / NeoForge 21.1.268 ;
- installe Java si le moteur de jeu le demande ;
- synchronise les mods, les règles communes, les textures et les shaders ;
- lance le jeu puis rejoint directement Chroniques RP ;
- ne demande, ne lit et ne stocke aucun mot de passe Microsoft.

Le moteur embarqué est téléchargé depuis la publication officielle de
[Prism Launcher](https://github.com/PrismLauncher/PrismLauncher) et reste isolé dans les données de Chroniques RP.

## Préférences des joueurs depuis la version 2.0.5

Chaque installation garde sa langue, ses touches, ses packs actifs, son mode
d’affichage, sa liste de serveurs et ses réglages de shaders. Le pack fournit
les réglages par défaut uniquement si le fichier manque. Les options de la
fenêtre et de mémoire de l’instance restent propres à chaque poste.

Les fichiers de jeu partagés restent synchronisés, notamment les mods, les
schématiques WorldEdit, `config/fallingtree.json` et
`config/everycomp-hazardous.toml`. Pour déployer une nouvelle règle de jeu
commune dans `config/`, la déclarer dans `isPlayerSetting` et ajouter un test.
Les anciens packs graphiques sont conservés pour les joueurs qui les ont
sélectionnés. Les fichiers d’options ne doivent pas être retirés du modpack
pour migrer les anciens launchers, car ceux-ci supprimeraient les copies locales.

## Construire

```powershell
npm.cmd install
npm.cmd test
npm.cmd run dist
```

## Vérifier localement les fichiers de publication

```powershell
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
$env:CHRONIQUES_RELEASE_BASE_URL = "https://github.com/GeorgesEdwards/chroniques-rp-launcher/releases/download/v$version"
npm.cmd run release:manifest
npm.cmd run release:checksums
./scripts/verify-release.ps1
```

Le canal `releases/latest/download/channel.json` indique les versions du launcher
et du modpack. Les publications du pack seul conservent les informations de
l’installateur déjà publié. Vérifiez également les deux liens de la page
`index.html` après la publication d’un nouvel installateur.

## Publication securisee et signature Windows

Les publications destinees aux joueurs doivent etre lancees uniquement depuis
le workflow GitHub Actions **Publication Windows securisee**. Il signe
l'application et l'installateur avec Microsoft Artifact Signing, controle les
signatures, genere les empreintes SHA-256, un SBOM CycloneDX et une attestation
de provenance GitHub avant de creer la publication.

Configuration requise dans GitHub :

- environnement protege : `production-signing` ;
- secrets : `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` ;
- variables : `AZURE_ARTIFACT_SIGNING_ENDPOINT`,
  `AZURE_ARTIFACT_SIGNING_ACCOUNT`, `AZURE_ARTIFACT_SIGNING_PROFILE`.

Le compte Azure doit utiliser un profil **Public Trust** et l'identite OIDC doit
avoir le role **Artifact Signing Certificate Profile Signer**. Aucun certificat
ni secret de signature ne doit etre ajoute aux sources.

Pour une publication, mettez à jour `package.json`, `package-lock.json` et
`src/config.js`, puis lancez le workflow avec le tag correspondant.
La version communautaire 2.0.6 bénéficie d’une exception pour la signature Windows.
Elle conserve les contrôles d’intégrité et l’attestation de provenance GitHub.

Voir [SECURITY.md](SECURITY.md) pour la procedure de verification joueur.

Les versions suivantes du launcher et du modpack seront ensuite détectées automatiquement.
