"use strict";

const form = document.querySelector("#story-form");
const story = document.querySelector("#story");
const storyTitle = document.querySelector("#story-title");
const storyLength = document.querySelector("#story-length");
const storyStatus = document.querySelector("#story-status");
const bookPages = document.querySelector("#book-pages");
const pageTemplate = document.querySelector("#book-page-template");
const moralText = document.querySelector("#moral-text");
const discussionQuestion = document.querySelector("#discussion-question");
const discussionActivity = document.querySelector("#discussion-activity");
const libraryEmpty = document.querySelector("#library-empty");
const savedStories = document.querySelector("#saved-stories");
const createSection = document.querySelector("#create");
const masthead = document.querySelector("#top");
const afterword = document.querySelector("#story-afterword");
const continueStory = document.querySelector("#continue-story");
const clearSequel = document.querySelector("#clear-sequel");
const sequelNote = document.querySelector("#sequel-note");
const sequelCaption = document.querySelector("#sequel-caption");
const photoField = document.querySelector("#child-photo-field");
const childPhoto = document.querySelector("#child-photo");
const photoControls = document.querySelector("#photo-controls");
const photoPreview = document.querySelector("#photo-preview");
const photoStatus = document.querySelector("#photo-status");
const nameOptional = document.querySelector("#name-optional");
const nameLabel = document.querySelector("#name-label");
const submitButtons = form.querySelectorAll('button[type="submit"]');
const storyAccess = document.querySelector("#story-access");
const generationStatus = document.querySelector("#generation-status");
const generationProgress = document.querySelector("#generation-progress");
const generationError = document.querySelector("#generation-error");
const storyEndpoint = location.origin === document.querySelector('meta[name="talely-illustration-api"]').dataset.origin
  ? "https://talely-illustrations.onrender.com/api/stories" : "./api/stories";
const printActions = document.querySelector("#print-actions");
const downloadBook = document.querySelector("#download-book");
const printStatus = document.querySelector("#print-status");
const pdfOptions = document.querySelector("#pdf-options");
const pdfShare = document.querySelector("#share-pdf");
const pdfLocal = document.querySelector("#local-pdf");
const pdfHelp = document.querySelector("#pdf-help");
const pdfTransfer = document.querySelector("#pdf-transfer");
const pdfCode = document.querySelector("#pdf-code");
const prepareLink = document.querySelector("#prepare-link");
const telegramPdf = document.querySelector("#telegram-pdf");
const saveTelegram = document.querySelector("#save-telegram");
const sendTelegram = document.querySelector("#send-telegram");
let pdfState = null;

const workspace = document.querySelector("#workspace");
const welcome = document.querySelector("#welcome");
const library = document.querySelector("#library");
const libraryPlaceholder = document.querySelector("#library-placeholder");
const leaveStory = document.querySelector("#leave-story");
const pageControls = document.querySelector("#page-controls");
const previousPage = document.querySelector("#previous-page");
const nextPage = document.querySelector("#next-page");
const pageProgress = document.querySelector("#page-progress");
let displayedBook = null;
let currentPage = 0;
let returnTarget = createSection;
let sequelSource = null;
let draftPortrait = "";
let photoVersion = 0;
let generating = false;
const generationSteps = [
  "Собираем героев сказки…",
  "Придумываем волшебное место…",
  "Сочиняем приключение и добрый урок…",
  "Раскладываем историю по пяти страницам…",
  "Готовим сказку к чтению…",
];

const illustrations = [
  { file: "page-book.jpg", description: "Открытая книга, из которой поднимаются золотые звёзды." },
  { file: "page-lantern.jpg", description: "Зажжённый фонарик на пне среди фиолетовых цветов." },
  { file: "page-paths.jpg", description: "Две дорожки из золотых огоньков среди папоротников." },
  { file: "page-stardrop.jpg", description: "Золотая бумажная звезда на воде." },
  { file: "page-lights.jpg", description: "Бумажные фонарики отражаются в тихой воде." },
  { file: "page-moon.jpg", description: "Молодой месяц среди звёзд и облаков." },
];
const savedStoryPrefix = "moon-story:v1:";
const savedDate = new Intl.DateTimeFormat("ru", { dateStyle: "medium" });
const pluralRules = new Intl.PluralRules("ru");
const pageForms = { one: "страница", few: "страницы", many: "страниц" };

function pageCount(count) {
  return `${count} ${pageForms[pluralRules.select(count)]}`;
}

