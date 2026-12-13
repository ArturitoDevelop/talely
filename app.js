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
const previewActions = document.querySelector("#preview-actions");
const afterword = document.querySelector("#story-afterword");
const savePreview = document.querySelector("#save-preview");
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
let showingPreview = false;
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

function renderLibrary() {
  let books;
  try {
    books = Object.keys(localStorage)
      .filter((key) => key.startsWith(savedStoryPrefix))
      .map(readSavedBook)
      .filter(Boolean)
      .sort((first, second) => second.createdAt - first.createdAt);
  } catch {
    libraryEmpty.textContent = "Не удалось открыть сохранённые сказки в этом браузере.";
    libraryPlaceholder.hidden = false;
    savedStories.hidden = true;
    return;
  }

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
    item.append(open);
    return item;
  });
  savedStories.replaceChildren(...items);
  savedStories.hidden = items.length === 0;
  libraryEmpty.textContent = "Здесь появятся сказки, которые вы создадите в этом браузере.";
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
  story.hidden = true;
  displayedBook = null;
  welcome.hidden = false;
  workspace.hidden = false;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest" });
}

for (const link of document.querySelectorAll('a[href="#create"], a[href="#library"], a[href="#top"]')) {
  link.addEventListener("click", () => {
    const target = document.querySelector(link.hash);
    showHome(target === masthead ? link : target);
  });
}

leaveStory.addEventListener("click", () => showHome(returnTarget.isConnected ? returnTarget : library));

function goToPage(index, focus = false) {
  const pages = Array.from(bookPages.children);
  currentPage = index;
  for (const [position, page] of pages.entries()) page.hidden = position !== index;
  pageControls.hidden = showingPreview || pages.length < 2;
  pageProgress.textContent = `${index + 1} / ${pages.length}`;
  previousPage.disabled = index === 0;
  nextPage.disabled = index === pages.length - 1;
  afterword.hidden = showingPreview || index !== pages.length - 1;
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

function showStory(book, status = "", preview = false) {
  const { title, paragraphs, moral, question, activity, settings } = book;
  displayedBook = book;
  showingPreview = preview;
  leaveStory.textContent = returnTarget === createSection ? "← К настройкам сказки" : "← К моим сказкам";
  storyTitle.textContent = title;
  storyStatus.textContent = status;
  const words = paragraphs.join(" ").match(/\p{L}+(?:[-‑]\p{L}+)*/gu) ?? [];
  const wordForm = { one: "слово", few: "слова", many: "слов" };
  const wordUnit = wordForm[pluralRules.select(words.length)];
  storyLength.textContent = preview
    ? "Предпросмотр первой страницы"
    : `${pageCount(paragraphs.length)} · ${words.length} ${wordUnit}`;

  const pages = (preview ? paragraphs.slice(0, 1) : paragraphs).map((text, index) => {
    const page = pageTemplate.content.cloneNode(true);
    const illustration = storyIllustration(index, paragraphs.length);
    const picture = page.querySelector(".scene-image");
    picture.src = `./assets/${illustration.file}`;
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
    page.querySelector(".page-number").hidden = !preview && paragraphs.length > 1;
    return page;
  });
  bookPages.replaceChildren(...pages);
  moralText.textContent = moral;
  discussionQuestion.textContent = question;
  discussionActivity.textContent = activity;
  previewActions.hidden = !preview;
  printActions.hidden = preview;
  printStatus.textContent = "";
  prepareSceneControls(book, preview);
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

continueStory.addEventListener("click", () => {
  const settings = storyHeroSettings(displayedBook);
  if (!settings) return;
  const { hero, heroName, customHero, world, customWorld, genre, lesson } = settings;
  for (const [field, value] of Object.entries({ hero, heroName, customHero, world, customWorld, genre })) {
    if (value !== undefined) form.elements[field].value = value;
  }
  form.elements.lesson.value = lesson === "help" ? "turns" : "help";
  form.elements.customTheme.value = "";
  photoVersion++;
  childPhoto.value = "";
  photoStatus.textContent = "";
  updatePortrait(hero === "child" && isBookPortrait(displayedBook.portrait) ? displayedBook.portrait : "");
  sequelSource = { ...settings, title: displayedBook.title };
  sequelCaption.textContent = `Продолжение сказки «${sequelSource.title}». Выберите тему нового приключения.`;
  sequelNote.hidden = false;
  showHome(createSection);
  createSection.scrollIntoView({ block: "start" });
});

function endSequel() {
  sequelSource = null;
  sequelNote.hidden = true;
}

clearSequel.addEventListener("click", () => {
  endSequel();
  createSection.focus();
});

function openAndSave(book) {
  showStory(book, saveStory(book));
  endSequel();
}

savePreview.addEventListener("click", () => openAndSave(displayedBook));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (generating) return;
  returnTarget = createSection;
  const settings = Object.fromEntries(new FormData(form));
  if (settings.hero === "child" && (!draftPortrait || !settings.heroName.trim())) return;
  const preview = event.submitter?.value === "preview";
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
  let step = 0;
  generationStatus.textContent = generationSteps[step];
  const progressTimer = setInterval(() => {
    step = (step + 1) % generationSteps.length;
    generationStatus.textContent = generationSteps[step];
  }, 4500);
  try {
    const response = await fetch(storyEndpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Talely-Access": access },
      body: JSON.stringify({ settings, sequel: sequelSource }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.book) throw new Error(result?.error || "Не удалось связаться с сервером сказок.");
    const book = { ...result.book, settings };
    if (settings.hero === "child") book.portrait = draftPortrait;
    sceneAccess.value = access;
    generationError.textContent = "";
    if (preview) showStory(book, "", true);
    else openAndSave(book);
  } catch (error) {
    generationError.textContent = error.message || "Не удалось сочинить сказку. Попробуйте ещё раз.";
  } finally {
    clearInterval(progressTimer);
    generationProgress.hidden = true;
    generating = false;
    updateCustomFields();
  }
});

downloadBook.addEventListener("click", async () => {
  const book = displayedBook;
  downloadBook.disabled = true;
  printStatus.textContent = "Готовим PDF…";
  try {
    const scenes = await getSceneImages(book);
    const artwork = book.paragraphs.map((_, index) => scenes[index] ||
      `./assets/${storyIllustration(index, book.paragraphs.length).file}`);
    const pdf = await createPrintBook(book, artwork, scenes);
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    link.href = url;
    const fileName = book.title.replace(/[^\p{L}\p{N}\s._-]/gu, "").trim() || "Лунная сказка";
    link.download = `${fileName}.pdf`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (displayedBook === book) printStatus.textContent = "PDF готов.";
  } catch {
    if (displayedBook === book) printStatus.textContent = "Не удалось подготовить PDF. Попробуйте ещё раз.";
  } finally {
    downloadBook.disabled = false;
  }
});
