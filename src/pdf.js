import * as pdfjs from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
pdfjs.GlobalWorkerOptions.workerSrc = worker

export const openPdf = async blob => pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise

export async function renderPage(pdf, n, width) {
  const page = await pdf.getPage(n)
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
  const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height })
  await page.render({ canvasContext: canvas.getContext('2d'), viewport, intent: 'print' }).promise
  return new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.9))
}