function readSavedBook(key) {
  try {
    const book = JSON.parse(localStorage.getItem(key));
    if (typeof book?.title === "string" && Number.isFinite(new Date(book.createdAt).getTime())
        && Number.isFinite(book.createdAt) && Array.isArray(book.paragraphs) && book.paragraphs.length > 0) {
      return { ...book, storageKey: key };
    }
  } catch {
    // A damaged entry should not hide the rest of the library.
  }
  return null;
}

const bookSearch = document.querySelector("#book-search");
const favorites = document.querySelector("#favorites");
const recent = document.querySelector("#recent");
const recentBooks = document.querySelector("#recent-books");
bookSearch.oninput = () => renderLibrary();
favorites.onclick = () => {
  const active = favorites.getAttribute("aria-pressed") !== "true";
  favorites.setAttribute("aria-pressed", String(active));
  favorites.textContent = active ? "★ Избранное" : "☆ Избранное";
  renderLibrary();
};

function libraryBooks() {
  return Object.keys(localStorage).filter(key => key.startsWith(savedStoryPrefix))
    .map(readSavedBook).filter(Boolean).sort((a,b) => b.createdAt - a.createdAt);
}

function sequelButton(book) {
  const button = document.createElement("button");
  button.className = "button-secondary";
  button.textContent = "Придумать продолжение";
  button.setAttribute("aria-label", "Придумать продолжение — " + book.title);
  button.onclick = () => startSequel(book);
  return button;
}

function renderLibrary() {
  let books;
  try {
    books = libraryBooks();
  } catch {
    libraryEmpty.textContent = "Не удалось открыть сохранённые сказки в этом браузере.";
    libraryPlaceholder.hidden = false;
    savedStories.hidden = true;
    return;
  }

  const latest = books.filter(storyHeroSettings).slice(0, 3);
  recent.hidden = !latest.length;
  recentBooks.replaceChildren(...latest.map(book => {
    const row = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = book.title;
    row.append(title, sequelButton(book));
    return row;
  }));
  const total = books.length;
  const normalize = value => value.toLowerCase().replaceAll("ё", "е");
  const query = normalize(bookSearch.value.trim());
  const starred = favorites.getAttribute("aria-pressed") === "true";
  books = books.filter(book => {
    const settings = book.settings || {};
    return (!starred || book.favorite) && normalize([book.title, settings.heroName,
      settings.customHero, heroes[settings.hero]?.kind].join(" ")).includes(query);
  });
  document.querySelector("#book-count").textContent = total ? "Показано " + books.length + " из " + total : "";
  const items = books.map((book) => {
    const item = document.createElement("li");
    const open = document.createElement("button");
    open.type = "button";
    open.className = "saved-story";
    const cover = document.createElement("img");
    cover.src = `./assets/${storyIllustration(0, book.paragraphs.length).file}`;
    cover.alt = "";
    cover.width = cover.height = 56;
    cover.loading = "lazy";
    if (book.artAt || book.settings?.hero === "child") {
      loadSceneImages(book).then(images => { if (images[0]) cover.src = images[0]; });
    }

    const details = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = book.title;
    details.append(title);

    const date = document.createElement("time");
    date.dateTime = new Date(book.createdAt).toISOString();
    date.textContent = savedDate.format(book.createdAt);
    details.append(date);
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";
    open.append(cover, details, arrow);
    open.addEventListener("click", () => {
      returnTarget = open;
      showStory(book);
    });
    const star = document.createElement("button");
    star.className = "star button-quiet";
    star.textContent = book.favorite ? "★" : "☆";
    star.setAttribute("aria-label", "Избранное — " + book.title);
    star.setAttribute("aria-pressed", String(Boolean(book.favorite)));
    star.onclick = () => {
      book.favorite = !book.favorite;
      book.favoriteAt = Math.max(Date.now(), (book.favoriteAt || 0) + 1);
      const message = saveStory(book);
      if (message.startsWith("Не удалось")) document.querySelector("#book-count").textContent = message;
    };
    item.append(open, star);
    if (storyHeroSettings(book)) item.append(sequelButton(book));
    return item;
  });
  savedStories.replaceChildren(...items);
  savedStories.hidden = items.length === 0;
  libraryEmpty.textContent = query ? "Ничего не найдено. Попробуйте другое название или имя."
    : starred ? "Нажмите ☆ рядом со сказкой, чтобы добавить её в избранное." : "Здесь появятся ваши сказки.";
  libraryPlaceholder.hidden = items.length > 0;
}

function saveStory(book) {
  try {
    const createdAt = book.createdAt ?? Date.now();
    const suffix = crypto.getRandomValues(new Uint32Array(2)).join("-");
    const key = book.storageKey ?? `${savedStoryPrefix}${createdAt}-${suffix}`;
    localStorage.setItem(key, JSON.stringify({ ...book, storageKey: undefined, createdAt }));
    book.storageKey = key;
    book.createdAt = createdAt;
    window.dispatchEvent(new Event("talely-change"));
  } catch {
    return "Не удалось сохранить сказку в этом браузере.";
  }
  renderLibrary();
  return "Сказка сохранена в разделе «Мои сказки».";
}

