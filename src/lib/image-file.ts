/* ==========================================================================
   Images picked from a phone or computer: shrunk in the browser to at most
   `max` pixels on the long side and kept as a JPEG data URL, so a photo
   straight off a camera stays small enough to save. Browser only.
   ========================================================================== */

export async function shrinkImage(file: File, { max = 1200, quality = 0.78 }: { max?: number; quality?: number } = {}): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = url
    })
    const scale = Math.min(1, max / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** A photo kept in the page itself (uploaded), not a link. */
export const isDataImage = (value: string | undefined) => Boolean(value?.startsWith('data:image/'))
