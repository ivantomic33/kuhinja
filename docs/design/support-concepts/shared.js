/* Support Center concepts: shared synthetic data + helpers. Prototype only, never imported by the app. */
(() => {
  "use strict";
  const MIN = 60e3, H = 60 * MIN, D = 24 * H;
  const NOW = Date.now();
  const iso = (ago) => new Date(NOW - ago).toISOString();

  let seq = 0;
  const hex = (n) => { seq += 1; return ((seq * 2654435761) >>> 0).toString(16).padStart(8, "0").slice(0, n); };
  const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(8)}${hex(4)}`;
  const thread = (rows) => rows.map(([sender, ago, body]) => ({ id: uuid(), sender, created_at: iso(ago), body }));

  const USER_LINES = [
    "Probao sam ponovo sa novim fajlom, greška je ista.",
    "Kolona Jedinica ima vrednosti kg, l i kom.",
    "Evo, prilažem opis: red 14 ima „kom.“ sa tačkom.",
    "Da li je bitno da li su mala ili velika slova?",
    "Sada je prošlo 120 redova, ali 8 je i dalje odbijeno.",
    "Ok, hvala. Probaću posle podne.",
    "Uvoz je prošao, ali cene su zaokružene na ceo dinar.",
    "Ne vidim tu opciju u podešavanjima uvoza.",
  ];
  const SUPPORT_LINES = [
    "Hvala, pogledaćemo fajl i javiti se.",
    "Uvoz prihvata jedinice kg, g, l, ml i kom. Vrednost „kom.“ sa tačkom trenutno nije podržana.",
    "Velika i mala slova nisu bitna, ali razmaci na kraju jesu. Proveri da li ćelije imaju razmak posle jedinice.",
    "Ispravili smo prepoznavanje jedinica sa tačkom. Možeš da probaš ponovo.",
    "Za tih 8 redova jedinica je prazna. Na stranici uvoza možeš da preuzmeš izveštaj o odbijenim redovima.",
    "Zaokruživanje zavisi od podešavanja valute. U Podešavanja → Nalog izaberi dve decimale.",
    "Razumem. Proverićemo sa timom i javiti se danas.",
    "Da li možeš da pošalješ broj redova koji su odbijeni u poslednjem pokušaju?",
  ];

  function longHistory() {
    const rows = [];
    const start = 6 * D, end = 50 * MIN, span = start - end;
    for (let k = 0; k < 64; k++) {
      const burst = k % 4 === 1;
      const sender = k === 0 ? "user" : burst ? rows[k - 1][0] : rows[k - 1][0] === "user" ? "support" : "user";
      const ago = burst ? rows[k - 1][1] - 2 * MIN : start - (span * k) / 63;
      const pool = sender === "user" ? USER_LINES : SUPPORT_LINES;
      rows.push([sender, ago, k === 0 ? "Zdravo, kada uvozim sastojke iz Excela dobijam grešku „Nepoznata jedinica“ u koloni Jedinica za skoro sve redove." : pool[k % pool.length]]);
    }
    return rows;
  }

  const LONG_BODY = [
    "Kada u recept dodam 21. sastojak, dugme „Sačuvaj“ postane sivo i ništa se ne dešava.",
    "",
    "Koraci:",
    "1. Otvorim recept „Pileći file sa povrćem“",
    "2. Dodam sastojke jedan po jedan",
    "3. Posle 20. sastojka dugme prestane da reaguje",
    "",
    "Očekivao sam da se recept sačuva kao i do sada. Probao sam u Chromeu i Firefoxu, isto je. Osvežavanje stranice ne pomaže, a izmene se izgube.",
    "",
    "Adresa stranice: https://app.foodrino.com/recepti/9f2c41d03b7a4c1e8e551a2b3c4d5e6f/izmena?korak=sastojci&prikaz=detaljno",
    "",
    "Recept ima 23 sastojka i koristimo ga svaki dan, pa bi bilo super da se ovo reši što pre.",
  ].join("\n");

  const TICKETS = [
    {
      subject: "Izveštaj o food costu ne prikazuje cene za novembar",
      status: "waiting_user", unread: true, created_at: iso(2 * D + 3 * H),
      messages: thread([
        ["user", 2 * D + 3 * H, "Zdravo,\nu izveštaju o food costu za novembar sve stavke imaju cenu 0,00 RSD. Za oktobar je sve u redu.\n\nNisam menjao ništa u podešavanjima."],
        ["support", 2 * D + 1 * H, "Zdravo! Hvala na prijavi. Da li su nabavne cene za novembar unete kroz prijemnice ili ručno u šifarniku sastojaka?"],
        ["user", 1 * D + 5 * H, "Kroz prijemnice. Poslednju sam uneo 28. novembra."],
        ["user", 1 * D + 5 * H - 3 * MIN, "Broj prijemnice je PR-2026-0112."],
        ["support", 28 * MIN, "Pronašli smo uzrok: prijemnice sa datumom posle zatvaranja meseca nisu ulazile u obračun. Ispravka je objavljena.\n\nMožeš li da osvežiš izveštaj i javiš nam da li sada vidiš cene?"],
      ]),
    },
    {
      subject: "Uvoz sastojaka iz Excel fajla javlja grešku u koloni Jedinica",
      status: "waiting_support", unread: false, created_at: iso(6 * D),
      messages: thread(longHistory()),
    },
    {
      subject: "Ne mogu da sačuvam recept kada dodam više od 20 sastojaka — dugme Sačuvaj ostaje sivo i ništa se ne dešava, čak ni posle osvežavanja stranice",
      status: "waiting_support", unread: false, created_at: iso(3 * H + 12 * MIN),
      messages: thread([["user", 3 * H + 12 * MIN, LONG_BODY]]),
    },
    {
      subject: "Pitanje o promeni paketa sa mesečnog na godišnji",
      status: "resolved", unread: false, created_at: iso(9 * D),
      messages: thread([
        ["user", 9 * D, "Da li mogu da pređem na godišnji paket usred meseca i šta se dešava sa već plaćenim danima?"],
        ["support", 8 * D + 20 * H, "Možeš u bilo kom trenutku. Neiskorišćeni dani mesečnog paketa se preračunavaju i umanjuju prvu godišnju uplatu."],
        ["user", 6 * D + 2 * H, "Super, prebacio sam. Hvala!"],
        ["support", 6 * D + 1 * H, "Drago nam je. Zatvaramo tiket, a za nova pitanja slobodno otvori novi razgovor."],
      ]),
    },
    {
      subject: "HACCP izvoz u PDF ima pomerene kolone",
      status: "resolved", unread: false, created_at: iso(20 * D),
      messages: thread([
        ["user", 20 * D, "U PDF izvozu HACCP evidencije kolona „Temperatura“ prelazi preko kolone „Potpis“."],
        ["support", 19 * D + 18 * H, "Hvala, potvrdili smo problem kod dugih naziva uređaja. Ispravka je objavljena, izvoz sada prelama tekst."],
        ["user", 18 * D, "Radi, hvala."],
      ]),
    },
    {
      subject: "Kako da dodam novog člana tima sa ograničenim pravima?",
      status: "resolved", unread: false, created_at: iso(32 * D),
      messages: thread([
        ["user", 32 * D, "Želim da konobar vidi samo raspored, a ne i cene. Da li je to moguće?"],
        ["support", 31 * D + 22 * H, "Jeste. U Podešavanja → Tim pozovi člana i izaberi ulogu „Osoblje“. Ta uloga ne vidi cene ni izveštaje."],
      ]),
    },
  ];
  for (const ticket of TICKETS) {
    ticket.id = uuid();
    ticket.updated_at = ticket.messages.at(-1).created_at;
  }
  TICKETS.sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  /* Same strings and limits as lib/support/tickets.ts + lib/support/actions.ts. */
  const STATUS = {
    waiting_support: { label: "Čeka podršku", hint: "Podrška je na potezu. Odgovor stiže u ovaj razgovor.", tone: "wait" },
    waiting_user: { label: "Čeka korisnika", hint: "Podrška čeka tvoj odgovor.", tone: "you" },
    resolved: { label: "Rešen", hint: "Ovaj tiket je označen kao rešen.", tone: "done" },
  };
  const SUBJECT_LIMIT = 120, MESSAGE_LIMIT = 4000, MESSAGES_PER_PAGE = 50;
  const ERRORS = {
    ticketLimit: "Možeš da otvoriš najviše 5 novih razgovora u 2 sata. Pokušaj ponovo kasnije.",
    replyLimit: "Poslao si previše poruka podršci. Pokušaj ponovo malo kasnije.",
    ticketFail: "Tiket nije poslat. Pokušaj ponovo.",
    replyFail: "Poruka nije poslata. Pokušaj ponovo.",
    network: "Slanje nije potvrđeno. Proveri vezu i pokušaj ponovo.",
    subject: "Unesi naslov tiketa.",
    body: "Unesi poruku.",
  };

  const LOCALE = "sr-Latn-RS";
  const fTime = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit" });
  const fShort = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short" });
  const fShortYear = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "numeric" });
  const fWeekday = new Intl.DateTimeFormat(LOCALE, { weekday: "short" });
  const fFull = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const fDay = new Intl.DateTimeFormat(LOCALE, { weekday: "long", day: "numeric", month: "long" });
  const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const daysAgo = (value) => Math.round((startOfDay(NOW) - startOfDay(Date.parse(value))) / D);

  function compactTime(value) {
    const days = daysAgo(value), d = new Date(value);
    if (days === 0) return fTime.format(d);
    if (days === 1) return "juče";
    if (days < 7) return fWeekday.format(d);
    return d.getFullYear() === new Date(NOW).getFullYear() ? fShort.format(d) : fShortYear.format(d);
  }
  const fullTime = (value) => fFull.format(new Date(value));
  const clock = (value) => fTime.format(new Date(value));
  function dayLabel(value) {
    const days = daysAgo(value);
    if (days === 0) return "Danas";
    if (days === 1) return "Juče";
    const text = fDay.format(new Date(value));
    return text[0].toLocaleUpperCase(LOCALE) + text.slice(1);
  }
  const sameDay = (a, b) => startOfDay(Date.parse(a)) === startOfDay(Date.parse(b));

  /* Same rule as TicketDesk.groupMessages: one sender, at most 10 min apart. */
  function groupMessages(rows) {
    const groups = [];
    for (const message of rows) {
      const group = groups.at(-1), last = group?.at(-1);
      if (group && last.sender === message.sender && sameDay(last.created_at, message.created_at)
        && Date.parse(message.created_at) - Date.parse(last.created_at) <= 10 * MIN) group.push(message);
      else groups.push([message]);
    }
    return groups;
  }
  /* Groups split by calendar day, for date separators. */
  function byDay(rows) {
    const days = [];
    for (const group of groupMessages(rows)) {
      const day = days.at(-1);
      if (day && sameDay(day.date, group[0].created_at)) day.groups.push(group);
      else days.push({ date: group[0].created_at, groups: [group] });
    }
    return days;
  }
  /* Newest `pages * 50` messages, like loadSupportMessages + "Starije poruke". */
  function visibleMessages(ticket, pages = 1) {
    const rows = ticket.messages;
    const count = Math.min(rows.length, pages * MESSAGES_PER_PAGE);
    return { rows: rows.slice(rows.length - count), hasMore: count < rows.length };
  }

  const shortId = (id) => "#" + id.replace(/-/g, "").slice(0, 6).toUpperCase();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const PATHS = {
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    panel: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>',
    sidebar: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.4"/><path d="M12 17h.01"/>',
    send: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    copy: '<rect width="13" height="13" x="8" y="8" rx="2"/><path d="M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    down: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4.5"/><path d="M12 16h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
    enter: '<path d="M20 4v7a4 4 0 0 1-4 4H4"/><path d="m9 10-5 5 5 5"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    wifiOff: '<path d="M12 20h.01"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 5.2-2.7"/><path d="M19 12.9a10 10 0 0 0-2.1-1.6"/><path d="m2 2 20 20"/>',
  };
  const icon = (name, size = 16) =>
    `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;

  const SCENARIOS = [
    ["normal", "Normalno"],
    ["none", "Bez izabranog razgovora"],
    ["empty", "Bez tiketa"],
    ["loading", "Učitavanje"],
    ["send-error", "Greška pri slanju"],
    ["rate-limit", "Ograničenje slanja"],
    ["offline", "Bez mreže"],
    ["missing", "Tiket nije dostupan"],
  ];
  const scenario = () => new URLSearchParams(location.search).get("s") || "normal";
  const tickets = () => (scenario() === "empty" ? [] : structuredClone(TICKETS));

  /* Simulated server action: same error strings the real actions return. */
  function simulate(kind) {
    const s = scenario();
    return new Promise((resolve, reject) => setTimeout(() => {
      if (s === "offline") reject(new Error(ERRORS.network));
      else if (s === "send-error") reject(new Error(kind === "ticket" ? ERRORS.ticketFail : ERRORS.replyFail));
      else if (s === "rate-limit") reject(new Error(kind === "ticket" ? ERRORS.ticketLimit : ERRORS.replyLimit));
      else resolve({ id: uuid(), created_at: new Date().toISOString() });
    }, 650));
  }

  function autoGrow(el) {
    const max = Number(el.dataset.max || 200);
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, max) + "px";
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }
  /* Enter sends, Shift+Enter adds a line; IME composition never sends (same rule as TicketForm). */
  function bindComposer(el, submit) {
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        submit();
      }
    });
    el.addEventListener("input", () => autoGrow(el));
    autoGrow(el);
  }
  const nearBottom = (el, px = 120) => el.scrollHeight - el.scrollTop - el.clientHeight < px;

  function protoBar(current) {
    const s = scenario();
    const bar = document.createElement("div");
    bar.className = "proto-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Kontrole prototipa");
    const link = (k, name) => `<a href="concept-${k.toLowerCase()}.html?s=${s}"${k === current ? ' aria-current="page"' : ""}>${k} · ${name}</a>`;
    bar.innerHTML = `
      <span class="pb-tag">Prototip</span>
      <span class="pb-note">Primer podataka, nije produkcija</span>
      <nav aria-label="Koncepti">${link("A", "Radni prostor")}${link("B", "Editorial")}${link("C", "Kompaktno")}</nav>
      <label class="pb-state">Stanje
        <select>${SCENARIOS.map(([v, l]) => `<option value="${v}"${v === s ? " selected" : ""}>${l}</option>`).join("")}</select>
      </label>`;
    bar.querySelector("select").addEventListener("change", (e) => {
      const url = new URL(location.href);
      url.searchParams.set("s", e.target.value);
      location.href = url.toString();
    });
    document.body.prepend(bar);
  }

  window.SC = {
    STATUS, ERRORS, SUBJECT_LIMIT, MESSAGE_LIMIT, MESSAGES_PER_PAGE,
    tickets, scenario, simulate, compactTime, fullTime, clock, dayLabel, byDay, groupMessages, visibleMessages,
    shortId, esc, icon, autoGrow, bindComposer, nearBottom, protoBar,
  };
})();