function updateCustomFields() {
  const { hero, heroName, world, lesson, customHero, customWorld, customTheme } = form.elements;
  const isChild = hero.value === "child";
  childPhoto.disabled = !isChild;
  childPhoto.required = isChild && !draftPortrait;
  photoField.hidden = !isChild;
  heroName.disabled = hero.value === "custom";
  heroName.parentElement.hidden = heroName.disabled;
  heroName.required = isChild;
  heroName.pattern = isChild ? ".*\\S.*" : ".*";
  heroName.placeholder = isChild ? "Имя ребёнка" : "Например, Рыжик";
  nameLabel.textContent = isChild ? "Имя ребёнка" : "Имя героя";
  nameOptional.hidden = isChild;
  for (const button of submitButtons) button.disabled = generating;
  customHero.disabled = hero.value !== "custom";
  customWorld.disabled = world.value !== "custom";
  customTheme.disabled = lesson.value !== "custom";
  customHero.parentElement.hidden = customHero.disabled;
  customWorld.parentElement.hidden = customWorld.disabled;
  customTheme.parentElement.hidden = customTheme.disabled;
}

function updatePortrait(portrait) {
  draftPortrait = portrait;
  photoControls.hidden = !portrait;
  if (portrait) photoPreview.src = portrait;
  else photoPreview.removeAttribute("src");
  updateCustomFields();
}

