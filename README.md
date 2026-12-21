# Launcher Anno Craft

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

## Préparer une publication

```powershell
$env:CHRONIQUES_RELEASE_BASE_URL = "https://github.com/GeorgesEdwards/chroniques-rp-launcher/releases/download/v2.0.0"
npm.cmd run release:manifest
```

Publier ensemble :

- `Chroniques-RP-Launcher-Setup-2.0.0.exe`
- `Chroniques-RP-Launcher-Setup-2.0.0.exe.blockmap`
- `Chroniques-RP-0.9.2.mrpack`
- `channel.json`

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

Pour une publication `2.0.1`, mettez a jour `package.json` et `src/config.js`,
puis lancez le workflow avec le tag `v2.0.1`. Une version non signee ou dont les
empreintes ne correspondent pas est automatiquement refusee.

Voir [SECURITY.md](SECURITY.md) pour la procedure de verification joueur.

Les versions suivantes du launcher et du modpack seront ensuite détectées automatiquement.
