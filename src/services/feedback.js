export function friendlyError(value) {
  const message = String(value?.message || value || "");
  const code = value?.code;
  if (code === "23505")
    return "Мұндай жазба бар. Атауын немесе логинін өзгертіп көріңіз.";
  if (code === "23503")
    return "Бұл жазба басқа деректермен байланысты. Алдымен байланысын тексеріңіз.";
  if (code === "42501" || /row.level security|permission denied/i.test(message))
    return "Бұл әрекетке рұқсат жоқ. Аккаунтыңыз бен сыныпты тексеріңіз.";
  if (/invalid login credentials/i.test(message))
    return "Логин немесе құпиясөз қате. Қайта тексеріңіз.";
  if (/failed to fetch|networkerror|fetch failed/i.test(message))
    return "Серверге қосыла алмадық. Интернетті тексеріп, әрекетті қайталаңыз. Енгізілген деректер осы бетте сақталды.";
  if (/HTTP 401/.test(message))
    return "AI кілтін қызмет қабылдамады. Мұғалімге хабарласыңыз. Аудионы осы бетте тыңдап, қайта талдауға болады.";
  if (/NotAllowedError|Permission denied|permission dismissed/i.test(message))
    return "Микрофонға рұқсат берілмеген. Браузердегі сайт баптауларынан микрофонды қосыңыз.";
  if (/NotFoundError|Requested device not found/i.test(message))
    return "Микрофон табылмады. Құрылғыны қосып, қайта бастаңыз.";
  return message || "Әрекет орындалмады. Қайта көріңіз.";
}

export function feedbackMarkup(message, isError, esc) {
  if (!message) return "";
  const pending = !isError && /талданып жатыр|сақталуда/i.test(message);
  return `<div tabindex="-1" role="${isError ? "alert" : "status"}" class="feedback-message message ${isError ? "error" : "success"} ${pending ? "is-pending" : ""}"><div><strong>${isError ? "Әрекет орындалмады" : pending ? "Өңделуде" : "Дайын"}</strong><p>${esc(message)}</p></div><button type="button" class="feedback-close" data-action="ui:dismiss" aria-label="Хабарламаны жабу">×</button></div>`;
}