async function preparePortrait(file) {
  const url = URL.createObjectURL(file);
  try {
    const photo = await loadBookImage(url);
    const size = Math.min(photo.naturalWidth, photo.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 432;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f4e3c4";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, (photo.naturalWidth - size) / 2, (photo.naturalHeight - size) / 2,
      size, size, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", .85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

childPhoto.addEventListener("change", async () => {
  const file = childPhoto.files[0];
  if (!file) return;
  const version = ++photoVersion;
  updatePortrait("");
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
  if (file.type && !allowedTypes.includes(file.type)) {
    photoStatus.textContent = "Выберите фотографию в формате JPG, PNG, WebP или HEIC.";
    childPhoto.value = "";
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    photoStatus.textContent = "Выберите фотографию размером до 20 МБ.";
    childPhoto.value = "";
    return;
  }
  photoStatus.textContent = "Готовим портрет…";
  try {
    const portrait = await preparePortrait(file);
    if (version !== photoVersion) return;
    if (!isBookPortrait(portrait)) throw new Error("Cannot encode portrait");
    updatePortrait(portrait);
    photoStatus.textContent = "Фото готово.";
  } catch {
    if (version !== photoVersion) return;
    photoStatus.textContent = "Фото не удалось открыть. Попробуйте JPG, PNG или WebP.";
    childPhoto.value = "";
  }
});

document.querySelector("#remove-photo").addEventListener("click", () => {
  photoVersion++;
  childPhoto.value = "";
  photoStatus.textContent = "";
  updatePortrait("");
  childPhoto.focus();
});

form.addEventListener("change", updateCustomFields);
window.addEventListener("pageshow", updateCustomFields);
window.addEventListener("pageshow", renderLibrary);
window.addEventListener("storage", (event) => {
  if (event.key === null || event.key.startsWith(savedStoryPrefix)) renderLibrary();
});
updateCustomFields();
renderLibrary();

function storyIllustration(index, count) {
  return index === count - 1 ? illustrations.at(-1) : illustrations[index % (illustrations.length - 1)];
}

function showHome(target) {
  resetPdf();
  story.hidden = true;
  displayedBook = null;
  const shelf = target === library || library.contains(target);
  library.hidden = !shelf;
  createSection.hidden = welcome.hidden = shelf;
  workspace.classList.toggle("shelf", shelf);
  for (const link of masthead.querySelectorAll("nav a")) {
    if ((link.hash === "#library") === shelf) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  workspace.hidden = false;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest" });
}

for (const link of document.querySelectorAll('a[href="#create"], a[href="#library"], a[href="#top"]')) {
  link.addEventListener("click", event => {
    event.preventDefault();
    history.replaceState(null, "", link.hash);
    const target = document.querySelector(link.hash);
    showHome(target);
    target.scrollIntoView({block:"start"});
  });
}

if (location.hash === "#library") showHome(library);
leaveStory.addEventListener("click", () => showHome(returnTarget.isConnected ? returnTarget : library));

function goToPage(index, focus = false) {
  const pages = Array.from(bookPages.children);
  currentPage = index;
  for (const [position, page] of pages.entries()) page.hidden = position !== index;
  pageControls.hidden = pages.length < 2;
  pageProgress.textContent = `${index + 1} / ${pages.length}`;
  previousPage.disabled = index === 0;
  nextPage.disabled = index === pages.length - 1;
  afterword.hidden = index !== pages.length - 1;
  if (focus) {
    pages[index].querySelector(".page-text").focus({ preventScroll: true });
    pages[index].scrollIntoView({ block: "start" });
  }
}

previousPage.addEventListener("click", () => goToPage(currentPage - 1, true));
nextPage.addEventListener("click", () => goToPage(currentPage + 1, true));
story.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.matches("input")) return;
  if (event.key === "Escape") {
    leaveStory.click();
  } else if (event.key === "ArrowLeft" && !pageControls.hidden && !previousPage.disabled) {
    event.preventDefault();
    previousPage.click();
  } else if (event.key === "ArrowRight" && !pageControls.hidden && !nextPage.disabled) {
    event.preventDefault();
    nextPage.click();
  }
});

function showStory(book, status = "", autoDraw = false) {
  const { title, paragraphs, moral, question, activity, settings } = book;
  resetPdf();
  displayedBook = book;
  leaveStory.textContent = returnTarget === createSection ? "← К настройкам сказки" : "← К моим сказкам";
  storyTitle.textContent = title;
  storyStatus.textContent = status;
  const words = paragraphs.join(" ").match(/\p{L}+(?:[-‑]\p{L}+)*/gu) ?? [];
  const wordForm = { one: "слово", few: "слова", many: "слов" };
  const wordUnit = wordForm[pluralRules.select(words.length)];
  storyLength.textContent = `${pageCount(paragraphs.length)} · ${words.length} ${wordUnit}`;

  const pages = paragraphs.map((text, index) => {
    const page = pageTemplate.content.cloneNode(true);
    const illustration = storyIllustration(index, paragraphs.length);
    const picture = page.querySelector(".scene-image");
    if (book.scenes) page.querySelector(".book-art").hidden = true;
    else picture.src = `./assets/${illustration.file}`;
    picture.alt = illustration.description;
    if (settings) {
      const art = page.querySelector(".book-art");
      art.dataset.hero = settings.hero;
      art.dataset.world = settings.world;
      art.dataset.genre = settings.genre;
      const foreground = settings.hero === "custom" ? "компас и карта" : heroes[settings.hero]?.kind;
      if (foreground) picture.alt += ` На переднем плане — ${foreground}.`;
    }
    page.querySelector("p").textContent = text;
    page.querySelector(".page-number").textContent = String(index + 1);
    page.querySelector(".page-number").hidden = paragraphs.length > 1;
    return page;
  });
  bookPages.replaceChildren(...pages);
  moralText.textContent = moral;
  discussionQuestion.textContent = question;
  discussionActivity.textContent = activity;
  printActions.hidden = false;
  printStatus.textContent = "";
  prepareSceneControls(book, autoDraw);
  goToPage(0);
  continueStory.hidden = !storyHeroSettings(book);
  welcome.hidden = true;
  workspace.hidden = true;
  story.hidden = false;
  story.focus({ preventScroll: true });
  story.scrollIntoView({ block: "start" });
}

function storyHeroSettings(book) {
  if (book.settings) return book.settings;

  // Books saved before sequels contain the hero in the first sentence.
  const opening = book.paragraphs[0] ?? "";
  const named = opening.match(/^Знакомьтесь, (.+?) — (.+?)\./u);
  const kind = named?.[2] ?? opening.match(/^Знакомьтесь, это (.+?)\./u)?.[1];
  if (!kind) return null;
  const preset = Object.keys(heroes).find((key) => heroes[key].kind === kind);
  const customWorld = opening.match(/Всё начинается здесь — (.+?)\./u)?.[1];
  const world = customWorld ? "custom" : Object.keys(worlds).find((key) => {
    const { home } = worlds[key];
    return home && opening.includes(home);
  });
  return { hero: preset || "custom", heroName: named?.[1] ?? "", customHero: preset ? "" : kind, world, customWorld };
}

continueStory.addEventListener("click", () => startSequel(displayedBook));

function nextPart(source) {
  let latest = source.part;
  try {
    for (const book of libraryBooks()) {
      if (book.seriesId === source.seriesId && Number.isSafeInteger(book.part)) {
        latest = Math.max(latest, book.part);
      }
    }
  } catch {
    // The open book still has its own part number if storage is unavailable.
  }
  const part = latest + 1;
  return { seriesId: source.seriesId, seriesTitle: source.title, part,
    title: `${source.title} · Часть ${part}` };
}

function startSequel(book) {
  history.replaceState(null, "", "#create");
  const settings = storyHeroSettings(book);
  if (!settings) return;
  const { hero, heroName, customHero, world, customWorld, genre, lesson } = settings;
  for (const [field, value] of Object.entries({ hero, heroName, customHero, world, customWorld, genre })) {
    form.elements[field].value = value ?? (field === "genre" ? "bedtime" : field === "world" ? "forest" : "");
  }
  if (hero === "custom" && heroName) form.elements.customHero.value = [customHero, heroName].join(" ");
  form.elements.lesson.value = lesson === "help" ? "turns" : "help";
  form.elements.customTheme.value = "";
  photoVersion++;
  childPhoto.value = "";
  photoStatus.textContent = "";
  updatePortrait(hero === "child" && isBookPortrait(book.portrait) ? book.portrait : "");
  sequelSource = {
    title: book.seriesTitle || book.title,
    seriesId: book.seriesId || book.storageKey || crypto.randomUUID(),
    part: book.part || 1,
    heroName,
  };
  sequelCaption.textContent = `${nextPart(sequelSource).title}. Выберите тему нового приключения.`;
  sequelNote.hidden = false;
  showHome(createSection);
  createSection.scrollIntoView({ block: "start" });
}

function endSequel() {
  sequelSource = null;
  sequelNote.hidden = true;
}

clearSequel.addEventListener("click", () => {
  endSequel();
  createSection.focus();
});

function openAndSave(book) {
  showStory(book, saveStory(book), true);
  endSequel();
}


const connectionMessage = "Не удалось связаться с сервером. Проверьте интернет и нажмите «Создать сказку» ещё раз.";
let pendingStory = null;
let wakingServer = null;

async function storyFetch(options, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let response, data;
  try {
    response = await fetch(storyEndpoint, { ...options, signal: controller.signal });
    data = await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
  if (data?.error) throw new Error(data.error);
  return response.ok ? data : null;
}

function wakeServer() {
  wakingServer ??= storyFetch({cache: "no-store"}, 20000)
    .finally(() => { wakingServer = null; });
  return wakingServer;
}

// Start the free server while the reader is still choosing the hero.
form.addEventListener("focusin", () => wakeServer().catch(() => {}), { once: true });

async function requestStory(settings, source, access) {
  const payload = { settings, sequel: source && { title: source.title, heroName: source.heroName } };
  const signature = JSON.stringify(payload);
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  generationStatus.textContent = "Подключаемся к серверу…";
  let service;
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) {
      generationStatus.textContent = "Сервер просыпается. После перерыва это может занять около минуты…";
      await pause(Math.min(attempt * 2000, 10000));
    }
    service = await wakeServer();
    if (typeof service?.available === "boolean") break;
  }
  if (typeof service?.available !== "boolean") throw new Error(connectionMessage);
  if (!service.available) throw new Error("Сервер генерации ещё не настроен.");
  if (!service.instance) throw new Error("Сервер обновляется. Повторите попытку через минуту.");
  if (pendingStory?.signature !== signature || pendingStory.expires <= Date.now() ||
      pendingStory.instance !== service.instance) {
    const requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
    pendingStory = { signature, requestId, instance: service.instance, expires: Date.now() + 270000 };
  }
  const body = JSON.stringify({ ...payload, requestId: pendingStory.requestId, instance: service.instance });
  const start = Date.now();
  let failures = 0;
  while (Date.now() < Math.min(start + 210000, pendingStory.expires)) {
    const step = Math.floor((Date.now() - start) / 4500);
    generationStatus.textContent = failures ? "Восстанавливаем связь со сказкой…" : generationSteps[step % generationSteps.length];
    let result;
    try {
      result = await storyFetch({
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Talely-Access": access },
        body,
      }, 16000);
    } catch (error) {
      pendingStory = null;
      throw error;
    }
    if (result?.book) {
      pendingStory = null;
      return result.book;
    }
    if (result?.pending) {
      failures = 0;
      continue;
    }
    if (++failures >= 5) break;
    generationStatus.textContent = "Связь прервалась. Подключаемся снова…";
    await pause(failures * 1500);
  }
  throw new Error(connectionMessage);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (generating) return;
  returnTarget = createSection;
  const settings = Object.fromEntries(new FormData(form));
  if (settings.hero === "child" && (!draftPortrait || !settings.heroName.trim())) return;
  const portrait = draftPortrait;
  const source = sequelSource;
  const access = storyAccess.value.trim();
  if (!/^[\x21-\x7e]{16,128}$/.test(access)) {
    generationError.textContent = "Введите код доступа к генерации.";
    storyAccess.focus();
    return;
  }
  generating = true;
  updateCustomFields();
  generationError.textContent = "";
  generationProgress.hidden = false;
  try {
    const book = { ...await requestStory(settings, source, access), settings };
    if (source) Object.assign(book, nextPart(source));
    if (settings.hero === "child") book.portrait = portrait;
    sceneAccess.value = access;
    generationError.textContent = "";
    openAndSave(book);
  } catch (error) {
    generationError.textContent = error instanceof TypeError ? connectionMessage : error.message || "Не удалось сочинить сказку. Попробуйте ещё раз.";
  } finally {
    generationProgress.hidden = true;
    generating = false;
    updateCustomFields();
  }
});

