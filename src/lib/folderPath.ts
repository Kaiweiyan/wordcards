/** The page of a folder, or of the whole language without one. */
export const folderPath = (lang: string, folder?: string) =>
  `/languages/${lang}${folder ? `?${new URLSearchParams({ folder })}` : ''}`;
