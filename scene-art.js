"use strict";

const scenePanel = document.querySelector("#scene-art-panel");
const sceneControls = document.querySelector("#scene-art-controls");
const sceneAccess = document.querySelector("#scene-art-access");
const sceneApi = document.querySelector('meta[name="talely-illustration-api"]');
const sceneEndpoint = location.origin === sceneApi.dataset.origin && sceneApi.content
  ? sceneApi.content : "./api/illustrations";
const drawScenes = document.querySelector("#draw-scenes");
const redrawGuide = document.querySelector("#redraw-guide");
const sceneStatus = document.querySelector("#scene-art-status");
const sceneImagesInMemory = new WeakMap();
let sceneDb;

let drawingBook = null;

function isSceneImage(source) {
  return typeof source === "string" && source.length <= 1_600_000
    && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(source);
}

function openSceneDb() {
  sceneDb ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("talely-scenes", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("books");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return sceneDb;
}

async function getSceneImages(book) {
  if (!sceneImagesInMemory.has(book)) sceneImagesInMemory.set(book, loadSceneImages(book));
  return sceneImagesInMemory.get(book);
}

async function loadSceneImages(book) {
  let images;
  try {
    const db = book.storageKey && await openSceneDb();
    if (db) {
      images = await new Promise((resolve, reject) => {
        const request = db.transaction("books").objectStore("books").get(book.storageKey);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
  } catch {
    // The full book is still readable when local image storage is unavailable.
  }
  return Array.isArray(images) ? images.slice(0, book.paragraphs.length)
    .map((image) => isSceneImage(image) ? image : null) : [];
}

async function saveSceneImages(book, images) {
  if (!book.storageKey) return false;
  try {
    const db = await openSceneDb();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("books", "readwrite");
      transaction.objectStore("books").put(images, book.storageKey);
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    return true;
  } catch {
    return false;
  }
}

function applySceneImages(book, images) {
  if (displayedBook !== book) return;
  for (const [index, page] of Array.from(bookPages.children).entries()) {
    if (!images[index]) continue;
    const art = page.querySelector(".book-art");
    art.hidden = false;
    delete art.dataset.hero;
    delete art.dataset.world;
    const picture = art.querySelector(".scene-image");
    picture.src = images[index];
    picture.alt = book.scenes?.[index] || `Нарисованная сцена ${index + 1} с главным героем`;
  }
}

function renderDrawButtons(book, images) {
  const count = images.filter(Boolean).length;
  const complete = count === book.paragraphs.length;
  sceneControls.hidden = complete || Boolean(drawingBook);
  drawScenes.textContent = count ? "Дорисовать страницы" : showingPreview ? "Нарисовать первую сцену" : "Нарисовать иллюстрации";
  drawScenes.hidden = showingPreview && !!images[0];
  drawScenes.disabled = !/^[\x21-\x7e]{16,128}$/.test(sceneAccess.value.trim());
  redrawGuide.hidden = count !== 1 || !images[0];
  redrawGuide.disabled = drawScenes.disabled;
  downloadBook.disabled = Boolean(book.scenes && !complete);
}

async function prepareSceneControls(book, preview, autoDraw) {
  sceneControls.hidden = true;
  sceneStatus.textContent = "";
  scenePanel.hidden = !book.settings?.hero || (book.settings.hero === "child" && !isBookPortrait(book.portrait));
  downloadBook.disabled = Boolean(book.scenes);
  if (scenePanel.hidden) return;
  const images = await getSceneImages(book);
  if (displayedBook !== book || preview !== showingPreview) return;
  applySceneImages(book, images);
  renderDrawButtons(book, images);
  const count = images.filter(Boolean).length;
  if (count === book.paragraphs.length) {
    sceneStatus.textContent = "Все иллюстрации готовы.";
    return;
  }
  if (drawingBook) {
    sceneStatus.textContent = "Дождитесь завершения текущего рисунка.";
    return;
  }
  if (autoDraw && !drawScenes.disabled) {
    if (!preview && images[0] && book.storageKey && await saveSceneImages(book, images)) {
      book.artAt = Date.now();
      saveStory(book);
    }
    if (displayedBook === book) return drawBookScenes();
    return;
  }
  sceneStatus.textContent = count ? `Готово иллюстраций: ${count} из ${book.paragraphs.length}.` : "Можно нарисовать сцены по тексту каждой страницы.";
}

sceneAccess.addEventListener("input", async () => {
  const book = displayedBook;
  if (!book) return;
  const images = await getSceneImages(book);
  if (displayedBook === book) renderDrawButtons(book, images);
});

async function requestScene(book, index, reference, access) {
  const { hero, customHero, world, customWorld, heroName } = book.settings;
  const name = hero === "child" && heroName?.trim();
  const redact = text => name ? text.replaceAll(name, "главный герой") : text;
  const scene = redact(book.paragraphs[index]);
  const description = redact(book.scenes?.[index] || "");
  const headers = { "Content-Type": "application/json" };
  if (access) headers["X-Talely-Access"] = access;
  const response = await fetch(sceneEndpoint, {
    method: "POST",
    headers,
    credentials: "same-origin",
    body: JSON.stringify({ portrait: hero === "child" ? book.portrait : undefined, reference, scene, description, hero, customHero, world, customWorld }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || "Сервер рисования временно недоступен. Попробуйте ещё раз.");
  if (!isSceneImage(result?.image)) throw new Error("Сервис вернул рисунок в неизвестном формате.");
  return result.image;
}

async function drawBookScenes(redraw = false) {
  const book = displayedBook;
  if (!book || drawingBook || sceneControls.hidden) return;
  const access = sceneAccess.value.trim();
  const preview = showingPreview;
  drawingBook = book;
  sceneControls.hidden = true;
  savePreview.disabled = true;
  const images = await getSceneImages(book);
  const indices = redraw ? [0] : book.paragraphs.map((_, index) => index)
    .filter(index => (!preview || index === 0) && !images[index]);
  let persisted = true;
  try {
    for (const index of indices) {
      if (displayedBook !== book) return;
      sceneStatus.textContent = preview ? "Рисуем первую страницу…" : `Рисуем сцену ${index + 1} из ${book.paragraphs.length}…`;
      images[index] = await requestScene(book, index, index ? images[0] : undefined, access);
      if (!preview) persisted = await saveSceneImages(book, images);
      if (!preview && persisted) {
        const saved = readSavedBook(book.storageKey);
        if (saved) {
          saved.artAt = Math.max(Date.now(), (saved.artAt || 0) + 1);
          saveStory(saved);
        }
      }
      applySceneImages(book, images);
    }
    const count = images.filter(Boolean).length;
    const complete = count === book.paragraphs.length;
    const message = complete ? "Все сцены готовы. В PDF будут эти рисунки."
      : preview ? "Первая сцена готова. При сохранении нарисуем остальные страницы." : "Образ готов. Можно дорисовать остальные страницы.";
    if (displayedBook === book) sceneStatus.textContent = persisted ? message
      : `${message} Не удалось сохранить рисунки. Скачайте PDF до закрытия книги.`;
  } catch (error) {
    if (displayedBook === book) sceneStatus.textContent = error.message || "Не удалось получить рисунок.";
  } finally {
    drawingBook = null;
    savePreview.disabled = false;
    window.dispatchEvent(new Event("talely-change"));
    if (displayedBook === book) renderDrawButtons(book, images);
    else if (displayedBook && !scenePanel.hidden) {
      if (book.storageKey && displayedBook.storageKey === book.storageKey) sceneImagesInMemory.delete(displayedBook);
      await prepareSceneControls(displayedBook, showingPreview, false);
    }
  }
}

drawScenes.addEventListener("click", () => drawBookScenes());
redrawGuide.addEventListener("click", () => drawBookScenes(true));