function resetPdf() {
  if (pdfState?.url) URL.revokeObjectURL(pdfState.url);
  clearTimeout(pdfState?.timer);
  pdfState = null;
  pdfOptions.hidden = true;
  pdfLocal.removeAttribute("href");
  pdfTransfer.open = false;
  pdfCode.value = "";
  prepareLink.hidden = prepareLink.disabled = false;
  telegramPdf.hidden = true;
  downloadBook.hidden = downloadBook.disabled = false;
  printStatus.textContent = "";
}

function presentPdf(state, pdf, name) {
  state.file = new File([pdf], name, {type:"application/pdf"});
  state.url = URL.createObjectURL(state.file);
  pdfLocal.href = state.url;
  pdfLocal.download = name;
  let supportsFiles = false;
  try {
    supportsFiles = !!navigator.share && !!navigator.canShare?.({ files: [state.file] });
  } catch {}
  pdfShare.hidden = !supportsFiles;
  pdfHelp.textContent = supportsFiles
    ? "Нажмите «Поделиться PDF», чтобы отправить книгу или выбрать «Сохранить в Файлы» на iPhone."
    : "Если откроется просмотр PDF, нажмите значок «Поделиться» и выберите приложение или «Сохранить в Файлы».";
  const tg = window.Telegram?.WebApp;
  const inTelegram = document.documentElement.classList.contains("telegram-demo");
  pdfTransfer.hidden = !inTelegram || !tg?.openTelegramLink;
  pdfTransfer.open = !pdfTransfer.hidden && !supportsFiles;
  saveTelegram.hidden = !tg?.downloadFile || !tg.isVersionAtLeast("8.0");
  pdfCode.parentElement.hidden = !!(sceneAccess.value || storyAccess.value);
  downloadBook.hidden = true;
  pdfOptions.hidden = false;
  printStatus.textContent = "PDF готов. Выберите способ сохранения или отправки.";
  (supportsFiles ? pdfShare : pdfLocal).focus({preventScroll:true});
}

