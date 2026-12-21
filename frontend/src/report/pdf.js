import pdf from "pdfmake/build/pdfmake";
import normal from "./NanumGothic-Regular.ttf?url";
import bold from "./NanumGothic-Bold.ttf?url";
import logo from "./f3.svg?raw";
import { reportDefinition } from "./layout.js";
const fonts = {
  normal: new URL(normal, location.href).href,
  bold: new URL(bold, location.href).href,
};
pdf.setFonts({ Nanum: fonts });
pdf.setUrlAccessPolicy((url) => Object.values(fonts).includes(String(url)));
export function makePdf(r, m) {
  return pdf.createPdf(reportDefinition(r, m, logo)).getBlob();
}
