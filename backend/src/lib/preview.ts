import sanitizeHtml from "sanitize-html";

export function toPreview(html: string) {
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} });
  return text.length > 120 ? `${text.slice(0, 120)}...` : text;
}