pdfShare.onclick = async () => {
  const state = pdfState;
  if (!state?.file) return;
  try {
    await navigator.share({ files: [state.file], title: state.file.name });
    if (pdfState === state) printStatus.textContent = "";
  } catch (error) {
    if (pdfState !== state || error.name === "AbortError") return;
    if (!pdfTransfer.hidden) pdfTransfer.open = true;
    printStatus.textContent = "Меню недоступно. Выберите другой способ сохранения.";
  }
};

prepareLink.onclick = async () => {
  const state = pdfState;
  if (!state?.file) return;
  const access = (pdfCode.value || sceneAccess.value || storyAccess.value).trim();
  if (!access) { pdfCode.parentElement.hidden = false; pdfCode.focus(); return; }
  prepareLink.disabled = true;
  printStatus.textContent = "Готовим временную ссылку…";
  try {
    const endpoint = new URL(storyEndpoint.replace(/stories$/, "pdf"), location.href);
    const response = await fetch(endpoint, { method:"POST", body:state.file,
      headers:{"Content-Type":"application/pdf","X-Talely-Access":access} });
    const data = await response.json();
    if (state !== pdfState) return;
    if (!response.ok) {
      if (response.status === 401) pdfCode.parentElement.hidden = false;
      printStatus.textContent = data.error || "Не удалось создать ссылку.";
      return;
    }
    if (!/^\/books\/[a-f0-9]{64}\.pdf$/.test(data.link)) throw new Error();
    state.link = new URL(data.link, endpoint).href;
    state.expires = Date.now() + data.lifetime;
    prepareLink.hidden = true;
    telegramPdf.hidden = false;
    printStatus.textContent = "Ссылка готова и действует 5 минут.";
    state.timer = setTimeout(expirePdfLink, data.lifetime);
  } catch {
    if (state === pdfState) printStatus.textContent = "Не удалось создать ссылку. Проверьте соединение и повторите попытку.";
  } finally {
    if (state === pdfState) prepareLink.disabled = false;
  }
};

