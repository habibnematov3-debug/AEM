import { useCallback, useRef, useState } from 'react'

import { uploadFile } from '../api/cabinetApi'

/**
 * Files of a post being written. Each uploads as soon as it is chosen:
 * { key, name, size, state: 'done' | 'uploading' | 'failed', progress, code }.
 */
export function useFiles(initial) {
  const [files, setFiles] = useState(() => initial.map((file) => ({ ...file, key: `old-${file.id}`, state: 'done' })))
  const nextKey = useRef(1)

  const change = useCallback((key, values) => {
    setFiles((list) => list.map((file) => (file.key === key ? { ...file, ...values } : file)))
  }, [])

  const upload = useCallback(
    async (key, source) => {
      change(key, { state: 'uploading', progress: 0, code: '' })
      try {
        const uploaded = await uploadFile(source, (progress) => change(key, { progress }))
        change(key, { ...uploaded, state: 'done' })
      } catch (error) {
        change(key, { state: 'failed', error })
      }
    },
    [change],
  )

  const add = useCallback(
    (sources) => {
      const added = [...sources].map((source) => ({
        key: `new-${nextKey.current++}`,
        name: source.name,
        size: source.size,
        source,
        state: 'uploading',
        progress: 0,
      }))
      setFiles((list) => [...list, ...added])
      added.forEach((file) => upload(file.key, file.source))
    },
    [upload],
  )

  return {
    files,
    add,
    retry: (file) => upload(file.key, file.source),
    remove: (file) => setFiles((list) => list.filter((item) => item !== file)),
    isUploading: files.some((file) => file.state === 'uploading'),
    hasFailed: files.some((file) => file.state === 'failed'),
    /** What the API needs: the id of a kept file, the path of a new one. */
    toSend: () => files.map(({ id, name, size, path }) => (id ? { id } : { name, size, path })),
  }
}
