/** Saves rows as a file that Excel opens with the right letters and columns. */
export function downloadCsv(fileName, rows) {
  const cell = (value) => {
    const text = String(value ?? '')
    // A leading = + - @ would run as a formula in Excel.
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
    return `"${safe.replaceAll('"', '""')}"`
  }
  const text = `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}`
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
