"use strict";

const scenePanel = document.querySelector("#scene-art-panel");
const sceneControls = document.querySelector("#scene-art-controls");
const sceneConsent = document.querySelector("#scene-art-consent");
const sceneAccess = document.querySelector("#scene-art-access");
const sceneApi = document.querySelector('meta[name="talely-illustration-api"]');
const sceneEndpoint = location.origin === sceneApi.dataset.origin && sceneApi.content
  ? sceneApi.content : "./api/illustrations";
const drawScenes = document.querySelector("#draw-scenes");
const redrawGuide = document.querySelector("#redraw-guide");
const sceneStatus = document.querySelector("#scene-art-status");
const sceneImagesInMemory = new WeakMap();
let sceneDb;
let sceneService;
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
  if (book.settings?.hero !== "child" || !isBookPortrait(book.portrait)) return [];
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
    delete art.dataset.hero;
    delete art.dataset.world;
    const picture = art.querySelector(".scene-image");
    picture.src = images[index];
    picture.alt = `Нарисованная сцена ${index + 1} с главным героем`;
  }
}

function renderDrawButtons(book, images) {
  const count = images.filter(Boolean).length;
  const complete = count === book.paragraphs.length;
  drawScenes.hidden = complete;
  sceneConsent.parentElement.hidden = complete;
  drawScenes.textContent = count > 0 ? "Нарисовать остальные сцены" : "Нарисовать первую сцену";
  drawScenes.disabled = !sceneConsent.checked || Boolean(drawingBook)
    || (!sceneAccess.parentElement.hidden && !/^[\x21-\x7e]{16,128}$/.test(sceneAccess.value.trim()));
  redrawGuide.hidden = count !== 1;
  redrawGuide.disabled = drawScenes.disabled;
}

async function prepareSceneControls(book, preview) {
  sceneControls.hidden = true;
  sceneConsent.checked = false;
  sceneStatus.textContent = "";
  scenePanel.hidden = preview || book.settings?.hero !== "child" || !isBookPortrait(book.portrait);
  if (scenePanel.hidden) return;
  const images = await getSceneImages(book);
  if (displayedBook !== book || scenePanel.hidden) return;
  applySceneImages(book, images);
  if (images.filter(Boolean).length === book.paragraphs.length) {
    sceneStatus.textContent = "Все сцены с героем готовы.";
    return;
  }

  const serviceRequest = sceneService ??= fetch(sceneEndpoint, { cache: "no-store", credentials: "same-origin" })
    .then((response) => response.ok ? response.json() : null)
    .catch(() => null);
  const service = await serviceRequest;
  if (sceneService === serviceRequest && !service?.available) sceneService = null;
  if (displayedBook !== book || scenePanel.hidden) return;
  if (!service?.available) {
    sceneStatus.textContent = "Рисование сцен по фото доступно в версии с подключённым сервером.";
    return;
  }

  sceneControls.hidden = false;
  sceneAccess.parentElement.hidden = service.requiresAccess !== true;
  renderDrawButtons(book, images);
  if (images[0]) {
    sceneStatus.textContent = "Сравните героя на первой иллюстрации с фото. Если образ подходит, остальные сцены будут использовать его как образец.";
  }
}

async function updateDrawingAvailability() {
  const book = displayedBook;
  if (!book) return;
  const images = await getSceneImages(book);
  if (displayedBook === book) renderDrawButtons(book, images);
}

sceneConsent.addEventListener("change", updateDrawingAvailability);
sceneAccess.addEventListener("input", updateDrawingAvailability);

async function requestScene(book, index, reference, access) {
  const heroName = book.settings.heroName?.trim() || "";
  const scene = heroName ? book.paragraphs[index].replaceAll(heroName, "главный герой") : book.paragraphs[index];
  const headers = { "Content-Type": "application/json" };
  if (access) headers["X-Talely-Access"] = access;
  const response = await fetch(sceneEndpoint, {
    method: "POST",
    headers,
    credentials: "same-origin",
    body: JSON.stringify({ portrait: book.portrait, reference, scene, world: book.settings.world }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || "Сервер рисования временно недоступен. Попробуйте ещё раз.");
  if (!isSceneImage(result?.image)) throw new Error("Сервис вернул рисунок в неизвестном формате.");
  return result.image;
}

async function drawBookScenes(redraw = false) {
  const book = displayedBook;
  if (!book || !sceneConsent.checked || drawingBook || sceneControls.hidden) return;
  const access = sceneAccess.parentElement.hidden ? "" : sceneAccess.value.trim();
  drawingBook = book;
  drawScenes.disabled = redrawGuide.disabled = true;
  const images = await getSceneImages(book);
  const indices = !images[0] || redraw ? [0] : book.paragraphs
    .map((_, index) => index)
    .filter((index) => !images[index]);
  let persisted = true;
  try {
    for (const index of indices) {
      if (displayedBook !== book || !sceneConsent.checked) {
        if (displayedBook === book) sceneStatus.textContent = "Рисование приостановлено. Готовые сцены остались в книге.";
        return;
      }
      sceneStatus.textContent = `Рисуем сцену ${index + 1} из ${book.paragraphs.length}…`;
      images[index] = await requestScene(book, index, index ? images[0] : undefined, access);
      persisted = await saveSceneImages(book, images);
      applySceneImages(book, images);
    }
    const count = images.filter(Boolean).length;
    const complete = count === book.paragraphs.length;
    const message = complete ? "Все сцены готовы. В PDF будут эти рисунки."
      : "Сравните героя на первой иллюстрации с фото. Если образ подходит, нарисуйте остальные сцены.";
    if (displayedBook === book) sceneStatus.textContent = persisted ? message
      : `${message} Браузер не смог сохранить рисунки в библиотеке. Их можно скачать в PDF.`;
  } catch (error) {
    if (displayedBook === book) sceneStatus.textContent = error.message || "Не удалось получить рисунок.";
  } finally {
    drawingBook = null;
    if (displayedBook === book) renderDrawButtons(book, images);
    else if (displayedBook && !scenePanel.hidden && !sceneControls.hidden) {
      const selected = displayedBook;
      const selectedImages = await getSceneImages(selected);
      if (displayedBook === selected) renderDrawButtons(selected, selectedImages);
    }
  }
}

drawScenes.addEventListener("click", () => drawBookScenes());
redrawGuide.addEventListener("click", () => drawBookScenes(true));
