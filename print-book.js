"use strict";

const a4Page = { width: 595.28, height: 841.89 };
const printSize = { width: 1240, height: 1754 };
const printHeroPositions = { fox: [0, 0], rabbit: [1, 0], dragon: [2, 0], dinosaur: [0, 1], cat: [1, 1], custom: [2, 1] };
const printWorldFilters = {
  forest: "sepia(.18) saturate(.9)",
  island: "hue-rotate(15deg) saturate(.88) brightness(1.12)",
  sea: "hue-rotate(-32deg) saturate(.82)",
};

function isBookPortrait(source) {
  return typeof source === "string" && source.length <= 450_000
    && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(source);
}

function loadBookImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Cannot load image"));
    image.src = source;
  });
}

function printLines(ctx, text, width) {
  const lines = [];
  let line = "";
  for (const word of text.trim().split(/\s+/u)) {
    const combined = line ? `${line} ${word}` : word;
    if (ctx.measureText(combined).width <= width) {
      line = combined;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    if (ctx.measureText(word).width <= width) continue;
    line = "";
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > width) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawPrintArt(ctx, image, foreground, settings, index, left, top, size) {
  ctx.save();
  ctx.filter = printWorldFilters[settings?.world] || "none";
  ctx.drawImage(image, left, top, size, size);
  ctx.restore();
  if (!foreground) return;

  const leftAligned = index % 2 === 1 || (index === 0 && settings.genre === "adventure");
  if (settings.hero === "child") {
    const side = size * .37;
    const inset = size * .07;
    const x = leftAligned ? left + inset : left + size - side - inset;
    const y = top + size - side - inset;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + side / 2, y + side / 2, side / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(foreground, x, y, side, side);
    ctx.restore();
    ctx.strokeStyle = "#f1d3a1";
    ctx.lineWidth = 6;
    ctx.stroke();
    return;
  }

  const [col, row] = printHeroPositions[settings.hero];
  const tile = foreground.naturalWidth / 3;
  const side = size * (leftAligned ? .46 : index === 2 ? .42 : .52);
  const x = leftAligned ? left + size * .03 : left + size - side - size * (index === 2 ? .15 : .03);
  ctx.drawImage(foreground, col * tile, row * tile, tile, tile,
    x, top + size - side - size * .01, side, side);
}

function layoutPrintText(ctx, blocks, width, scale) {
  return blocks.map(({ text, size, bold, space }) => {
    const font = `${bold ? "bold " : ""}${Math.round(size * scale)}px Georgia, "Times New Roman", serif`;
    const lineHeight = Math.round(size * scale * 1.38);
    ctx.font = font;
    return { font, lineHeight, lines: printLines(ctx, text, width), space };
  });
}

function drawPrintPage(ctx, book, image, foreground, index) {
  const { width, height } = printSize;
  const margin = 96;
  const innerWidth = width - margin * 2;
  const last = index === book.paragraphs.length - 1;
  const title = index === 0 ? book.title : "";
  const textBlocks = [{ text: book.paragraphs[index], size: 40, space: 0 }];
  if (last) {
    for (const [label, text] of [
      ["Чему учит сказка", book.moral],
      ["Поговорите с ребёнком", book.question],
      ["Попробуйте вместе", book.activity],
    ]) {
      if (!text) continue;
      textBlocks.push({ text: label, size: 29, bold: true, space: 18 }, { text, size: 29, space: 4 });
    }
  }

  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#33251d";
  ctx.textBaseline = "top";
  let top = margin;
  if (title) {
    ctx.font = 'bold 57px Georgia, "Times New Roman", serif';
    for (const line of printLines(ctx, title, innerWidth)) {
      ctx.fillText(line, margin, top);
      top += 68;
    }
    top += 25;
  }

  const footer = height - margin;
  const available = footer - top - 75;
  let blocks;
  let artSize;
  for (const scale of [1, .94, .88, .82, .76]) {
    blocks = layoutPrintText(ctx, textBlocks, innerWidth, scale);
    const textHeight = blocks.reduce((sum, block) => sum + block.space + block.lines.length * block.lineHeight, 0);
    artSize = Math.min(last ? 565 : 760, available - textHeight);
    if (artSize >= (last ? 365 : 445)) break;
  }
  if (artSize < 200) throw new Error("Page content does not fit");

  drawPrintArt(ctx, image, foreground, book.settings, index, Math.round((width - artSize) / 2), top, artSize);
  top += artSize + 35;
  for (const block of blocks) {
    top += block.space;
    ctx.font = block.font;
    if (block.lines.length) {
      for (const line of block.lines) {
        ctx.fillText(line, margin, top);
        top += block.lineHeight;
      }
    }
  }
  ctx.textAlign = "center";
  ctx.font = "30px Georgia, serif";
  ctx.fillText(String(index + 1), width / 2, footer);
  ctx.textAlign = "left";
}

function encodePrintPdf(images) {
  const encoder = new TextEncoder();
  const segments = [];
  const offsets = [0];
  let length = 0;
  function append(piece) {
    const bytes = typeof piece === "string" ? encoder.encode(piece) : piece;
    segments.push(bytes);
    length += bytes.length;
  }
  function object(id, ...body) {
    offsets[id] = length;
    append(`${id} 0 obj\n`);
    for (const part of body) append(part);
    append("\nendobj\n");
  }

  append("%PDF-1.4\n");
  append(Uint8Array.of(37, 226, 227, 207, 211, 10));
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const kids = images.map((_, index) => `${3 + index * 3} 0 R`).join(" ");
  object(2, `<< /Type /Pages /Kids [${kids}] /Count ${images.length} >>`);
  for (const [index, jpeg] of images.entries()) {
    const page = 3 + index * 3;
    const { width, height } = a4Page;
    const paint = `q\n${width} 0 0 ${height} 0 0 cm\n/Art Do\nQ\n`;
    object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Art ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`);
    object(page + 1,
      `<< /Type /XObject /Subtype /Image /Width ${printSize.width} /Height ${printSize.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg, "\nendstream");
    object(page + 2, `<< /Length ${paint.length} >>\nstream\n`, paint, "endstream");
  }

  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(segments, { type: "application/pdf" });
}

async function createPrintBook(book, artwork) {
  const hero = book.settings?.hero;
  const foregroundUrl = hero === "child" && isBookPortrait(book.portrait) ? book.portrait
    : Object.hasOwn(printHeroPositions, hero) ? "./assets/story-heroes.png" : "";
  const [images, foreground] = await Promise.all([
    Promise.all(artwork.map(loadBookImage)),
    foregroundUrl ? loadBookImage(foregroundUrl) : null,
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = printSize.width;
  canvas.height = printSize.height;
  const ctx = canvas.getContext("2d");
  const jpegPages = [];
  for (const [index, image] of images.entries()) {
    drawPrintPage(ctx, book, image, foreground, index);
    const jpeg = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Cannot encode page")), "image/jpeg", .91);
    });
    jpegPages.push(new Uint8Array(await jpeg.arrayBuffer()));
  }
  return encodePrintPdf(jpegPages);
}
