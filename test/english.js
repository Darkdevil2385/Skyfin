// Englische Fassung der erfundenen Musik, Sender, Podcasts und Sendungen, für die Bilder der englischen Anleitung (MOCK_LANG=en).
const whole = {
  "Nordlicht Quartett": "Northern Light Quartet", "Die Hafenkapelle": "The Harbour Band", "Kobalt": "Cobalt",
  "Polarstern": "North Star", "Eisblumen": "Frost Flowers", "Nordwind": "North Wind", "Schneelicht": "Snow Light", "Weite": "Open Sky", "Frostglas": "Frosted Glass",
  "Lagerfeuer": "Campfire", "Morgengrau": "First Light", "Leuchtturm": "Lighthouse", "Brandung": "Surf", "Kompass": "Compass", "Ankerplatz": "Safe Harbour",
  "Dünen": "Dunes", "Treibsand": "Quicksand", "Mittagshitze": "Midday Heat", "Oase": "Oasis", "Abendrot": "Red Evening", "Möwen": "Seagulls",
  "Flut": "High Tide", "Wellenreiter": "Wave Rider", "Kai 7": "Pier 7", "Nebelhorn": "Foghorn", "Blaue Stunde": "Blue Hour", "Kobaltblau": "Cobalt Blue",
  "Stromausfall": "Power Cut", "Mitternacht": "Midnight", "Funkstille": "Radio Silence", "Taxi nach Hause": "Taxi Home", "Letzte Runde": "Last Round",
  "Polarnacht": "Polar Night", "Leuchtfeuer": "Beacon", "Sandkorn": "Grain of Sand", "Ebbe und Flut": "Ebb and Flow", "Mitternachtsfunk": "Midnight Radio",
  "Lieblingslieder": "Favorite Songs", "Zum Einschlafen": "Falling Asleep", "Musik": "Music",
  "Über dem Eis steht ein Stern": "Above the ice there is a star", "Er leuchtet nur für uns zwei": "It shines for no one else but us",
  "Die Nacht ist lang und kalt": "The night is long, the night is cold", "Doch wir sind nicht allein": "But we are not alone",
  "Polarstern, zeig uns den Weg": "North Star, show us the way", "Bis der Morgen kommt": "Until the morning comes", "Polarstern, bleib noch hier": "North Star, stay a while",
  "Welle Nord": "Wave North", "Radio Kobalt": "Radio Cobalt", "Hafenfunk": "Harbour Radio", "Rockstation": "Rock Harbour", "Nachrichten Aktuell": "News Now",
  "Klassik Radio Test": "Classical Garden", "Schlagerwelle": "Party Wave", "Dance FM": "Dance Floor", "Achtziger Radio": "Back to the Eighties", "Oldie Express": "Oldies Express",
  "Kinderfunk": "Kids Radio", "Stadtradio": "City Radio", "Inselwelle": "Island Wave", "Morgenmagazin": "Morning Show", "Nachtexpress": "Night Express", "Weltempfänger": "World Receiver",
  "Morgenkaffee": "Morning Coffee", "Tatort Hinterhof": "Backyard Mysteries", "Sternenstaub": "Stardust", "Rückblende": "Flashback", "Kurz erklärt": "Briefly Explained",
  "Lachen am Limit": "Laughing Out Loud", "Waldgeflüster": "Forest Whispers", "Zahlenspiel": "Playing with Numbers", "Auf dem Platz": "On the Pitch",
  "Bits und Brötchen": "Bits and Bagels", "Märchenkiste": "Fairy Tale Box", "Zwei Stimmen": "Two Voices",
  "Abendkrimi": "Evening Crime", "Weltreise": "Around the World", "Nachrichten des Tages": "News of the Day", "Die Sendung mit dem langen Namen": "Curious Minds", "Kulturzeit": "Stage and Screen",
  "Eine erfundene Sendung zum Testen.": "A made-up programme.",
};
const parts = [
  ["spielt seit Jahren in kleinen Clubs zwischen Hamburg und Kopenhagen.", "has been playing small clubs between Hamburg and Copenhagen for years."],
  ["Nordlicht-Reihe", "Northern Light Series"], ["Der Fall am Deich", "The Case at the Dyke"], ["Im Land der Seen", "Land of Lakes"], ["Ausgabe vom Abend", "Evening Edition"], ["Warum Vögel singen", "Why Birds Sing"], ["Bühne frei", "Curtain Up"],
  ["Gäste, Kaffee und eine sehr lange Überschrift, die nicht in eine Zeile passt", "Guests, Coffee and a Long Conversation"], ["Der lange Weg", "The Long Way"],
  ["Was wirklich geschah", "What Really Happened"], ["Fragen von euch", "Your Questions"], ["Worum es in dieser Folge geht, steht hier in zwei, drei Sätzen. Dazu ein paar Hinweise und Quellen zum Nachlesen.", "What this episode is about, in two or three sentences, with a few notes and sources."],
  ["Folge ", "Episode "],
  ["Morgenkaffee ist ein erfundener Podcast.", "Morning Coffee is a made-up podcast."], ["Hier steht, worum es geht und wer ihn macht. ", "Here you read what it is about and who makes it. "],
  ["Erstes Testfernsehen", "Channel One"], ["Testkanal ", "Channel "], ["Testfunk ", "Local Radio "],
];
exports.words = [...Object.entries(whole).map(([de, en]) => [`"${de}"`, `"${en}"`]), ...parts];
