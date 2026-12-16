import { convert } from 'html-to-text';

/** Longueur maximale conservée pour un chapô. */
const MAX_LEAD_LENGTH = 600;

/**
 * Convertit le chapô HTML d'un flux en texte brut sur une seule ligne :
 * balises retirées, entités décodées (&eacute; → é), images et URL des liens ignorées.
 * Renvoie null si le texte obtenu est vide.
 */
export function htmlToPlainText(html: string | undefined): string | null {
  if (html === undefined) return null;
  const text = convert(html, {
    wordwrap: false,
    selectors: [
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'img', format: 'skip' },
    ],
  })
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length === 0) return null;
  return text.length > MAX_LEAD_LENGTH ? `${text.slice(0, MAX_LEAD_LENGTH - 1).trimEnd()}…` : text;
}
