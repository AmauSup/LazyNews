// Déclare les variables publiques lues par l'appli : `process.env.EXPO_PUBLIC_API_URL`
// devient une propriété connue (string | undefined) plutôt qu'une clé quelconque.
declare namespace NodeJS {
  interface ProcessEnv {
    readonly EXPO_PUBLIC_API_URL?: string;
  }
}
