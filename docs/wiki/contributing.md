[Skyfin guide](README.md)

# Contributing

## Translating

Would you like to see Skyfin in your language? Your help is very welcome, and you do not need to be a programmer. All texts are in a single file: [`en.json`](../../src/Jellyfin.Plugin.Skyfin/Web/lang/en.json).

1. Download [`en.json`](../../src/Jellyfin.Plugin.Skyfin/Web/lang/en.json) and rename the copy to the two-letter code of your language, for example `fr.json` for French or `es.json` for Spanish.
2. Translate only the text on the **right** side of each line. The German text on the left is the key and must stay exactly as it is:
   ```json
   "Weiterschauen": "Continue watching",
   ```
   becomes
   ```json
   "Weiterschauen": "Continuer à regarder",
   ```
3. Keep placeholders such as `{0}` and `{1}`. Skyfin replaces them with titles or numbers.
4. Send in the file: either as a pull request into `src/Jellyfin.Plugin.Skyfin/Web/lang/`, or attach it to a [new issue](https://github.com/Darkdevil2385/Skyfin/issues/new) (zipped, if GitHub does not accept it directly).

It does not have to be complete. Simply leave anything you are unsure about in English. The file has three parts: `ui` is the interface everyone sees and the best place to start, `admin` is the settings page in the dashboard, and `genres` contains the genre names.

With the next version, the new language appears in the selection by itself. Corrections to the existing English texts are welcome too.

<sub>To see your translation right away, put the file into the folder above and run `node test/mock-server.js`. Then open `http://localhost:8097` and choose the language under "Customize Skyfin".</sub>

## Building Skyfin yourself

Requires the .NET SDK 10 and PowerShell.

```powershell
./build.ps1 -Version <version>
```

The package ends up in `dist`. The TV app is in the folder `android`. It needs JDK 17 or later and the Android SDK, and is built with Gradle (`gradle assembleNeuRelease`). Without the project's signing key you get an app with your own test key, which cannot be installed over the published one.

To develop without your own server, there is a test server with made-up titles:

```powershell
node test/mock-server.js
```

The test server runs at `http://localhost:8097`. With `node test/dev-proxy.js http://<server>:8096` you can try Skyfin on a real server without installing anything there. The images of the README are created by `python tools/bilder.py` (German) and `python tools/bilder.py en` (English), those of the guide by `node tools/wiki-bilder.js`. Comments in the source code are in German.

---

[Overview](README.md)
