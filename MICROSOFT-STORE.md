# Publication Microsoft Store

La version Store est construite avec :

```powershell
npm.cmd run dist:store
```

Le paquet de préparation utilise actuellement une identité provisoire. Avant
la soumission, remplacer impérativement dans `package.json` :

- `build.appx.identityName` par **Package/Identity/Name** fourni par Partner Center ;
- `build.appx.publisher` par **Package/Identity/Publisher** fourni par Partner Center ;
- si nécessaire, `build.appx.publisherDisplayName` par le nom public validé.

Ces valeurs se trouvent dans Partner Center après la réservation du nom de
l’application, dans la page d’identité du produit. Le paquet final ne doit pas
être construit avec les valeurs provisoires.

Dans une installation Microsoft Store, les mises à jour de l’application sont
gérées par Microsoft. Les mises à jour du modpack restent gérées par le
launcher.
