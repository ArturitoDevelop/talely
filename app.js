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
  const { hero, world, customHero, customWorld } = form.elements;
  customHero.disabled = hero.value !== "custom";
  customWorld.disabled = world.value !== "custom";
  customHero.parentElement.hidden = customHero.disabled;
  customWorld.parentElement.hidden = customWorld.disabled;
}

form.addEventListener("change", updateCustomFields);
window.addEventListener("pageshow", updateCustomFields);
window.addEventListener("pageshow", renderLibrary);
window.addEventListener("storage", (event) => {
  if (event.key === null || event.key.startsWith(savedStoryPrefix)) renderLibrary();
});
updateCustomFields();
renderLibrary();

function showStory({ title, paragraphs, moral, question, activity }, status = "") {
  storyTitle.textContent = title;
  storyStatus.textContent = status;
  const words = paragraphs.join(" ").match(/\p{L}+(?:[-‑]\p{L}+)*/gu) ?? [];
  const wordForm = { one: "слово", few: "слова", many: "слов" };
  const wordUnit = wordForm[new Intl.PluralRules("ru").select(words.length)];
  storyLength.textContent = `${paragraphs.length} страниц · ${words.length} ${wordUnit}`;

  const pages = paragraphs.map((text, index) => {
    const page = pageTemplate.content.cloneNode(true);
    const illustration = index === paragraphs.length - 1 ? illustrations.at(-1) : illustrations[index];
    const picture = page.querySelector("img");
    picture.src = `./assets/${illustration.file}`;
    picture.alt = illustration.description;
    page.querySelector("h3").textContent = `Страница ${index + 1}`;
    page.querySelector("p").textContent = text;
    return page;
  });
  bookPages.replaceChildren(...pages);
  moralText.textContent = moral;
  discussionQuestion.textContent = question;
  discussionActivity.textContent = activity;
  story.hidden = false;
  story.focus({ preventScroll: true });
  story.scrollIntoView({ block: "start" });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const book = createStory(Object.fromEntries(new FormData(form)));
  showStory(book, saveStory(book));
});
