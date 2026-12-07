const examples = await fetch('./defaults.json').then(response => response.json()).catch(() => [])

const grid = document.querySelector('#grid')
const dialog = document.querySelector('dialog')
const form = dialog.querySelector('form')
const fields = form.elements
const key = (i) => 'reframe.opera92.dial.' + i
function validUrl(value) {
  try { return ['http:', 'https:'].includes(new URL(value).protocol) } catch { return false }
}
function slot(i) {
  try {
    const raw = localStorage.getItem(key(i))
    const entry = raw === null ? examples[i] : JSON.parse(raw)
    return entry && typeof entry.title === 'string' && validUrl(entry.url) ? entry : null
  } catch { return null }
}
function openEditor(i) {
  const entry = slot(i)
  form.reset()
  form.dataset.index = String(i)
  fields.title.value = entry?.title || ''
  fields.url.value = entry?.url || ''
  document.querySelector('#remove').disabled = !entry
  form.querySelector('[role="alert"]').textContent = ''
  dialog.showModal()
  fields.title.focus()
}
function render() {
  grid.replaceChildren()
  for (let i = 0; i < 9; i++) {
    const entry = slot(i)
    const cell = document.createElement('section')
    cell.className = 'slot'
    const number = document.createElement('span')
    number.className = 'number'
    number.textContent = i + 1
    if (entry) {
      const a = document.createElement('a')
      a.href = entry.url
      const img = document.createElement('img')
      img.alt = ''
      img.className = 'picture'
      img.src = /^(assets\/(library|archive|desktop|page)\.svg|data:image\/jpeg;base64,[A-Za-z0-9+/=]+)$/.test(entry.picture) ? entry.picture : 'assets/page.svg'
      const title = document.createElement('span')
      title.className = 'caption'
      title.textContent = entry.title
      a.append(img, title)
      const edit = document.createElement('button')
      edit.className = 'edit'
      edit.textContent = 'Edit'
      edit.ariaLabel = 'Edit slot ' + (i + 1)
      edit.onclick = () => openEditor(i)
      cell.append(a, edit)
    } else {
      const add = document.createElement('button')
      add.className = 'empty'
      add.textContent = '+ Add page'
      add.ariaLabel = 'Add page to slot ' + (i + 1)
      add.onclick = () => openEditor(i)
      cell.append(add)
    }
    cell.append(number)
    grid.append(cell)
  }
}
function save(i, value) {
  localStorage.setItem(key(i), JSON.stringify(value))
  dialog.close()
  render()
  grid.children[i].querySelector('a,button')?.focus()
}
document.querySelector('#cancel').onclick = () => dialog.close()
document.querySelector('#remove').onclick = () => {
  try { save(Number(form.dataset.index), null) }
  catch { form.querySelector('[role="alert"]').textContent = 'Local storage is unavailable.' }
}
form.onsubmit = async (e) => {
  e.preventDefault()
  const i = Number(form.dataset.index)
  const title = fields.title.value.trim()
  const url = fields.url.value.trim()
  const alert = form.querySelector('[role="alert"]')
  if (!title || !validUrl(url)) { alert.textContent = 'Enter a title and an HTTP or HTTPS web address.'; return }
  let picture = slot(i)?.url === url ? slot(i)?.picture : undefined
  try {
    const file = fields.picture.files[0]
    if (file) {
      if (file.size > 5_000_000) throw Error('Choose an image smaller than 5 MB.')
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      canvas.width = 360
      canvas.height = 147
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, 360, 147)
      const scale = Math.max(360 / bitmap.width, 147 / bitmap.height)
      const w = bitmap.width * scale, h = bitmap.height * scale
      ctx.drawImage(bitmap, (360 - w) / 2, (147 - h) / 2, w, h)
      bitmap.close()
      picture = canvas.toDataURL('image/jpeg', 0.75)
    }
    if (dialog.open && Number(form.dataset.index) === i) save(i, { title, url, picture })
  } catch (error) { alert.textContent = 'Could not save this slot. ' + error.message }
}
window.addEventListener('storage', render)
render()