function expirePdfLink() {
  if (!pdfState) return;
  pdfState.link = null;
  telegramPdf.hidden = true;
  prepareLink.hidden = false;
  printStatus.textContent = "Ссылка истекла. Можно создать новую.";
}

function useTelegramPdf(download) {
  const state = pdfState;
  if (!state?.link || Date.now() >= state.expires) return expirePdfLink();
  const tg = window.Telegram.WebApp;
  try {
    if (download) tg.downloadFile({url:state.link, file_name:state.file.name});
    else tg.openTelegramLink("https://t.me/share/url?url=" + encodeURIComponent(state.link)
      + "&text=" + encodeURIComponent("Сказка в PDF. Ссылка действует 5 минут с момента создания."));
  } catch {
    printStatus.textContent = "Telegram не открыл меню. Попробуйте «Скачать PDF».";
  }
}
saveTelegram.onclick = () => useTelegramPdf(true);
sendTelegram.onclick = () => useTelegramPdf(false);

downloadBook.addEventListener("click", async () => {
  const book = displayedBook;
  const state = pdfState = {};
  downloadBook.disabled = true;
  printStatus.textContent = "Готовим PDF…";
  try {
    const scenes = await getSceneImages(book);
    if (book.scenes && book.paragraphs.some((_, i) => !scenes[i])) {
      printStatus.textContent = "Дождитесь всех иллюстраций перед скачиванием PDF.";
      return;
    }
    const artwork = book.paragraphs.map((_, index) => scenes[index] ||
      `./assets/${storyIllustration(index, book.paragraphs.length).file}`);
    const pdf = await createPrintBook(book, artwork, scenes);
    if (state !== pdfState) return;
    const fileName = book.title.replace(/[^\p{L}\p{N}\s._-]/gu, "").trim() || "Лунная сказка";
    presentPdf(state, pdf, `${fileName}.pdf`);
  } catch {
    if (state === pdfState) printStatus.textContent = "Не удалось подготовить PDF. Попробуйте ещё раз.";
  } finally {
    if (state === pdfState) downloadBook.disabled = false;
  }
});

