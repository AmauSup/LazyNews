/**
 * Vérification d'exhaustivité par le type `never`.
 * Placée dans le `default` d'un switch : si tous les cas sont traités, la valeur
 * restante est de type `never` (aucune valeur possible) et l'appel compile.
 * Si on ajoute une variante sans la traiter, la valeur n'est plus `never` :
 * erreur de compilation. À l'exécution (donnée inattendue venue de la base ou
 * du réseau), l'appel lève une erreur explicite.
 */
export function assertNever(value: never): never {
  throw new Error(`Cas non traité : ${JSON.stringify(value)}`);
}
