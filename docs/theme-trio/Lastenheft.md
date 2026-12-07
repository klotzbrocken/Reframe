# Lastenheft · Drei Browseroberflächen für Reframe

**Stand 7. Dezember 2026 · Reframe 1.18.0 · Umsetzung und Abnahme**

Eine Person soll dieselbe Webseite nacheinander in drei wiedererkennbaren Browsern erleben können. Bei Google Chrome 1.0 gehört der Tab in den Fensterkopf. Bei Konqueror gehört der Navigationsbaum neben das Dokument. Bei Opera 9.2 beginnt ein neuer Tab mit neun persönlichen Zielen. Diese drei Handlungen bestimmen die Gestaltung und die Abnahme.

| Lieferung | Zeitraum und gewählte Variante | Theme-Paket |
|---|---|---|
| Google Chrome 1.0 | Erste stabile Windows-Ausgabe, Dezember 2008. XP ist die gewählte Rahmenvariante. | [chrome1](../../src/renderer/public/themes/chrome1/manifest.json) |
| Konqueror unter KDE 2.0 | Unix-Desktop zur KDE-2.0-Veröffentlichung im Oktober 2000, Browseransicht | [konqueror20](../../src/renderer/public/themes/konqueror20/manifest.json) |
| Opera 9.2 | Desktopbrowser der Speed-Dial-Generation, April 2007. Windows XP mit heller Oberfläche. | [opera92](../../src/renderer/public/themes/opera92/manifest.json) |

## Auftrag und Einsatz

Die Themes richten sich an Reframe-Nutzer, die historische Browser im Alltag ausprobieren oder denselben Inhalt in verschiedenen Epochen demonstrieren. Theme-Autoren erhalten pro Browser ein editierbares Paket aus Manifest, CSS und Vektorgrafiken. Für die Produktabnahme dienen lokale Seiten, damit wechselnde Webseiten das Ergebnis nicht verfälschen.

**Muss** bezeichnet die Kernlieferung. **Soll** bezeichnet zusätzliche Qualitätsziele für die Freigabe. **Kann** bezeichnet spätere Erweiterungen. Die Laufzeit bleibt Chromium. Der Auftrag umfasst Browserrahmen, Bedienelemente, lokale Sonderseiten, Anwendungssymbole, Vorschauen und die Integration in den Reframe-Katalog. Historische Rendering-Engines, ein Unix-Dateimanager, Operas Mailclient und Kontensynchronisation liegen außerhalb des Umfangs.

## Google Chrome 1.0

![Reframe mit Chrome-Fensterkopf und lokaler Neuer-Tab-Seite](chrome1.png)

**Nutzungsszenario.** Eine Person öffnet mit dem Plus einen Tab, wählt eine zuletzt besuchte Seite und setzt über den Stern ein Lesezeichen. Der Fensterkopf hat genau eine Tabzeile. Die Fläche zwischen Tabs und Fensterknöpfen bleibt zum Ziehen des Fensters frei.

| Teil | Sollbild und Verhalten |
|---|---|
| Kopf | 34 CSS-Pixel hoher blauer Verlauf. Aktiver Tab hell, Hintergrundtabs blaugrau, rechts die drei Fensterfunktionen. Der ausgewählte Tab schließt optisch an die Navigation an. |
| Navigation | Zurück, Vorwärts, Neu laden, Stern, gemeinsames Adress-/Suchfeld, Werkzeugschlüssel. Während des Ladens wechselt Neu laden zu Stopp. Der Stern speichert die aktuelle Seite. Der Schlüssel öffnet Reframes Einstellungen. |
| Neuer Tab | Bis zu neun zuletzt besuchte Ziele mit Titel und Host sowie bis zu neun Lesezeichen aus dem lokalen Profil. Verständlicher Leerzustand beim ersten Start. Die interne Seitenadresse bleibt im eigenen Neuer-Tab-Feld ausgeblendet. |
| Material | Hellblauer Rahmen, weiße Eingabefläche, schmale blaugraue Kontur. Grundfläche `#b3cced`, Kante `#436a99`, Akzent `#2864a6`. Emblem und Werkzeugschlüssel sind eigenständige Vektorzeichnungen. |
| Reframe-Anpassung | Die vorhandene Chronik enthält eine Besuchsreihenfolge. Deshalb heißt der Abschnitt „Recently visited“. Für eine spätere Rangfolge nach Häufigkeit braucht Reframe Besuchszähler. Ein schmaler unterer Rand hält die Reframe-Steuerung erreichbar. |

