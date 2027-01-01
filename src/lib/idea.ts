const KEY = 'pagezuri:idea';

/** What a visitor typed on the landing page, kept until they have signed up and opened the builder. */
export function saveIdea(text: string): void {
  const idea = text.trim();
  if (idea) window.localStorage.setItem(KEY, idea);
}

export function readIdea(): string {
  return window.localStorage.getItem(KEY) ?? '';
}

export function clearIdea(): void {
  window.localStorage.removeItem(KEY);
}
