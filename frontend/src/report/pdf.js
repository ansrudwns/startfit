import pdf from "pdfmake/build/pdfmake";
import normal from "./NanumGothic-Regular.ttf?url";
import bold from "./NanumGothic-Bold.ttf?url";
import logo from "./f3.svg?raw";
import { reportDefinition } from "./layout.js";
import { PDF_H, PDF_STYLES, PDF_W, buildPdfSheets } from "./pdfHtml.js";
import { sourceUrl } from "../data/report.js";

const fonts = {
  normal: new URL(normal, location.href).href,
  bold: new URL(bold, location.href).href,
};
pdf.setFonts({ Nanum: fonts });
pdf.setUrlAccessPolicy((url) => Object.values(fonts).includes(String(url)));

const A4_W_PT = 595.28;
const A4_H_PT = 841.89;
const SCALE = 2; // 2x Retina crisp text & vector rendering

let fontCssPromise = null;
async function toDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("font fetch failed");
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return "data:font/ttf;base64," + btoa(binary);
}

function getEmbeddedFontCss() {
  if (!fontCssPromise) {
    fontCssPromise = Promise.all([toDataUrl(fonts.normal), toDataUrl(fonts.bold)]).then(
      ([regUrl, boldUrl]) => `
        @font-face {
          font-family: "NanumPdf";
          src: url("${regUrl}") format("truetype");
          font-weight: 400;
          font-style: normal;
        }
        @font-face {
          font-family: "NanumPdf";
          src: url("${boldUrl}") format("truetype");
          font-weight: 700;
          font-style: normal;
        }
      `,
    );
  }
  return fontCssPromise;
}

function loadSvgImage(svgMarkup) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgMarkup);
  });
}

async function renderSheetToImage(sheetHtml, fontCss) {
  const host = document.createElement("div");
  host.style.cssText =
    `position:fixed;left:-20000px;top:0;width:${PDF_W}px;pointer-events:none;z-index:-1;`;
  host.innerHTML = `<style>${PDF_STYLES}</style>${sheetHtml}`;
  document.body.appendChild(host);

  try {
    const sheetEl = host.querySelector(".a4-sheet");
    if (!sheetEl) throw new Error("missing sheet element");
    // Allow layout to measure full height (in case of unusually long text)
    const measuredH = Math.max(PDF_H, Math.ceil(sheetEl.scrollHeight));
    sheetEl.style.height = measuredH + "px";

    const sheetRect = sheetEl.getBoundingClientRect();
    const links = Array.from(sheetEl.querySelectorAll("a[href]"))
      .map((a) => {
        const href = sourceUrl(a.getAttribute("href"));
        if (!href) return null;
        const r = a.getBoundingClientRect();
        return {
          href,
          x: r.left - sheetRect.left,
          y: r.top - sheetRect.top,
          w: r.width,
          h: r.height,
        };
      })
      .filter(Boolean);

    // Serialize valid XHTML for SVG foreignObject
    const xhtml = new XMLSerializer().serializeToString(sheetEl);
    const svgMarkup =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${PDF_W}" height="${measuredH}" viewBox="0 0 ${PDF_W} ${measuredH}">` +
      `<foreignObject width="100%" height="100%">` +
      `<div xmlns="http://www.w3.org/1999/xhtml">` +
      `<style>${fontCss}${PDF_STYLES}</style>` +
      xhtml +
      `</div>` +
      `</foreignObject>` +
      `</svg>`;

    const img = await loadSvgImage(svgMarkup);
    // Give Chromium one frame to finish decoding embedded font glyphs inside SVG
    if (document.fonts?.ready) await document.fonts.ready;

    const canvas = document.createElement("canvas");
    canvas.width = PDF_W * SCALE;
    canvas.height = measuredH * SCALE;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FCFDFC";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Slice vertically if content exceeds a single A4 sheet
    const pages = [];
    const slicePx = PDF_H * SCALE;
    for (let y = 0; y < canvas.height; y += slicePx) {
      const h = Math.min(slicePx, canvas.height - y);
      let dataUrl;
      if (y === 0 && h === canvas.height) {
        dataUrl = canvas.toDataURL("image/png");
      } else {
        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = slicePx;
        const pCtx = pageCanvas.getContext("2d");
        pCtx.fillStyle = "#FCFDFC";
        pCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        pCtx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        dataUrl = pageCanvas.toDataURL("image/png");
      }
      const pageTopCss = y / SCALE;
      const pageLinks = links
        .filter((l) => l.y + l.h > pageTopCss && l.y < pageTopCss + PDF_H)
        .map((l) => ({
          ...l,
          y: l.y - pageTopCss,
        }));
      pages.push({ dataUrl, links: pageLinks });
    }
    return pages;
  } finally {
    host.remove();
  }
}

export async function makePdf(r, m) {
  try {
    const fontCss = await getEmbeddedFontCss();
    const sheets = buildPdfSheets(r, m, logo);
    const allPages = [];
    for (const html of sheets) {
      const rendered = await renderSheetToImage(html, fontCss);
      allPages.push(...rendered);
    }

    const scaleX = A4_W_PT / PDF_W;
    const scaleY = A4_H_PT / PDF_H;
    const content = [];

    allPages.forEach((page, idx) => {
      const pageStack = [
        {
          image: page.dataUrl,
          width: A4_W_PT,
          height: A4_H_PT,
          absolutePosition: { x: 0, y: 0 },
        },
        ...page.links.map((l) => ({
          text: "\u00A0".repeat(Math.max(2, Math.min(80, Math.round(l.w / 5)))),
          link: l.href,
          fontSize: Math.max(6, l.h * scaleY),
          opacity: 0,
          absolutePosition: { x: l.x * scaleX, y: l.y * scaleY },
        })),
      ];
      if (idx === 0) {
        content.push({ stack: pageStack });
      } else {
        content.push({ text: "", pageBreak: "before" });
        content.push({ stack: pageStack });
      }
    });

    return await pdf
      .createPdf({
        info: { title: m.title, author: "StartFit" },
        pageSize: "A4",
        pageMargins: [0, 0, 0, 0],
        defaultStyle: { font: "Nanum" },
        content,
      })
      .getBlob();
  } catch (err) {
    console.warn("HTML-to-PDF fallback triggered:", err);
    return pdf.createPdf(reportDefinition(r, m, logo)).getBlob();
  }
}
