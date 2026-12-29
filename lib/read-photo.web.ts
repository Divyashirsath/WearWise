/** Web: the picker returns a blob or data URL that fetch can read. */
export async function readPhoto(uri: string): Promise<ArrayBuffer> {
  const response = await fetch(uri);
  if (!response.ok) throw new Error(`Could not read the selected photo (${response.status})`);
  return response.arrayBuffer();
}