// Pair devices without sharing the generation password or sending the library key.
(() => {
  const field = id => document.getElementById(id);
  const secret = field("family-key");
  const password = field("sync-access");
  const status = field("sync-status");
  const storeKey = "talely:pair:v1";
  const utf = new TextEncoder();
  const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
  const digest = async text => hex(await crypto.subtle.digest("SHA-256", utf.encode(text)));
  let pair, busy = false, timer;
  try { pair = JSON.parse(localStorage.getItem(storeKey)); } catch {}
  function controls() {
    secret.value = pair?.key || "";
    secret.readOnly = !!pair;
    secret.type = "password";
    password.parentElement.hidden = !!pair;
    for (const id of ["new-key","connect"]) field(id).hidden = !!pair;
    for (const id of ["copy-key","disconnect","refresh-sync"]) field(id).hidden = !pair;
  }
  async function encrypt(value, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv}, key, utf.encode(JSON.stringify(value))));
    let raw = String.fromCharCode(...iv);
    for (let i=0; i<data.length; i+=8192) raw += String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(raw);
  }
  async function decrypt(body, key) {
    const bytes = Uint8Array.from(atob(body), c => c.charCodeAt(0));
    const data = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)}, key, bytes.subarray(12));
    return JSON.parse(new TextDecoder().decode(data));
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => sync(), 1200);
  }
  async function sync(candidate = pair) {
    if (!candidate || busy) return;
    if (drawingBook && pair) return;
    busy = true;
    field("disconnect").disabled = true;
    field("connect").disabled = true;
    try {
      const vault = await digest("vault:" + candidate.key);
      const key = await crypto.subtle.importKey("raw", utf.encode(candidate.key), "AES-GCM", false, ["encrypt","decrypt"]);
      async function request(action, params = {}) {
        const response = await fetch(storyEndpoint.replace(/stories$/, "library"), {
          method:"POST", headers:{"Content-Type":"application/json","X-Talely-Access":candidate.token},
          body:JSON.stringify({action,vault,...params}), signal:AbortSignal.timeout(90000)
        });
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      }
      if (!pair) status.textContent = "Подключаем библиотеку…";
      const index = await request("list");
      if (!pair) {
        localStorage.setItem(storeKey, JSON.stringify(candidate));
        pair = candidate;
        password.value = "";
        controls();
      }
      const local = new Map();
      for (const book of libraryBooks()) local.set(await digest(book.storageKey), book.storageKey);
      const ids = new Set([...Object.keys(index), ...local.keys()]);
      let changed = false;
      for (const id of ids) {
        let storageKey = local.get(id);
        const revision = index[id] || "";
        const stamp = "talely:rev:" + vault + id;
        const version = book => [book.favoriteAt || 0, book.artAt || 0].join("-");
        let book = storageKey && readSavedBook(storageKey);
        if (book && revision && localStorage.getItem(stamp) === revision + version(book)) continue;
        status.textContent = "Обновляем книги и иллюстрации…";
        let remote;
        if (revision) {
          remote = await decrypt((await request("get", {id, revision})).body, key);
          storageKey = remote.book.storageKey;
          if (!storageKey.startsWith(savedStoryPrefix) || await digest(storageKey) !== id ||
              !Array.isArray(remote.book.paragraphs) || !Array.isArray(remote.images)) throw new Error();
          book = readSavedBook(storageKey);
        }
        const original = book && version(book);
        const images = book ? await getSceneImages(book) : [];
        const merged = {...(book || remote.book)};
        if (remote && !drawingBook) {
          const incoming = remote.book;
          if (!book || (incoming.favoriteAt || 0) > (book.favoriteAt || 0)) {
            merged.favorite = incoming.favorite;
            merged.favoriteAt = incoming.favoriteAt;
          }
          let artChanged = false;
          remote.images.forEach((image, i) => {
            if (isSceneImage(image) && (!images[i] || (incoming.artAt || 0) > (book?.artAt || 0))) {
              images[i] = image;
              artChanged = true;
            }
          });
          if (artChanged && !await saveSceneImages(merged, images)) throw new Error("quota");
          merged.artAt = Math.max(incoming.artAt || 0, book?.artAt || 0);
          const fresh = readSavedBook(storageKey);
          if (fresh && version(fresh) !== original) { schedule(); continue; }
          localStorage.setItem(storageKey, JSON.stringify(merged));
          changed = true;
        } else if (remote) { schedule(); return; }
        let next = revision;
        if (!remote || version(merged) !== version(remote.book) ||
            images.filter(Boolean).length > remote.images.filter(Boolean).length) {
          const body = await encrypt({book:merged,images}, key);
          next = (await request("put", {id, revision, body})).revision;
        }
        localStorage.setItem(stamp, next + version(merged));
      }
      if (changed) renderLibrary();
      status.textContent = "Синхронизация включена · " + new Date().toLocaleTimeString("ru", {hour:"2-digit",minute:"2-digit"});
    } catch (error) {
      renderLibrary();
      if (error.message === "409") schedule();
      status.textContent = error.message === "401" ? "Проверьте код доступа к генерации."
        : error.message === "413" || error.message === "quota" || error.name === "QuotaExceededError"
        ? "Не хватает места для всех книг. Сохраните важные сказки в PDF."
        : "Синхронизация прервалась. Локальные книги доступны. Повторите попытку.";
    } finally {
      busy = false;
      field("disconnect").disabled = field("connect").disabled = false;
    }
  }
  field("new-key").onclick = () => {
    secret.value = hex(crypto.getRandomValues(new Uint8Array(16)));
    secret.type = "text";
    status.textContent = "Ключ создан. Введите код доступа и нажмите «Подключить».";
    password.value ||= storyAccess.value;
  };
  field("connect").onclick = async () => {
    const key = secret.value.trim().toLowerCase();
    const code = password.value.trim() || storyAccess.value.trim();
    if (!/^[a-f0-9]{32}$/.test(key)) return status.textContent = "Создайте ключ или вставьте его целиком.";
    if (!code && location.origin === sceneApi.dataset.origin) return status.textContent = "Введите код доступа к генерации.";
    await sync({key, token: await digest("library:" + code)});
  };
  field("copy-key").onclick = async () => {
    try {
      await navigator.clipboard.writeText(pair.key);
      status.textContent = "Ключ скопирован. Вставьте его на втором устройстве.";
    } catch { secret.type = "text"; secret.select(); status.textContent = "Скопируйте выделенный ключ."; }
  };
  field("disconnect").onclick = () => {
    localStorage.removeItem(storeKey);
    pair = null;
    controls();
    status.textContent = "Устройство отключено. Книги остались в браузере.";
  };
  field("refresh-sync").onclick = () => sync();
  window.addEventListener("talely-change", schedule);
  window.addEventListener("online", schedule);
  window.addEventListener("storage", event => {
    if (event.key === storeKey || event.key === null) location.reload();
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
  setInterval(() => { if (!document.hidden) sync(); }, 30000);
  controls();
  sync();
})();
