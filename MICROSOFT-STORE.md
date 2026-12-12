# Publication Microsoft Store

Le produit Microsoft Store réservé est **Fiefs et Serments - Launcher**.

- Store ID : `9P3SMSCVCZHK`
- Package/Identity/Name : `AltesseGeorges.FiefsetSerments-Launcher`
- Package/Identity/Publisher : `CN=6D770A65-2280-4127-8075-E92658179269`
- PublisherDisplayName : `Altesse Georges`

La version Store est construite avec :

```powershell
npm.cmd run dist:store
```

Le paquet produit est `dist/Fiefs-et-Serments-Store-2.0.0-x64.appx`. Son
manifeste doit conserver strictement l'identité ci-dessus lors de chaque
nouvelle version.

Le paquet APPX destiné au Store n'est pas signé localement : Microsoft le
signe après sa validation. Une fois l'application publiée, Windows reconnaît
alors Microsoft comme source de confiance et les mises à jour de l'application
sont distribuées par le Store.

Les mises à jour du modpack restent gérées automatiquement par le launcher.
