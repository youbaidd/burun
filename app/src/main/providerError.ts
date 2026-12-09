/** a provider's refusal or error as words the notes can show, never the key */
export class NotesProviderError extends Error {
  constructor(message: string, readonly kind: 'key' | 'network' | 'model' | 'refused' | 'limit' | 'other') { super(message); this.name = 'NotesProviderError' }
}
