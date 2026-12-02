const filters = document.querySelector('#quote-filters');
if (filters) {
  const search = filters.querySelector('input');
  const status = filters.querySelector('select');
  const quotes = [...document.querySelectorAll('[data-quote]')].map(row => ({
    row, text: row.textContent.toLowerCase()
  }));
  const empty = document.querySelector('#quote-no-matches');

  function filterQuotes() {
    const query = search.value.trim().toLowerCase();
    let found = false;
    for (const { row, text } of quotes) {
      row.hidden = Boolean(status.value && status.value !== row.dataset.status) || !text.includes(query);
      if (!row.hidden) found = true;
    }
    empty.hidden = found;
  }

  filters.hidden = false;
  search.addEventListener('input', filterQuotes);
  status.addEventListener('change', filterQuotes);
}
