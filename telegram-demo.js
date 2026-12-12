(() => {
  "use strict";

  const app = window.Telegram?.WebApp;
  const launchedByTelegram = app?.initData || (app?.platform && app.platform !== "unknown");
  if (!launchedByTelegram) return;

  document.documentElement.classList.add("telegram-demo");

  const paperColor = document.querySelector('meta[name="theme-color"]').content;
  if (app.isVersionAtLeast("6.1")) app.setBackgroundColor(paperColor);
  if (app.isVersionAtLeast("6.9")) app.setHeaderColor(paperColor);
  if (app.isVersionAtLeast("7.10")) app.setBottomBarColor(paperColor);
  app.ready();
})();
