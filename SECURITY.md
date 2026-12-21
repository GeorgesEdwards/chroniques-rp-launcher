# Securite des publications Chroniques RP

Chaque nouvelle version Windows doit etre publiee par le workflow
`Publication Windows securisee`. Le workflow s'arrete automatiquement si un
controle echoue.

Il effectue les controles suivants :

- installation reproductible avec `npm ci` ;
- audit des dependances de production ;
- tests automatises du launcher ;
- signature Authenticode de l'application et de l'installateur avec Microsoft
  Artifact Signing ;
- horodatage RFC 3161 de la signature ;
- verification de la signature apres construction ;
- verification SHA-256 de l'installateur et du modpack ;
- publication d'un fichier `SHA256SUMS.txt` ;
- generation d'un SBOM CycloneDX ;
- attestation GitHub de la provenance des artefacts ;
- creation de la publication uniquement apres la reussite de tous les controles.

## Exception de publication pour la version 2.0.6

La version communautaire Windows v2.0.6 est distribuee sans signature
Authenticode. Windows peut indiquer un editeur inconnu. Cette exception
necessite l'option explicite community_206 et le tag v2.0.6. Les tests,
l'audit, les empreintes, le SBOM et l'attestation GitHub restent obligatoires.
La signature Microsoft reste requise par defaut et pour les autres versions.

## Verification manuelle sous Windows pour les versions signees

Apres telechargement, ouvrez les proprietes de l'installateur puis l'onglet
**Signatures numeriques**. La signature doit etre valide et l'editeur doit
correspondre a l'identite verifiee de Chroniques RP.

L'empreinte peut aussi etre verifiee avec :

```powershell
Get-FileHash -Algorithm SHA256 .\Chroniques-RP-Launcher-Setup-x.y.z.exe
Get-AuthenticodeSignature .\Chroniques-RP-Launcher-Setup-x.y.z.exe
```

Comparez l'empreinte avec `SHA256SUMS.txt` joint a la meme publication.

## Prerequis de publication

Le depot GitHub doit posseder un environnement protege `production-signing`,
une connexion Azure OIDC et un profil Public Trust Microsoft Artifact Signing.
Les variables et secrets requis sont documentes dans le README.
