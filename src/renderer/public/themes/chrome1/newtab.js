function entries(key) {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]')
    return rows.filter(row => typeof row?.url === 'string' && /^https?:\/\//i.test(row.url) && !row.url.startsWith(location.origin + '/')).slice(0, 9)
  } catch { return [] }
}
function render() {
  const sites = document.querySelector('#sites')
  sites.replaceChildren()
  for (const entry of entries('reframe.history')) {
    const a = document.createElement('a')
    try {
      const url = new URL(entry.url)
      a.href = url.href
      a.textContent = entry.title || url.hostname
      const domain = document.createElement('small')
      domain.textContent = url.hostname
      a.append(domain)
      sites.append(a)
    } catch { continue }
  }
  document.querySelector('#empty').hidden = !!sites.children.length
  const list = document.querySelector('ul')
  list.replaceChildren()
  for (const entry of entries('reframe.bookmarks')) {
    const li = document.createElement('li'), a = document.createElement('a')
    a.href = entry.url
    a.textContent = entry.title || entry.url
    li.append(a)
    list.append(li)
  }
  if (!list.children.length) list.textContent = 'No bookmarks yet.'
}
window.addEventListener('storage', render)
render()
