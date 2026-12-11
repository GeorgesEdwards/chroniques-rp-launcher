# Launcher Chroniques RP

Launcher Windows français pour le serveur `83.143.117.57:20192`.

## Parcours joueur

1. Installer Chroniques RP une seule fois.
2. À la première ouverture, connecter le compte Microsoft qui possède Minecraft Java.
3. Cliquer sur **Jouer maintenant**.

Le launcher :

- se met à jour depuis la publication HTTPS officielle ;
- télécharge et vérifie automatiquement le modpack ;
- installe son moteur de jeu isolé sans demander Modrinth ;
- crée l'instance Minecraft 1.21.1 / NeoForge 21.1.268 ;
- installe Java si le moteur de jeu le demande ;
- synchronise les mods, configurations, textures et shaders ;
- lance le jeu puis rejoint directement Chroniques RP ;
- ne demande, ne lit et ne stocke aucun mot de passe Microsoft.

Le moteur embarqué est téléchargé depuis la publication officielle de
[Prism Launcher](https://github.com/PrismLauncher/PrismLauncher) et reste isolé dans les données de Chroniques RP.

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
- `Chroniques-RP-0.9.1.mrpack`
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
