/**
 * Découpage d'un texte français en « termes » comparables :
 * minuscules, accents retirés, mots vides écartés, pluriels et suffixes
 * grossièrement ramenés à une racine (« Ukrainiens » et « Ukraine » → « ukrain »).
 */

const STOPWORDS = new Set([
  // mots grammaticaux
  'les', 'des', 'une', 'aux', 'cet', 'cette', 'ces', 'son', 'ses', 'leur', 'leurs', 'pour', 'par',
  'sur', 'dans', 'avec', 'sans', 'sous', 'entre', 'vers', 'chez', 'plus', 'moins', 'tres', 'tout',
  'tous', 'toute', 'toutes', 'est', 'sont', 'etre', 'ete', 'fait', 'faire', 'ont', 'avoir', 'qui',
  'que', 'quoi', 'dont', 'pas', 'ils', 'elle', 'elles', 'nous', 'vous', 'apres', 'avant', 'depuis',
  'pendant', 'comme', 'mais', 'donc', 'car', 'deja', 'encore', 'aussi', 'selon', 'contre', 'lors',
  'face', 'fois', 'quand', 'comment', 'pourquoi', 'peut', 'veut', 'doit', 'faut', 'va', 'vont',
  'notre', 'votre', 'nos', 'vos', 'mon', 'mes', 'ton', 'tes', 'lui', 'eux', 'meme', 'autre',
  'autres', 'alors', 'ainsi', 'bien', 'peu', 'trop', 'non', 'oui', 'via', 'pres', 'loin', 'ici',
  'cela', 'ceci', 'celui', 'celle', 'ceux', 'quel', 'quelle', 'quels', 'quelles', 'chaque', 'deux',
  'trois', 'premier', 'premiere', 'dernier', 'derniere', 'nouveau', 'nouvelle', 'nouvelles', 'grand',
  'grande', 'petit', 'petite', 'avait', 'etait', 'sera', 'serait', 'aurait', 'sont', 'ans', 'annee',
  // repères de temps
  'hier', 'aujourd', 'hui', 'demain', 'matin', 'soir', 'jour', 'jours', 'semaine', 'lundi', 'mardi',
  'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche', 'janvier', 'fevrier', 'mars', 'avril', 'mai',
  'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre',
  // vocabulaire des rédactions, sans rapport avec le sujet
  'direct', 'video', 'videos', 'photo', 'photos', 'live', 'info', 'infos', 'chronique', 'podcast',
  'edito', 'replay', 'emission', 'interview', 'entretien', 'analyse', 'decryptage', 'reportage',
  'explique', 'journal', 'revue', 'presse', 'billet', 'matinale', 'mag', 'invite', 'invitee',
]);

const MIN_TOKEN_LENGTH = 3;
const STEM_LENGTH = 6;

export function tokenize(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= MIN_TOKEN_LENGTH && !STOPWORDS.has(token) && !YEAR.test(token))
    .map(stem);
}

/** Années (« 2026 ») : présentes dans les titres de rubriques, elles ne disent rien du sujet. */
const YEAR = /^(19|20)\d{2}$/;

function stem(token: string): string {
  if (/^\d+$/.test(token)) return token;
  const singular = /[sx]$/.test(token) && token.length > 4 ? token.slice(0, -1) : token;
  return singular.slice(0, STEM_LENGTH);
}
