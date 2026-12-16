const filters = document.querySelector('.filters');
if (filters) {
  const [query, service, status, day] = filters.children;
  filters.addEventListener('input', () => {
    let n = 0;
    for (const row of document.querySelectorAll('.desk tbody tr')) {
      row.hidden =
        !row.textContent.toLowerCase().includes(query.value.trim().toLowerCase()) ||
        Boolean(
          (service?.value && !JSON.parse(row.dataset.services).includes(service.value)) ||
            (status?.value && row.dataset.state !== status.value) ||
            (day?.value && row.dataset.date !== day.value),
        );
      if (!row.hidden) n++;
    }
    document.querySelector('.empty').hidden = n > 0;
  });
}
document
  .querySelectorAll('[data-confirm]')
  .forEach((form) => (form.onsubmit = () => confirm('Remove this entry from the active list?')));
document.querySelectorAll('td select[name=status]').forEach(
  (select) =>
    (select.onchange = () => {
      const reason = select.form.elements.reason;
      reason.required = ['On Hold', 'Cancelled'].includes(select.value);
      reason.hidden = !reason.required;
    }),
);
const settings = document.querySelector('#content');
if (settings) {
  const preview = () =>
    (document.querySelector('#preview').textContent = [
      'business',
      'owner',
      'email',
      'phone',
      'alternate',
      'address',
      'hours',
    ]
      .map((key) => settings.elements[key].value)
      .filter(Boolean)
      .join(' · '));
  settings.oninput = preview;
  preview();
}
document.querySelectorAll('[data-add]').forEach(
  (button) =>
    (button.onclick = () => {
      const group = button.previousElementSibling;
      group.append(group.firstElementChild.content.cloneNode(true));
    }),
);
document.addEventListener('click', (event) => {
  if (event.target.matches('[data-remove]')) event.target.closest('.option').remove();
});
