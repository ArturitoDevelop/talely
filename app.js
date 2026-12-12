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
const previewActions = document.querySelector("#preview-actions");
const afterword = document.querySelector("#story-afterword");
const savePreview = document.querySelector("#save-preview");
const continueStory = document.querySelector("#continue-story");
const clearSequel = document.querySelector("#clear-sequel");
const sequelNote = document.querySelector("#sequel-note");
const sequelCaption = document.querySelector("#sequel-caption");
let displayedBook = null;
let sequelSource = null;

const illustrations = [
  { file: "page-book.jpg", description: "Открытая книга, из которой поднимаются золотые звёзды." },
  { file: "page-lantern.jpg", description: "Зажжённый фонарик на пне среди фиолетовых цветов." },
  { file: "page-paths.jpg", description: "Две дорожки из золотых огоньков среди папоротников." },
  { file: "page-stardrop.jpg", description: "Золотая бумажная звезда на воде." },
  { file: "page-lights.jpg", description: "Бумажные фонарики отражаются в тихой воде." },
  { file: "page-moon.jpg", description: "Молодой месяц среди звёзд и облаков." },
];
const savedStoryPrefix = "moon-story:v1:";
const savedDate = new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeStyle: "short" });

function renderLibrary() {
  let books;
  try {
    books = Object.keys(localStorage)
      .filter((key) => key.startsWith(savedStoryPrefix))
      .map((key) => JSON.parse(localStorage.getItem(key)))
      .filter((book) => book && Number.isFinite(book.createdAt) && Array.isArray(book.paragraphs))
      .sort((first, second) => second.createdAt - first.createdAt);
  } catch {
    libraryEmpty.textContent = "Не удалось открыть сохранённые сказки в этом браузере.";
    libraryEmpty.hidden = false;
    return;
  }

  const items = books.map((book) => {
    const item = document.createElement("li");
    const open = document.createElement("button");
    open.type = "button";
    open.className = "saved-story";
    open.append(document.createTextNode(book.title));
    open.addEventListener("click", () => showStory(book));

    const date = document.createElement("time");
    date.dateTime = new Date(book.createdAt).toISOString();
    date.textContent = savedDate.format(book.createdAt);
    open.append(date);
    item.append(open);
    return item;
  });
  savedStories.replaceChildren(...items);
  savedStories.hidden = items.length === 0;
  libraryEmpty.textContent = "Здесь появятся сказки, которые вы создадите в этом браузере.";
  libraryEmpty.hidden = items.length > 0;
}

function saveStory(book) {
  try {
    const createdAt = Date.now();
    const suffix = crypto.getRandomValues(new Uint32Array(2)).join("-");
    localStorage.setItem(`${savedStoryPrefix}${createdAt}-${suffix}`, JSON.stringify({ ...book, createdAt }));
  } catch {
    return "Не удалось сохранить сказку в этом браузере.";
  }
  renderLibrary();
  return "Сказка сохранена в разделе «Мои сказки».";
}

function updateCustomFields() {
  const { hero, world, lesson, customHero, customWorld, customTheme } = form.elements;
  customHero.disabled = hero.value !== "custom";
  customWorld.disabled = world.value !== "custom";
  customTheme.disabled = lesson.value !== "custom";
  customHero.parentElement.hidden = customHero.disabled;
  customWorld.parentElement.hidden = customWorld.disabled;
  customTheme.parentElement.hidden = customTheme.disabled;
}

form.addEventListener("change", updateCustomFields);
window.addEventListener("pageshow", updateCustomFields);
window.addEventListener("pageshow", renderLibrary);
window.addEventListener("storage", (event) => {
  if (event.key === null || event.key.startsWith(savedStoryPrefix)) renderLibrary();
});
updateCustomFields();
renderLibrary();

function showStory(book, status = "", preview = false) {
  const { title, paragraphs, moral, question, activity, settings } = book;
  displayedBook = book;
  storyTitle.textContent = title;
  storyStatus.textContent = status;
  const words = paragraphs.join(" ").match(/\p{L}+(?:[-‑]\p{L}+)*/gu) ?? [];
  const wordForm = { one: "слово", few: "слова", many: "слов" };
  const wordUnit = wordForm[new Intl.PluralRules("ru").select(words.length)];
  storyLength.textContent = preview
    ? `Предпросмотр · страница 1 из ${paragraphs.length}`
    : `${paragraphs.length} страниц · ${words.length} ${wordUnit}`;

  const pages = (preview ? paragraphs.slice(0, 1) : paragraphs).map((text, index) => {
    const page = pageTemplate.content.cloneNode(true);
    const illustration = index === paragraphs.length - 1 ? illustrations.at(-1) : illustrations[index];
    const picture = page.querySelector("img");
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
    page.querySelector("h3").textContent = `Страница ${index + 1}`;
    page.querySelector("p").textContent = text;
    return page;
  });
  bookPages.replaceChildren(...pages);
  moralText.textContent = moral;
  discussionQuestion.textContent = question;
  discussionActivity.textContent = activity;
  previewActions.hidden = !preview;
  afterword.hidden = preview;
  continueStory.hidden = !storyHeroSettings(book);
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
  sequelSource = { ...settings, title: displayedBook.title };
  sequelCaption.textContent = `Продолжение сказки «${sequelSource.title}». Выберите тему нового приключения.`;
  sequelNote.hidden = false;
  updateCustomFields();
  createSection.focus({ preventScroll: true });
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

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const settings = Object.fromEntries(new FormData(form));
  const book = { ...createStory({ ...settings, sequelSource }), settings };
  if (event.submitter?.value === "preview") {
    showStory(book, "", true);
  } else {
    openAndSave(book);
  }
});
