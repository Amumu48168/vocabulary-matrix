type WordLifecycleListener = (wordId: string, at: string) => void

const deletedListeners = new Set<WordLifecycleListener>()
const restoredListeners = new Set<WordLifecycleListener>()
const permanentlyDeletedListeners = new Set<WordLifecycleListener>()

export function onWordSoftDeleted(listener: WordLifecycleListener): () => void {
  deletedListeners.add(listener)
  return () => deletedListeners.delete(listener)
}

export function onWordRestored(listener: WordLifecycleListener): () => void {
  restoredListeners.add(listener)
  return () => restoredListeners.delete(listener)
}

export function onWordPermanentlyDeleted(listener: WordLifecycleListener): () => void {
  permanentlyDeletedListeners.add(listener)
  return () => permanentlyDeletedListeners.delete(listener)
}

export function emitWordSoftDeleted(wordId: string, at: string): void {
  for (const listener of deletedListeners) listener(wordId, at)
}

export function emitWordRestored(wordId: string, at: string): void {
  for (const listener of restoredListeners) listener(wordId, at)
}

export function emitWordPermanentlyDeleted(wordId: string, at: string): void {
  for (const listener of permanentlyDeletedListeners) listener(wordId, at)
}
