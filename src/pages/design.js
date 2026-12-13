const paths = {
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  book: "M12 6v15M3 4h5a5 5 0 0 1 4 2 5 5 0 0 1 4-2h5v15h-5a5 5 0 0 0-4 2 5 5 0 0 0-4-2H3Z",
  speak: "M21 11a8 8 0 0 1-8 8H6l-4 3 1-6a8 8 0 1 1 18-5ZM7 10h10M7 14h6",
  clock: "M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  chart: "M4 3v17h17M7 14l4-4 4 2 5-7",
  people:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  check: "M9 11l3 3 8-9M20 12v8H4V4h12",
  plus: "M12 5v14M5 12h14",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7",
  arrow: "M5 12h14M13 6l6 6-6 6",
  award: "m8 14-2 8 6-3 6 3-2-8M19 8A7 7 0 1 1 5 8a7 7 0 0 1 14 0",
  podium:
    "M3 21V13h6v8M9 21V8h6v13M15 21V16h6v5M2 21h20M12 2v3M8 3l1 2M16 3l-1 2",
  cards: "M8 7h13v14H8ZM4 17H3V3h13v1M11 11h7M11 15h5",
  grid: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z",
  logout: "M9 21H4V3h5M10 12h11M17 8l4 4-4 4",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M6 18 18 6",
  leaf: "M20 3C8 3 3 8 4 14s12 10 16-11ZM4 21 16 8",
  image: "M3 3h18v18H3ZM3 17l6-6 4 4 3-3 5 5M17 7h.01",
  play: "m9 5 12 7-12 7Z",
  exercise: "m14 3 7 7-11 11H3v-7ZM12 5l7 7",
};
export function icon(name, cls = "") {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.book}"/></svg>`;
}
export function brand() {
  return `<span class="brand-symbol">${icon("book")}</span><span class="brand-name">Söyle <span>&</span> Oqy<span class="brand-sub">ОҚУ ЖӘНЕ СӨЙЛЕУ</span></span>`;
}
const teacherLinks = [
  ["home", "Шолу", "home"],
  ["class", "Сыныптар", "people"],
  ["tasks", "Тапсырмалар", "book"],
  ["review", "Жұмыстарды тексеру", "check"],
  ["analytics", "Аналитика", "chart"],
];
const studentLinks = [
  ["home", "Менің сыныбым", "people"],
  ["leaderboard", "Сынып рейтингі", "podium"],
  ["vocab", "Менің сөздігім", "cards"],
  ["awards", "Жетістіктерім", "award"],
];
export function activeSection(page) {
  if (page.startsWith("review:")) return "review";
  if (page === "minute-task") return "minute";
  if (page === "student-progress") return "progress";
  if (["newwords", "lexicon"].includes(page)) return "vocab";
  return page;
}
export function navigation(w, page, esc, menuOpen = false) {
  const teacher = w.profile.role === "teacher",
    links = teacher ? teacherLinks : studentLinks,
    active =
      !teacher &&
      [
        "reading",
        "speaking",
        "minute",
        "minute-task",
        "task",
        "tasks",
        "progress",
        "results",
      ].includes(page)
        ? "home"
        : !teacher && ["exercises", "newwords"].includes(page)
          ? "vocab"
          : !teacher && page.startsWith("reading-result:")
            ? "home"
            : teacher &&
                ["add", "minute", "minute-task", "library", "task"].includes(
                  page,
                )
              ? "tasks"
              : teacher &&
                  [
                    "monitor",
                    "progress",
                    "results",
                    "student-progress",
                  ].includes(page)
                ? "analytics"
                : activeSection(page),
    pending =
      w.submissions.filter(
        (s) => !w.reviews.some((r) => r.submission_id === s.id),
      ).length +
      (teacher
        ? (w.rewards || []).filter(
            (r) => r.status === "pending" && r.source_type !== "submission",
          ).length
        : 0);
  const item = ([id, label, symbol], mobile = false) =>
    `<button type="button" class="${mobile ? "mobile-link" : "side-link"} ${active === id ? "is-active" : ""}" data-action="page:${id}" ${active === id ? 'aria-current="page"' : ""}>${icon(symbol)}<span>${label}</span>${teacher && id === "review" && pending && !mobile ? `<span class="nav-count">${pending}</span>` : ""}</button>`;
  const profileLink = `<button type="button" class="side-link" data-action="page:profile" ${page === "profile" ? 'aria-current="page"' : ""}>${icon("user")}<span>Менің профилім</span></button>`;
  const mobile = teacher
    ? [
        ["home", "Басты бет", "home"],
        ["review", "Тексеру", "check"],
        ["class", "Сыныптар", "people"],
        ["tasks", "Тапсырмалар", "book"],
      ]
    : [
        ["home", "Сыныбым", "people"],
        ["leaderboard", "Рейтинг", "podium"],
        ["vocab", "Сөздігім", "cards"],
        ["awards", "Жетістік", "award"],
      ];
  return `${menuOpen ? '<button type="button" class="menu-scrim" data-action="ui:menu" aria-label="Мәзірді жабу"></button>' : ""}<aside class="sidebar ${menuOpen ? "is-open" : ""}"><button type="button" class="drawer-close icon-button" data-action="ui:menu" aria-label="Мәзірді жабу">${icon("close")}</button><a class="brand" href="#" data-action="page:home" aria-label="Басты бет">${brand()}</a><div class="sidebar-label">${teacher ? "МҰҒАЛІМ КАБИНЕТІ" : "МЕНІҢ ОҚУ КЕҢІСТІГІМ"}</div><nav class="side-navigation" aria-label="Негізгі мәзір">${links.map((l) => item(l)).join("")}</nav><div class="sidebar-bottom"><div class="sidebar-note">${icon("leaf")}<p>Күн сайын бір қадам.<br><strong>Үлкен нәтижеге бірге.</strong></p></div>${profileLink}<button type="button" class="side-link logout-link" data-action="logout">${icon("logout")}<span>Жүйеден шығу</span></button><span class="version-label">SÖYLE & OQY AI · Прототип</span></div></aside><nav class="mobile-navigation" aria-label="Жылдам мәзір">${mobile.map((l) => item(l, true)).join("")}<button type="button" class="mobile-link ${menuOpen ? "is-active" : ""}" data-action="ui:menu" aria-expanded="${menuOpen}">${icon(menuOpen ? "close" : "menu")}<span>Мәзір</span></button></nav>`;
}
export function shellHeader(w, page, esc) {
  if (!w)
    return `<header class="auth-header"><a href="#" class="brand">${brand()}</a><span class="prototype-pill">Прототип</span></header>`;
  const teacher = w.profile.role === "teacher",
    title =
      (teacher ? teacherLinks : studentLinks).find(
        (l) => l[0] === activeSection(page),
      )?.[1] ||
      {
        reading: "Мәтінді оқимын",
        speaking: "Сурет бойынша сөйлеймін",
        minute: "1 минуттық оқу",
        "minute-task": "1 минуттық оқу",
        analytics: "Аналитика",
        progress: teacher ? "Аналитика" : "Оқу нәтижелерім",
        results: "Оқу нәтижелерім",
        profile: "Менің профилім",
        exercises: "Менің сөздігім",
      }[page] ||
      (page.startsWith("reading-result:") ? "Оқу нәтижелерім" : "Тапсырма");
  const initial = Array.from(w.profile.full_name || "О")[0];
  const accountOpen =
    '<button type="button" class="account profile-trigger" data-action="page:profile" aria-label="Профилімді ашу" title="Менің профилім">';
  const accountClose = "</button>";
  return `<header class="topbar"><div class="topbar-location"><button type="button" class="icon-button menu-trigger" data-action="ui:menu" aria-label="Мәзірді ашу">${icon("menu")}</button><span class="workspace-label">${teacher ? "Мұғалім кабинеті" : "Оқушы кабинеті"}</span><span class="crumb-divider">/</span><strong>${title}</strong></div>${accountOpen}<div class="account-copy"><strong>${esc(w.profile.full_name)}</strong><span>${teacher ? "Мұғалім" : (w.classes[0]?.grade || "") + "-сынып оқушысы"}</span></div><span class="avatar">${esc(initial)}</span>${accountClose}</header>`;
}
export function actionTile({
  title,
  description,
  action,
  symbol,
  color = "sage",
  tag = "",
}) {
  return `<button type="button" class="action-tile tile-${color}" data-action="${action}"><span class="tile-icon">${icon(symbol)}</span><span class="tile-copy">${tag ? `<span class="tile-tag">${tag}</span>` : ""}<strong>${title}</strong><span>${description}</span></span><span class="tile-arrow">${icon("arrow")}</span></button>`;
}
export function dashboard(w, { esc, button, name, task }) {
  const teacher = w.profile.role === "teacher",
    pending = w.submissions.filter(
      (s) => !w.reviews.some((r) => r.submission_id === s.id),
    ),
    own = w.vocabulary.filter((v) => v.student_id === w.profile.id),
    firstName = esc(w.profile.full_name.split(" ")[0]);
  const head = `<div class="page-intro"><div><span class="eyebrow">${teacher ? "БӘРІ БІР ЖЕРДЕ" : "БҮГІН НЕ ҮЙРЕНЕМІЗ?"}</span><h1>${teacher ? "Сәлем, " + firstName + "!" : "Қош келдің, " + firstName + "!"}</h1><p>${teacher ? "Оқушылардың қадамын бақылап, келесі жетістігіне жол ашыңыз." : "Оқы, әңгімеле, жаңа сөз үйрен. Әр қадамың маңызды."}</p></div>${teacher ? button("＋ Тапсырма құрастыру", "page:add") : `<span class="class-pill">${icon("book")}${w.classes[0]?.grade || ""}-сынып</span>`}</div>`;
  const stats = teacher
    ? [
        [
          w.profiles.filter((p) => p.role === "student").length,
          "Оқушы",
          "people",
        ],
        [w.submissions.length, "Жіберілген жұмыс", "book"],
        [pending.length, "Тексеруді күтуде", "check"],
        [w.vocabulary.length, "Бекітілген сөз", "leaf"],
      ]
    : [
        [own.length, "Жаңа сөз үйрендің", "leaf"],
        [
          own.filter((v) => v.status === "mastered").length,
          "Сөзді меңгердің",
          "award",
        ],
        [w.submissions.length, "Жұмыс орындадың", "book"],
        [w.reviews.length, "Жұмысың тексерілді", "check"],
      ];
  const statHtml = `<div class="stat-grid">${stats.map(([n, l, i]) => `<div class="stat-card"><span class="stat-icon">${icon(i)}</span><strong>${n}</strong><span>${l}</span></div>`).join("")}</div>`;
  if (teacher)
    return (
      head +
      statHtml +
      `<div class="dashboard-columns"><section class="card review-queue"><div class="section-heading"><div><span class="eyebrow">НАЗАР АУДАРЫҢЫЗ</span><h2>Тексеруді күткен жұмыстар</h2></div><span class="count-pill">${pending.length}</span></div>${
        pending.length
          ? pending
              .slice(0, 5)
              .map(
                (s) =>
                  `<div class="queue-item"><span class="queue-avatar">${esc(Array.from(name(s.student_id))[0])}</span><div><strong>${esc(name(s.student_id))}</strong><span>${esc(task(s.task_id)?.title || "Жеке жұмыс")}</span></div><button type="button" class="subtle-button" data-action="page:review:${s.id}">Тексеру ${icon("arrow")}</button></div>`,
              )
              .join("")
          : `<div class="empty-state"><span class="empty-icon">${icon("check")}</span><h3>Барлығы тексерілді</h3><p>Жаңа жұмыстар осы жерде пайда болады.</p></div>`
      }${pending.length ? button("Барлық жұмыстарды көру", "page:review", "outline") : ""}</section><section class="minute-promo"><div class="promo-top"><span class="tile-icon">${icon("clock")}</span><span class="quiet-pill">60 СЕКУНД</span></div><h2>Бір минут.<br>Жаңа нәтиже.</h2><p>Оқушыны таңдаңыз, оқуын жазып, нәтижесін бірге қараңыз.</p>${button("Минуттық оқуды ашу →", "page:minute")}</section></div><div class="section-heading"><h2>Сыныппен жұмыс</h2></div><div class="action-grid three">${actionTile({ title: "Оқушылар мен сыныптар", description: "Тізімді ашу және оқушы қосу", action: "page:class", symbol: "people", color: "sage" })}${actionTile({ title: "Оқу нәтижелері", description: "Айлық көрсеткіштер мен графиктер", action: "page:monitor", symbol: "chart", color: "sand" })}${actionTile({ title: "Байқау көрсетілімі", description: "Оқушы кабинетін таныстыру", action: "page:showcase", symbol: "play", color: "blue" })}</div><div class="dashboard-footer-links">${button("Суреттер кітапханасы", "page:library", "outline")}${button("Даму карталары", "page:progress", "outline")}${button("CSV есебін жүктеу", "csv", "outline")}</div>`
    );
  const vocab = own.filter((v) => v.status !== "mastered").slice(-3);
  return (
    head +
    `<div class="student-hero"><div><span class="eyebrow">АЗ-АЗДАН, КҮН САЙЫН</span><h2>Сенің дауысың.<br>Сенің жетістігің.</h2><p>Өзіңе ұнайтын тапсырманы таңда да, бірге бастайық.</p>${button("1 минут оқып көрейік →", "page:minute")}</div><div class="learning-art" aria-hidden="true"><span class="art-orbit"></span><span class="art-book">${icon("book")}</span><span class="art-word word-one">Ә</span><span class="art-word word-two">Ө</span><span class="art-star">✦</span><span class="art-caption">ОҚЫ. ҮЙРЕН. ӨС.</span></div></div><div class="section-heading"><h2>Бүгінгі тапсырмаңды таңда</h2><span class="muted">Екі жол — бір мақсат</span></div><div class="action-grid two">${actionTile({ title: "Мәтінді оқимын", description: "Қызықты мәтін оқып, даусыңды жаз.", action: "page:reading", symbol: "book", color: "sage", tag: "ОҚУ" })}${actionTile({ title: "Сурет бойынша сөйлеймін", description: "Суретке қарап, өз әңгімеңді құрастыр.", action: "page:speaking", symbol: "speak", color: "sand", tag: "СӨЙЛЕУ" })}</div><div class="section-heading"><h2>Кішкентай қадамдар, үлкен жетістік</h2>${button("Даму картам →", "page:progress", "text-button")}</div>${statHtml}<div class="dashboard-columns"><section class="card vocabulary-preview"><span class="eyebrow">СӨЗДІК ҚОРЫҢДЫ ӨСІР</span><h2>Жаңа сөздермен жаттығу</h2><p>Осы сөздермен өз сөйлеміңді құрастырып көр.</p><div class="word-chips">${vocab.map((v) => `<span>${esc(v.word)}</span>`).join("") || "<span>Алғашқы сөздерің алда!</span>"}</div>${button("Жаттығуларды ашу →", "page:exercises", "outline")}</section><section class="card achievement-preview"><span class="tile-icon">${icon("award")}</span><h2>Алғашқы 10 сөз</h2><p>${own.length >= 10 ? "Жарайсың, алғашқы жетістігіңе жеттің!" : "Әр жаңа сөз сені мақсатыңа жақындатады."}</p><progress max="10" value="${Math.min(10, own.length)}" aria-label="Алғашқы 10 сөз"></progress><div class="progress-caption"><span>${Math.min(10, own.length)} / 10 сөз</span>${button("Жетістіктерім →", "page:awards", "text-button")}</div></section></div><div class="dashboard-footer-links">${button("Менің сөздігім", "page:vocab", "outline")}${button("Жаңа сөздерім", "page:newwords", "outline")}</div>`
  );
}
