// Phone photos of handwritten homework are several megabytes each. A smaller copy
// reads just as well, uploads faster and saves storage.
const MAX_SIDE = 2200
const SMALL_ENOUGH = 700 * 1024

const canvasToBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))

/** The photo made smaller, or the same file when that is not possible or not needed. */
export async function shrinkPhoto(file) {
  if (file.type !== 'image/jpeg' || file.size < SMALL_ENOUGH) return file
  try {
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(picture.width * scale)
    canvas.height = Math.round(picture.height * scale)
    canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height)
    picture.close()
    const blob = await canvasToBlob(canvas)
    return blob && blob.size < file.size ? new File([blob], file.name, { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}