Den historischen Bezug für die oberste Tabzeile liefert das Chromium-Team selbst. Die stabile Ausgabe folgt im Dezember. Die Farbwerte und Maße oben sind Festlegungen dieser Rekonstruktion. [Chromiums Designbegründung](https://blog.chromium.org/2008/10/) · [Googles Mitteilung vom 11. Dezember 2008](https://googleblog.blogspot.com/2008/12/google-chrome-beta.html?hl=en_GB)

## Konqueror unter KDE 2.0

![Reframe mit KDE-Fensterrahmen, Navigationsbaum und Konqueror-Infoseite](konqueror20.png)

**Nutzungsszenario.** Eine Person öffnet links den Lesezeichenast, wählt ein Ziel und blendet den Baum aus, um dem Dokument mehr Platz zu geben. Über die Werkzeugleiste lässt er sich wieder öffnen. Das Chromium-Dokument bewegt sich mit der Panelkante.

| Teil | Sollbild und Verhalten |
|---|---|
| Fensterrahmen | 23 CSS-Pixel hohe, von Dunkelblau nach Stahlblau verlaufende Titelleiste. Darunter Menü, Werkzeugleiste und eine eigene Zeile „Location:“. Direkte Menüzugänge für Ort, Bearbeiten, Ansicht, Navigation, Lesezeichen, Einstellungen, Fenster und Hilfe. |
| Werkzeuge | Grüne Richtungspfeile, Haus, Neu laden, rotes Stoppzeichen, Drucker und Panelknopf. Gesperrte Aktionen werden entsättigt. Im Browserprofil entfällt der Tabstreifen. Das Fenstermenü erschließt die offenen Reframe-Tabs. |
| Seitenpanel | Zwei unabhängig aufklappbare Äste für Lesezeichen und Verlauf. Lokale Ordner- und Dokumentgrafiken. Lange Titel kürzen sich auf die Panelbreite, das Ziel ist über den Eintrag erreichbar. Die Breite liegt zwischen 110 und 220 CSS-Pixeln. |
| Material | Warmer Qt-Grauton `#d6d3ce`, Kante `#585b61`, Akzent `#285895`. Erhabene Leisten, eingelassenes Adressfeld, heller Dokumentbereich. Das Emblem verbindet Zahnrad, Globus und Kompass. |
| Reframe-Anpassung | Die Äste lesen Reframes vorhandene Daten. „Location“ öffnet den Adressdialog. Der Browser erhält eine eigene Gruppe „Unix / KDE“ im Picker. Beim ersten Öffnen ist der Navigationsbaum sichtbar. |

KDE beschreibt Konqueror zur Veröffentlichung ausdrücklich als Webbrowser, Dateimanager und Dokumentbetrachter. Die gewählte Browseransicht übersetzt diesen Zusammenhang in eine seitliche Navigation. [KDE-2.0-Veröffentlichung](https://kde.org/announcements/announce-2.0/)

## Opera 9.2

![Reframe mit Opera-Tabzeile, getrennter Suche und neun Speed-Dial-Plätzen](opera92.png)

**Nutzungsszenario.** Eine Person belegt Platz 4 mit einer Adresse, vergibt einen Namen und öffnet ihn später durch Eingabe von „4“ in der Adressleiste. Name, Ziel und optionales Bild überstehen einen Neustart mit demselben lokalen Profil.

| Teil | Sollbild und Verhalten |
|---|---|
| Browserrahmen | Blauer XP-Fensterkopf mit rotem O. Menüzeile, danach Tabzeile, danach Navigationsleiste mit Adresse und separater Suche. Heller metallischer Verlauf. Grundfläche `#e3e5e8`, Kante `#747c85`, Akzent `#a31824`. |
| Speed Dial | Raster aus drei Spalten und drei Zeilen. Sichtbare Plätze 1 bis 9 behalten ihre Nummer. Drei mitgelieferte Beispiele zeigen Wikipedia, Internet Archive und KDE. Sechs freie Plätze lassen sich direkt belegen. |
| Bearbeiten | „Edit“ öffnet einen Dialog. Titel und HTTP(S)-Adresse sind Pflichtfelder. Abbrechen verwirft die Eingabe. „Clear slot“ macht genau diesen Platz frei. Ein ausdrücklich geleerter Beispielplatz bleibt leer. |
| Bilder | Drei eigens gezeichnete Motivkarten und eine Ersatzgrafik. Optional kann die Person ein lokales Bild bis 5 MB wählen. Es wird mittig zugeschnitten und als JPEG mit 360 × 147 Pixeln im Profil gespeichert. |
| Direkteingabe | Eine einzelne Ziffer von 1 bis 9 öffnet den belegten Platz über Reframes Navigation. Unbelegte Plätze geben die Eingabe an die normale Adressverarbeitung weiter. |
| Reframe-Anpassung | Die Beispielbilder sind Illustrationen. Automatisch erzeugte Live-Vorschaubilder für beliebige Websites wären eine spätere Erweiterung. Ziele dürfen ohne Netz bearbeitet werden. |

Opera beschrieb für 9.2 sowohl neun visuelle Lesezeichen als auch den Zugriff über die Platznummer im Adressfeld. [Zeitgenössische Opera-Ankündigung](https://press.opera.com/2007/03/28/whats-on-your-speed-dial/)

## Gemeinsame Anforderungen

| ID | Priorität | Messbares Ergebnis |
|---|---|---|
| G01 | Muss | Alle drei IDs kommen im Katalog genau einmal vor. Auswahl über Einstellungen und Reframe-Picker möglich. Chrome und Opera erscheinen unter Windows, Konqueror unter Unix / KDE. |
| G02 | Muss | Beim normalen Wechsel bleibt der aktive Tab mit seiner Seite erhalten. Das Theme verändert die Bedienelemente und die Oberfläche für künftig explizit geöffnete Tabs. Abweichendes Verhalten des aktivierten Wayback-Modus folgt weiterhin dessen bestehender Datumsregel. |
| G03 | Muss | Jedes bedienbare Symbol hat eine Aktion oder einen erkennbaren deaktivierten Zustand. Zurück und Vorwärts folgen der Sitzungshistorie. Minimieren, Maximieren, Wiederherstellen und Schließen verwenden die vorhandenen Fensteraktionen. |
| G04 | Muss | Schrift, Eingabefeld, Symbole, Menüs und Dialoge sind bei 480 × 360 und 1000 × 660 erreichbar. Bei 480 Pixeln Breite läuft die Hauptwerkzeugleiste innerhalb des Fensters. Ein Tabstreifen mit vielen Tabs darf horizontal scrollen. |
| G05 | Muss | Die native Seitenansicht beginnt unter den oberen Leisten und bei geöffnetem Seitenpanel rechts davon. Kein unsichtbarer Seitenbereich darf Klicks auf die Navigation abfangen. |
| G06 | Muss | Alle für die Darstellung benötigten Bilder, Stile und Startseiten liegen im Paket. Externe Websites werden erst beim Navigieren geladen. Neue Tab-Seiten brauchen weder zusätzliche Systemrechte noch einen externen Vorschaudienst. |
| G07 | Muss | Bedienelemente für Tabwahl, Adressfeld, KDE-Baum und Speed-Dial-Dialog sind mit der Tastatur erreichbar. Der Fokus bleibt sichtbar. Ein neuer Tab oder Wechsel darf keine leere Werkzeugschaltfläche durch ein fehlendes Asset erzeugen. |
| G08 | Muss | Alte Manifeste ohne neue Angaben behalten ihre bisherige Gruppierung und Standardposition. Zusätzliche Seiten werden nur für Themes geladen, die sie anfordern. |
| G09 | Soll | Jede Zielplattform zeigt das laufende Anwendungssymbol in ihrem vorgesehenen Format. Referenzprüfung zusätzlich bei 125 %, 150 % und 200 % Skalierung. Lange Seitentitel dürfen Fensterknöpfe und Adressfeld nicht verdrängen. |
| G10 | Kann | Spätere Ausbaustufen sind Besuchshäufigkeit bei Chrome, weitere Konqueror-Ansichtsprofile und lokal erzeugte Seitenminiaturen bei Opera. |

## Grafiken und Übergabe

![Inventar aller eigens gezeichneten SVG-Motive der drei Themes](asset-inventar.png)

| Paket | Enthaltene Grafikquellen | Weitere Dateien |
|---|---|---|
| [Chrome-Assets](../../src/renderer/public/themes/chrome1/assets) | 11 SVGs. Emblem, Zurück, Vorwärts, Neu laden, Stopp, Stern, Werkzeugschlüssel und vier Fensterzustände. | [Stylesheet](../../src/renderer/public/themes/chrome1/theme.css), [Neuer Tab](../../src/renderer/public/themes/chrome1/newtab.html), [Infoseite](../../src/renderer/public/about/chrome1.html), [App-Icon](../../resources/app-icons/chrome1.png) |
| [Konqueror-Assets](../../src/renderer/public/themes/konqueror20/assets) | 14 SVGs. Emblem, sieben Werkzeugaktionen, vier Fensterzustände, Ordner und Dokument. | [Stylesheet](../../src/renderer/public/themes/konqueror20/theme.css), [Infoseite](../../src/renderer/public/about/konqueror20.html), [App-Icon](../../resources/app-icons/konqueror20.png) |
| [Opera-Assets](../../src/renderer/public/themes/opera92/assets) | 14 SVGs. Emblem, fünf Werkzeugaktionen, vier Fensterzustände und vier Kachelmotive. | [Stylesheet](../../src/renderer/public/themes/opera92/theme.css), [Speed Dial](../../src/renderer/public/themes/opera92/newtab.html), [Beispielbelegung](../../src/renderer/public/themes/opera92/defaults.json), [Infoseite](../../src/renderer/public/about/opera92.html), [App-Icon](../../resources/app-icons/opera92.png) |

Die **39 SVG-Quellen** sind direkt editierbar. Werkzeugsymbole haben einen 24er-Zeichenbereich, Embleme einen 64er-Zeichenbereich, die kleinen KDE-Baumsymbole einen 16er-Zeichenbereich. Die Opera-Karten haben einen Zeichenbereich von 260 × 106. Die drei transparenten Anwendungssymbole sind PNGs mit 512 × 512 Pixeln. Hintergründe, Konturen, Registerformen, Fokusmarkierung, Hover-, Druck- und Sperrzustände entstehen in CSS. Wo ein Emblem während des Ladens pulsiert, respektiert die Animation reduzierte Bewegung. Systemschrift und vorhandene Reframe-Klänge übernehmen Typografie und Ton. Die Lieferung enthält weder Schriftkopien noch neu gesampelte Systemklänge. Die Originalmarken gehören ihren jeweiligen Inhabern. [Gemeinsame Bedienelemente](../../src/renderer/public/themes/_shared/desktop-controls.css) · [Markenhinweise des Projekts](../../TRADEMARKS.md)

## Daten und technische Übergabepunkte

- Der Picker liest das optionale Gruppenfeld aus dem Katalog. Die Werte für diese Lieferung sind `win` und `unix`. Die vorhandene Mac-Gruppe bleibt unterstützt.
- `layout.tabsPosition` unterstützt zusätzlich `caption` und `aboveNavigation`. `ownCaption` reserviert die Fensterdekoration für das Theme. `sidePanel: "navigator"` fordert den KDE-Baum an. Der Renderer meldet dessen tatsächliches Inhaltsrechteck an Electron.
- `layout.newTabPage` öffnet beim expliziten Anlegen eines Tabs die lokale Datei `themes/<id>/newtab.html`. Links mit einer vorgegebenen Zieladresse behalten ihr Ziel. Eine vorhandene Sitzung und die konfigurierte Startseite gelten weiterhin.
- Chrome liest Chronik und Lesezeichen des aktuellen Reframe-Profils. Opera speichert pro Platz einen Datensatz unter `reframe.opera92.dial.0` bis `.8`. Ein fehlender Schlüssel verwendet die Beispielbelegung. Der Wert `null` bedeutet ausdrücklich geleert. Offene Speed-Dial-Seiten aktualisieren sich bei Speicheränderungen anderer Tabs.
- Die neuen Seiten verwenden lokale Skripte und Stile. Benutzertitel werden als Text ausgegeben. Ein defekter Datensatz ergibt einen freien Platz. Wenn Speichern scheitert, bleibt der Bearbeitungsdialog mit Fehlermeldung offen.
- Das Referenzdesign für den Rahmen liegt jeweils in `theme.css`, die gemeinsame Bediengeometrie in `_shared/desktop-controls.css`. Alle Screenshot-Maße sind CSS-Pixel. Die drei Abbildungen zeigen Reframe mit einem separaten Testprofil.

## Abnahme

| Prüfung | Durchführung und Erwartung | Stand |
|---|---|---|
| A01 · Paketintegrität | Je Theme Katalogeintrag, Gruppe, Manifest, referenzierte CSS-Dateien und Bilder, Werkzeugzuordnung, lokale About-Seite und gegebenenfalls Neuer-Tab-Datei prüfen. | Drei automatisierte Pakettests bestanden. |
| A02 · Live-Wechsel | Dieselben Tabs geöffnet lassen. Über den Picker nacheinander Konqueror, Chrome und Opera auswählen. Anzahl und aktive Tab-ID vergleichen. | Im lokalen Electron-Lauf geprüft. |
| A03 · Chrome | Plus im Fensterkopf anklicken. Lokale Neuer-Tab-Seite erscheint. Adressfeld und Fensterknöpfe bleiben bei schmalem Fenster getrennt. | Seite und Werkzeugbreite geprüft. |
| A04 · KDE | Panel per Werkzeugknopf schließen und öffnen. Bei 1000 Pixeln Fensterbreite beginnt das Dokument danach bei x = 210. | Im lokalen Electron-Lauf geprüft. |
| A05 · Opera | Neuen Tab öffnen, neun Plätze zählen, Platz 4 belegen, Seite neu laden und Eintrag wieder leeren. Ziffer 2 in die Adressleiste eingeben und die Navigation zu archive.org prüfen. | Im lokalen Electron-Lauf geprüft. |
| A06 · Geometrie | Werkzeugbreite bei 480 Pixeln mit der Fensterbreite vergleichen. Die gemessenen Adressfelder sind bei Chrome 318, bei KDE 409 und bei Opera 234 Pixel breit. | Alle drei Werkzeugleisten passen. |
| A07 · Build | Mit Lockfile-Abhängigkeiten Typprüfung, Unit-Tests und Produktionsbuild ausführen. | Typprüfung, 36 Tests und Build erfolgreich. |
| A08 · Release-Vergleich | Installierte Builds unter Windows, Linux und macOS öffnen. Betriebssystem-Icons, Ziehen des Fensters, Mehrmonitorbetrieb, Tastaturablauf, Skalierung und Vergleich mit historischen Originalfenstern beurteilen. | Plattformübergreifende Freigabe offen. |

**Prüfumgebung.** Die Fensteraufnahmen stammen aus dem gebauten Renderer im lokal verfügbaren Electron 33.4.11 unter macOS. Der getrennte Build verwendet den Toolchain-Stand des Lockfiles. Die historische Zuordnung stützt sich auf die oben verlinkten Primärquellen. Formen, Farbtöne, Piktogramme und Beispielkarten sind Rekonstruktionen. Ein pixelgenauer Vergleich mit Originalinstallationen gehört zur visuellen Freigabe.
