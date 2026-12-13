/**
 * Turns a picked image URI into the base64 + media type a vision model expects.
 *
 * The AI wardrobe assistant only sees images it can encode, so every picked
 * photo is converted before the request is built. Failures bubble up to the
 * caller, which decides whether the guess is worth retrying.
 */

export async function imageUriToBase64(uri: string): Promise<{ base64: string; mediaType: string }> {
  const response = await fetch(uri);
  if (!response.ok) throw new Error(`Could not read the image (${response.status})`);

  const blob = await response.blob();
  const mediaType = blob.type || 'image/jpeg';
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i] ?? 0);

  return { base64: btoa(binary), mediaType };
}
